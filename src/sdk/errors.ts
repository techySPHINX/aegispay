export class AegisPayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidStateTransitionError extends AegisPayError {
  constructor(
    public readonly from: string,
    public readonly to: string
  ) {
    super(`Invalid payment state transition: ${from} -> ${to}`);
  }
}

export class DuplicatePaymentError extends AegisPayError {}
export class IdempotencyConflictError extends AegisPayError {}
export class PaymentNotFoundError extends AegisPayError {}
export class GatewayNotFoundError extends AegisPayError {}
export class NoHealthyGatewayError extends AegisPayError {}
export class ValidationError extends AegisPayError {}

export abstract class GatewayError extends AegisPayError {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

export class GatewayTimeoutError extends GatewayError {
  constructor(message = 'Gateway request timed out') {
    super(message, true);
  }
}

export class GatewayUnavailableError extends GatewayError {
  constructor(message = 'Gateway is unavailable') {
    super(message, true);
  }
}

export class GatewayAuthenticationError extends GatewayError {
  constructor(message = 'Gateway authentication failed') {
    super(message, false);
  }
}

export class GatewayRateLimitError extends GatewayError {
  constructor(message = 'Gateway rate limit exceeded') {
    super(message, true);
  }
}

export class GatewayValidationError extends GatewayError {
  constructor(message = 'Gateway rejected an invalid request') {
    super(message, false);
  }
}

export class GatewayDeclinedError extends GatewayError {
  constructor(message = 'Payment was declined by the gateway') {
    super(message, false);
  }
}

export class UnknownGatewayError extends GatewayError {
  constructor(message = 'Unknown gateway error') {
    super(message, true);
  }
}

export function isRetryableError(error: unknown): boolean {
  if (error instanceof GatewayError) {
    return error.retryable;
  }

  return false;
}
