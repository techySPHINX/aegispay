import { ValidationError } from './errors';

const SENSITIVE_KEYS = [
  'card',
  'cardNumber',
  'cvv',
  'cvc',
  'pan',
  'password',
  'secret',
  'token',
  'apiKey',
  'authorization',
];

export function redactSensitiveData(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item));
  }

  if (value && typeof value === 'object') {
    const redacted: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      redacted[key] = isSensitiveKey(key) ? '[REDACTED]' : redactSensitiveData(nested);
    }
    return redacted;
  }

  return value;
}

export function sanitizeMetadata(metadata: Record<string, unknown> = {}): Record<string, unknown> {
  return redactSensitiveData(metadata) as Record<string, unknown>;
}

export function validateCreatePaymentInput(input: {
  amount: number;
  currency: string;
  customerId: string;
  orderId: string;
  idempotencyKey?: string;
  idempotencyRequired: boolean;
}): void {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new ValidationError('amount must be a positive integer in minor currency units');
  }

  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new ValidationError('currency must be a three-letter ISO 4217 code');
  }

  if (!input.customerId || input.customerId.length > 128) {
    throw new ValidationError('customerId is required and must be 128 characters or fewer');
  }

  if (!input.orderId || input.orderId.length > 128) {
    throw new ValidationError('orderId is required and must be 128 characters or fewer');
  }

  if (input.idempotencyRequired && !input.idempotencyKey) {
    throw new ValidationError('idempotencyKey is required when idempotency.requireKey is enabled');
  }

  if (input.idempotencyKey && !/^[A-Za-z0-9._:-]{8,180}$/.test(input.idempotencyKey)) {
    throw new ValidationError(
      'idempotencyKey must be 8-180 characters and contain only letters, numbers, dot, underscore, colon, or hyphen'
    );
  }
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.some((sensitiveKey) => key.toLowerCase().includes(sensitiveKey.toLowerCase()));
}
