import { CircuitBreaker, CircuitBreakerConfig } from './circuitBreaker';
import {
  GatewayDeclinedError,
  GatewayNotFoundError,
  NoHealthyGatewayError,
  PaymentNotFoundError,
} from './errors';
import { createId, createPaymentEvent, InMemoryEventBus, InMemoryEventStore } from './events';
import { errorForGatewayStatus, GatewayChargeResult, PaymentGatewayAdapter } from './gateway';
import { GatewayRegistry, GatewayRegistrationOptions } from './registry';
import { RetryConfig, RetryPolicy } from './retry';
import { GatewayRouter } from './router';
import { sanitizeMetadata, validateCreatePaymentInput } from './security';
import { PaymentStateMachine } from './stateMachine';
import {
  AegisPayConfig,
  CreatePaymentRequest,
  EventBus,
  EventStore,
  Logger,
  MetricsCollector,
  Payment,
  PaymentStatus,
  RoutingStrategy,
  StorageAdapters,
} from './types';
import {
  InMemoryIdempotencyStore,
  InMemoryLockManager,
  InMemoryOutboxStore,
  InMemoryPaymentRepository,
} from './storage';

const DEFAULT_RETRY: RetryConfig = {
  maxAttempts: 1,
  baseDelayMs: 0,
  maxDelayMs: 1_000,
  jitter: false,
};

const DEFAULT_CIRCUIT_BREAKER: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 1,
  openStateTtlMs: 30_000,
};

class NoopLogger implements Logger {
  debug(): void {}
  info(): void {}
  warn(): void {}
  error(): void {}
}

class NoopMetrics implements MetricsCollector {
  increment(): void {}
  timing(): void {}
}

export class AegisPay {
  private readonly registry = new GatewayRegistry();
  private readonly breakers = new Map<string, CircuitBreaker>();
  private readonly retryPolicy: RetryPolicy;
  private readonly router: GatewayRouter;
  private readonly storage: StorageAdapters;
  private readonly eventBus: EventBus;
  private readonly eventStore: EventStore;
  private readonly logger: Logger;
  private readonly metrics: MetricsCollector;
  private readonly idempotencyEnabled: boolean;
  private readonly idempotencyKeyRequired: boolean;
  private readonly circuitBreakerConfig: CircuitBreakerConfig;

  constructor(config: AegisPayConfig = {}) {
    this.idempotencyEnabled = config.idempotency?.enabled ?? true;
    this.idempotencyKeyRequired = config.idempotency?.requireKey ?? this.idempotencyEnabled;
    this.circuitBreakerConfig = {
      ...DEFAULT_CIRCUIT_BREAKER,
      ...config.circuitBreaker,
    };
    this.retryPolicy = new RetryPolicy({ ...DEFAULT_RETRY, ...config.retry });

    const eventBus = config.events?.eventBus ?? new InMemoryEventBus();
    const eventStore = config.events?.eventStore ?? new InMemoryEventStore();

    this.storage = {
      payments: config.storage?.payments ?? new InMemoryPaymentRepository(),
      idempotency: config.storage?.idempotency ?? new InMemoryIdempotencyStore(),
      locks: config.storage?.locks ?? new InMemoryLockManager(),
      events: config.storage?.events ?? eventStore,
      outbox: config.storage?.outbox ?? new InMemoryOutboxStore(),
    };

    this.eventBus = eventBus;
    this.eventStore = eventStore;
    this.logger = config.logger ?? new NoopLogger();
    this.metrics = config.metrics ?? new NoopMetrics();
    this.router = new GatewayRouter(
      this.registry,
      this.breakers,
      config.routing?.strategy ?? RoutingStrategy.ROUND_ROBIN,
      config.routing?.weights ?? {},
      config.routing?.priorities ?? [],
      config.routing?.custom
    );
  }

  registerGateway(
    name: string,
    adapter: PaymentGatewayAdapter,
    options: GatewayRegistrationOptions = {}
  ): void {
    this.registry.register(name, adapter, options);
    this.breakers.set(name, new CircuitBreaker(name, this.circuitBreakerConfig));
  }

  async createPayment(request: CreatePaymentRequest): Promise<Payment> {
    validateCreatePaymentInput({
      amount: request.amount,
      currency: request.currency,
      customerId: request.customerId,
      orderId: request.orderId,
      idempotencyKey: request.idempotencyKey,
      idempotencyRequired: this.idempotencyKeyRequired,
    });

    const fingerprint = fingerprintRequest(request);
    const lockKey = request.idempotencyKey ? `idempotency:${request.idempotencyKey}` : `payment:${fingerprint}`;

    return this.storage.locks.withLock(lockKey, async () => {
      if (this.idempotencyEnabled && request.idempotencyKey) {
        const record = await this.storage.idempotency.begin<Payment>(request.idempotencyKey, fingerprint);
        if (record.status === 'completed' && record.result) {
          this.metrics.increment('aegispay.idempotency_hit');
          return record.result;
        }
      }

      const payment = await this.storage.payments.create({
        id: createId('pay'),
        orderId: request.orderId,
        customerId: request.customerId,
        amount: request.amount,
        currency: request.currency,
        status: PaymentStatus.INITIATED,
        idempotencyKey: request.idempotencyKey,
        metadata: sanitizeMetadata(request.metadata),
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
        events: [],
      });

      await this.publish('PaymentCreated', payment, { orderId: payment.orderId });
      const completed = await this.chargeWithFailover(payment, request);

      if (this.idempotencyEnabled && request.idempotencyKey) {
        await this.storage.idempotency.complete(request.idempotencyKey, completed);
      }

      return completed;
    });
  }

