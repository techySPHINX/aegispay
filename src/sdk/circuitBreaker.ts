export type CircuitBreakerState = 'closed' | 'open' | 'half_open';

export interface CircuitBreakerConfig {
  failureThreshold: number;
  successThreshold: number;
  openStateTtlMs: number;
}

export class CircuitBreaker {
  private state: CircuitBreakerState = 'closed';
  private failures = 0;
  private halfOpenSuccesses = 0;
  private openedAt?: number;

  constructor(
    readonly gatewayName: string,
    private readonly config: CircuitBreakerConfig
  ) {}

  canExecute(now = Date.now()): boolean {
    if (this.state !== 'open') {
      return true;
    }

    if (this.openedAt !== undefined && now - this.openedAt >= this.config.openStateTtlMs) {
      this.state = 'half_open';
      this.halfOpenSuccesses = 0;
      return true;
    }

    return false;
  }

  recordSuccess(): CircuitBreakerState {
    if (this.state === 'half_open') {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.config.successThreshold) {
        this.close();
      }
    } else {
      this.failures = 0;
    }
    return this.state;
  }

  recordFailure(now = Date.now()): CircuitBreakerState {
    this.failures += 1;
    if (this.state === 'half_open' || this.failures >= this.config.failureThreshold) {
      this.open(now);
    }
    return this.state;
  }

  getState(): CircuitBreakerState {
    return this.state;
  }

  private open(now: number): void {
    this.state = 'open';
    this.openedAt = now;
    this.halfOpenSuccesses = 0;
  }

  private close(): void {
    this.state = 'closed';
    this.failures = 0;
    this.openedAt = undefined;
    this.halfOpenSuccesses = 0;
  }
}
