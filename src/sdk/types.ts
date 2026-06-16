export enum PaymentStatus {
  INITIATED = 'INITIATED',
  AUTHORIZED = 'AUTHORIZED',
  PROCESSING = 'PROCESSING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REFUND_INITIATED = 'REFUND_INITIATED',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
}

export enum RoutingStrategy {
  ROUND_ROBIN = 'ROUND_ROBIN',
  WEIGHTED = 'WEIGHTED',
  PRIORITY = 'PRIORITY',
  LATENCY_BASED = 'LATENCY_BASED',
  SUCCESS_RATE_BASED = 'SUCCESS_RATE_BASED',
  COST_BASED = 'COST_BASED',
  CUSTOM = 'CUSTOM',
}

export type GatewayResultStatus =
  | 'success'
  | 'failed'
  | 'pending'
  | 'requires_action'
  | 'timeout'
  | 'gateway_error';

export type CurrencyCode = string;

export interface Payment {
  id: string;
  orderId: string;
  customerId: string;
  amount: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  gatewayName?: string;
  gatewayTransactionId?: string;
  idempotencyKey?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  version: number;
  events?: string[];
}

export interface CreatePaymentRequest {
  amount: number;
  currency: CurrencyCode;
  customerId: string;
  orderId: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export interface RefundPaymentRequest {
  paymentId: string;
  amount?: number;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export interface AegisPayConfig {
  idempotency?: {
    enabled?: boolean;
    requireKey?: boolean;
  };
  routing?: {
    strategy?: RoutingStrategy;
    weights?: Record<string, number>;
    priorities?: string[];
    custom?: (gateways: GatewayRouteCandidate[], request: CreatePaymentRequest) => string | undefined;
  };
  retry?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    jitter?: boolean;
  };
  circuitBreaker?: {
    failureThreshold?: number;
    successThreshold?: number;
    openStateTtlMs?: number;
  };
  storage?: Partial<StorageAdapters>;
  events?: {
    eventBus?: EventBus;
    eventStore?: EventStore;
  };
  logger?: Logger;
  metrics?: MetricsCollector;
}

export interface GatewayRouteCandidate {
  name: string;
  healthy: boolean;
  circuitOpen: boolean;
  weight: number;
  priority: number;
  latencyMs?: number;
  successRate?: number;
  cost?: number;
}

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export interface MetricsCollector {
  increment(name: string, tags?: Record<string, string>): void;
  timing(name: string, valueMs: number, tags?: Record<string, string>): void;
}

export interface StorageAdapters {
  payments: PaymentRepository;
  idempotency: IdempotencyStore;
  locks: LockManager;
  events: EventStore;
  outbox: OutboxStore;
}

export interface PaymentRepository {
  create(payment: Payment): Promise<Payment>;
  update(payment: Payment): Promise<Payment>;
  findById(id: string): Promise<Payment | undefined>;
  findByIdempotencyKey(idempotencyKey: string): Promise<Payment | undefined>;
  listByCustomerId(customerId: string): Promise<Payment[]>;
}

export interface IdempotencyRecord<T = unknown> {
  key: string;
  fingerprint: string;
  result?: T;
  status: 'in_progress' | 'completed';
  createdAt: Date;
  updatedAt: Date;
}

export interface IdempotencyStore {
  begin<T>(key: string, fingerprint: string): Promise<IdempotencyRecord<T>>;
  complete<T>(key: string, result: T): Promise<void>;
  get<T>(key: string): Promise<IdempotencyRecord<T> | undefined>;
}

export interface LockManager {
  withLock<T>(key: string, handler: () => Promise<T>): Promise<T>;
}

export interface EventStore {
  append(event: PaymentEvent): Promise<void>;
  list(paymentId?: string): Promise<PaymentEvent[]>;
}

export interface OutboxMessage {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  processedAt?: Date;
}

export interface OutboxStore {
  enqueue(message: OutboxMessage): Promise<void>;
  listUnprocessed(): Promise<OutboxMessage[]>;
  markProcessed(id: string): Promise<void>;
}

export interface EventBus {
  publish(event: PaymentEvent): Promise<void>;
  subscribe?(handler: (event: PaymentEvent) => void | Promise<void>): () => void;
}

export type PaymentEventType =
  | 'PaymentCreated'
  | 'PaymentAuthorized'
  | 'PaymentProcessingStarted'
  | 'PaymentSucceeded'
  | 'PaymentFailed'
  | 'PaymentRefundInitiated'
  | 'PaymentRefunded'
  | 'GatewaySelected'
  | 'GatewayFailed'
  | 'RetryScheduled'
  | 'CircuitOpened'
  | 'CircuitClosed';

export interface PaymentEvent {
  id: string;
  type: PaymentEventType;
  paymentId?: string;
  gatewayName?: string;
  payload: Record<string, unknown>;
  createdAt: Date;
}
