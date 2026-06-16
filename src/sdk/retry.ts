import { isRetryableError } from './errors';

export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitter: boolean;
}

export class RetryPolicy {
  constructor(private readonly config: RetryConfig) {}

  async execute<T>(
    operation: (attempt: number) => Promise<T>,
    shouldRetry: (result: T) => boolean,
    onRetry?: (attempt: number, delayMs: number) => Promise<void> | void
  ): Promise<T> {
    let lastResult: T | undefined;

    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt += 1) {
      try {
        const result = await operation(attempt);
        lastResult = result;
        if (!shouldRetry(result) || attempt === this.config.maxAttempts) {
          return result;
        }
      } catch (error) {
        if (!isRetryableError(error) || attempt === this.config.maxAttempts) {
          throw error;
        }
      }

      const delayMs = this.delayForAttempt(attempt);
      await onRetry?.(attempt, delayMs);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    return lastResult as T;
  }

  delayForAttempt(attempt: number): number {
    const exponential = Math.min(this.config.maxDelayMs, this.config.baseDelayMs * 2 ** (attempt - 1));
    if (!this.config.jitter || exponential === 0) {
      return exponential;
    }
    return Math.floor(Math.random() * exponential);
  }
}
