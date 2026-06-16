import {
  GatewayChargeRequest,
  GatewayChargeResult,
  GatewayHealthResult,
  GatewayRefundRequest,
  GatewayRefundResult,
  PaymentGatewayAdapter,
} from './gateway';

export interface MockGatewayConfig {
  successRate?: number;
  latencyMs?: number;
  timeoutRate?: number;
  failureRate?: number;
  declineRate?: number;
  pendingRate?: number;
  gatewayName?: string;
  deterministicMode?: boolean;
  seed?: number;
}

export class MockGateway implements PaymentGatewayAdapter {
  readonly name: string;
  private readonly config: Required<Omit<MockGatewayConfig, 'gatewayName' | 'seed'>> & { seed: number };
  private sequence = 0;

  constructor(config: MockGatewayConfig = {}) {
    this.name = config.gatewayName ?? 'mock-gateway';
    this.config = {
      successRate: config.successRate ?? 1,
      latencyMs: config.latencyMs ?? 0,
      timeoutRate: config.timeoutRate ?? 0,
      failureRate: config.failureRate ?? 0,
      declineRate: config.declineRate ?? 0,
      pendingRate: config.pendingRate ?? 0,
      deterministicMode: config.deterministicMode ?? false,
      seed: config.seed ?? 1,
    };
  }

  async charge(request: GatewayChargeRequest): Promise<GatewayChargeResult> {
    await this.delay();
    const outcome = this.outcome();

    if (outcome === 'timeout') {
      return { status: 'timeout', message: 'Mock timeout' };
    }
    if (outcome === 'failure') {
      return { status: 'gateway_error', message: 'Mock gateway failure' };
    }
    if (outcome === 'decline') {
      return { status: 'failed', message: 'Mock payment declined' };
    }
    if (outcome === 'pending') {
      return {
        status: 'pending',
        gatewayTransactionId: this.transactionId(request.paymentId),
        rawResponse: { mock: true },
      };
    }

    return {
      status: 'success',
      gatewayTransactionId: this.transactionId(request.paymentId),
      rawResponse: { mock: true },
    };
  }

  async refund(request: GatewayRefundRequest): Promise<GatewayRefundResult> {
    await this.delay();
    return {
      status: 'success',
      gatewayTransactionId: `mock_refund_${request.paymentId}_${this.sequence++}`,
      refundedAmount: request.money.amount,
      rawResponse: { mock: true },
    };
  }

  async healthCheck(): Promise<GatewayHealthResult> {
    await this.delay();
    return { healthy: this.config.successRate > 0 || this.config.pendingRate > 0, latencyMs: this.config.latencyMs };
  }

  private outcome(): 'success' | 'timeout' | 'failure' | 'decline' | 'pending' {
    const value = this.random();
    if (value < this.config.timeoutRate) {
      return 'timeout';
    }
    if (value < this.config.timeoutRate + this.config.failureRate) {
      return 'failure';
    }
    if (value < this.config.timeoutRate + this.config.failureRate + this.config.declineRate) {
      return 'decline';
    }
    if (
      value <
      this.config.timeoutRate + this.config.failureRate + this.config.declineRate + this.config.pendingRate
    ) {
      return 'pending';
    }
    if (value < this.config.timeoutRate + this.config.failureRate + this.config.declineRate + this.config.pendingRate + this.config.successRate) {
      return 'success';
    }
    return 'failure';
  }

  private random(): number {
    if (!this.config.deterministicMode) {
      return Math.random();
    }

    const x = Math.sin(this.config.seed + this.sequence++) * 10000;
    return x - Math.floor(x);
  }

  private async delay(): Promise<void> {
    if (this.config.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.config.latencyMs));
    }
  }

  private transactionId(paymentId: string): string {
    return `mock_txn_${paymentId}_${this.sequence}`;
  }
}

export class ScenarioGateway implements PaymentGatewayAdapter {
  readonly name: string;
  private attempts = 0;

  private constructor(
    name: string,
    private readonly scenario: (attempt: number) => Promise<GatewayChargeResult> | GatewayChargeResult,
    private readonly latencyMs = 0
  ) {
    this.name = name;
  }

  async charge(request: GatewayChargeRequest): Promise<GatewayChargeResult> {
    if (this.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    }
    this.attempts += 1;
    const result = await this.scenario(this.attempts);
    return result.gatewayTransactionId ? result : { ...result, gatewayTransactionId: `scenario_txn_${request.paymentId}` };
  }

  async healthCheck(): Promise<GatewayHealthResult> {
    return { healthy: true, latencyMs: this.latencyMs };
  }

  static alwaysSuccess(name = 'scenario-success'): ScenarioGateway {
    return new ScenarioGateway(name, () => ({ status: 'success' }));
  }

  static alwaysFailure(name = 'scenario-failure'): ScenarioGateway {
    return new ScenarioGateway(name, () => ({ status: 'gateway_error', message: 'Scenario failure' }));
  }

  static alwaysTimeout(name = 'scenario-timeout'): ScenarioGateway {
    return new ScenarioGateway(name, () => ({ status: 'timeout', message: 'Scenario timeout' }));
  }

  static failNTimesThenSuccess(failures: number, name = 'scenario-eventual-success'): ScenarioGateway {
    return new ScenarioGateway(name, (attempt) =>
      attempt <= failures ? { status: 'gateway_error', message: 'Temporary scenario failure' } : { status: 'success' }
    );
  }

  static pendingThenSuccess(name = 'scenario-pending-success'): ScenarioGateway {
    return new ScenarioGateway(name, (attempt) => (attempt === 1 ? { status: 'pending' } : { status: 'success' }));
  }

  static slowGateway(latencyMs: number, name = 'scenario-slow'): ScenarioGateway {
    return new ScenarioGateway(name, () => ({ status: 'success' }), latencyMs);
  }
}