  async getPayment(paymentId: string): Promise<Payment | undefined> {
    return this.storage.payments.findById(paymentId);
  }

  async listCustomerPayments(customerId: string): Promise<Payment[]> {
    return this.storage.payments.listByCustomerId(customerId);
  }

  getGatewayRegistry(): GatewayRegistry {
    return this.registry;
  }

  getCircuitBreakerState(gatewayName: string): string {
    const breaker = this.breakers.get(gatewayName);
    if (!breaker) {
      throw new GatewayNotFoundError(`Gateway ${gatewayName} is not registered`);
    }
    return breaker.getState();
  }

  private async chargeWithFailover(payment: Payment, request: CreatePaymentRequest): Promise<Payment> {
    const attempted = new Set<string>();
    let lastError: Error | undefined;

    while (attempted.size < this.registry.names().length) {
      const gatewayName = await this.router.select(request, attempted);
      attempted.add(gatewayName);
      const gateway = this.registry.get(gatewayName);
      const breaker = this.breakerFor(gatewayName);

      if (!breaker.canExecute()) {
        continue;
      }

      await this.publish('GatewaySelected', payment, { gatewayName }, gatewayName);
      const processingPayment = await this.updatePayment(payment, {
        status: PaymentStateMachine.transition(payment.status, PaymentStatus.PROCESSING),
        gatewayName,
      });

      const startedAt = Date.now();
      const result = await this.retryPolicy.execute(
        () => gateway.charge({
          paymentId: processingPayment.id,
          orderId: processingPayment.orderId,
          customerId: processingPayment.customerId,
          money: { amount: processingPayment.amount, currency: processingPayment.currency },
          metadata: processingPayment.metadata,
        }),
        (gatewayResult) => gatewayResult.status === 'timeout' || gatewayResult.status === 'gateway_error',
        async (attempt, delayMs) => {
          await this.publish('RetryScheduled', processingPayment, { attempt, delayMs, gatewayName }, gatewayName);
        }
      );

      const latencyMs = Date.now() - startedAt;
      const success = result.status === 'success' || result.status === 'pending' || result.status === 'requires_action';
      this.registry.record(gatewayName, success, latencyMs);
      this.metrics.timing('aegispay.gateway_latency', latencyMs, { gateway: gatewayName });

      if (success) {
        breaker.recordSuccess();
        return this.applyGatewaySuccess(processingPayment, result, gatewayName);
      }

      const gatewayError = result.error ?? errorForGatewayStatus(result.status, result.message);
      lastError = gatewayError;
      const state = breaker.recordFailure();
      await this.publish('GatewayFailed', processingPayment, { gatewayName, reason: gatewayError.message }, gatewayName);
      if (state === 'open') {
        await this.publish('CircuitOpened', processingPayment, { gatewayName }, gatewayName);
      }

      if (gatewayError instanceof GatewayDeclinedError) {
        break;
      }
    }

    const failedPayment = await this.updatePayment(payment, {
      status: PaymentStateMachine.transition(payment.status, PaymentStatus.FAILED),
    });
    await this.publish('PaymentFailed', failedPayment, { reason: lastError?.message ?? 'No gateway completed payment' });
    throw lastError ?? new NoHealthyGatewayError('No gateway completed payment');
  }

  private async applyGatewaySuccess(
    payment: Payment,
    result: GatewayChargeResult,
    gatewayName: string
  ): Promise<Payment> {
    const status = result.status === 'success' ? PaymentStatus.SUCCEEDED : PaymentStatus.PROCESSING;
    const updated = await this.updatePayment(payment, {
      status: PaymentStateMachine.transition(payment.status, status),
      gatewayTransactionId: result.gatewayTransactionId,
      gatewayName,
    });
    await this.publish(status === PaymentStatus.SUCCEEDED ? 'PaymentSucceeded' : 'PaymentProcessingStarted', updated, {
      gatewayName,
      gatewayTransactionId: result.gatewayTransactionId,
    }, gatewayName);
    return updated;
  }

  private async updatePayment(payment: Payment, updates: Partial<Payment>): Promise<Payment> {
    const current = await this.storage.payments.findById(payment.id);
    if (!current) {
      throw new PaymentNotFoundError(`Payment ${payment.id} was not found`);
    }

    return this.storage.payments.update({
      ...current,
      ...updates,
      updatedAt: new Date(),
    });
  }

  private breakerFor(gatewayName: string): CircuitBreaker {
    const breaker = this.breakers.get(gatewayName);
    if (!breaker) {
      throw new GatewayNotFoundError(`Gateway ${gatewayName} is not registered`);
    }
    return breaker;
  }

  private async publish(
    type: Parameters<typeof createPaymentEvent>[0],
    payment: Payment,
    payload: Record<string, unknown>,
    gatewayName?: string
  ): Promise<void> {
    const event = createPaymentEvent(type, {
      paymentId: payment.id,
      gatewayName,
      payload: sanitizeMetadata(payload),
    });
    await this.eventStore.append(event);
    await this.eventBus.publish(event);
  }
}

function fingerprintRequest(request: CreatePaymentRequest): string {
  return stableStringify({
    amount: request.amount,
    currency: request.currency,
    customerId: request.customerId,
    orderId: request.orderId,
    metadata: sanitizeMetadata(request.metadata),
  });
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, nested]) => `${JSON.stringify(key)}:${stableStringify(nested)}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}
