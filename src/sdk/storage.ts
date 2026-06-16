import { IdempotencyConflictError, PaymentNotFoundError } from './errors';
import {
  IdempotencyRecord,
  IdempotencyStore,
  LockManager,
  OutboxMessage,
  OutboxStore,
  Payment,
  PaymentRepository,
} from './types';

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly byId = new Map<string, Payment>();
  private readonly byIdempotencyKey = new Map<string, string>();

  async create(payment: Payment): Promise<Payment> {
    this.byId.set(payment.id, clonePayment(payment));
    if (payment.idempotencyKey) {
      this.byIdempotencyKey.set(payment.idempotencyKey, payment.id);
    }
    return clonePayment(payment);
  }

  async update(payment: Payment): Promise<Payment> {
    if (!this.byId.has(payment.id)) {
      throw new PaymentNotFoundError(`Payment ${payment.id} was not found`);
    }

    const updated = { ...payment, updatedAt: new Date(), version: payment.version + 1 };
    this.byId.set(payment.id, clonePayment(updated));
    if (updated.idempotencyKey) {
      this.byIdempotencyKey.set(updated.idempotencyKey, updated.id);
    }
    return clonePayment(updated);
  }

  async findById(id: string): Promise<Payment | undefined> {
    const payment = this.byId.get(id);
    return payment ? clonePayment(payment) : undefined;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Payment | undefined> {
    const id = this.byIdempotencyKey.get(idempotencyKey);
    if (!id) {
      return undefined;
    }

    return this.findById(id);
  }

  async listByCustomerId(customerId: string): Promise<Payment[]> {
    return Array.from(this.byId.values())
      .filter((payment) => payment.customerId === customerId)
      .map((payment) => clonePayment(payment));
  }
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly records = new Map<string, IdempotencyRecord>();

  async begin<T>(key: string, fingerprint: string): Promise<IdempotencyRecord<T>> {
    const existing = this.records.get(key);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new IdempotencyConflictError(
          `Idempotency key ${key} was already used with a different request`
        );
      }

      return cloneRecord(existing) as IdempotencyRecord<T>;
    }

    const record: IdempotencyRecord = {
      key,
      fingerprint,
      status: 'in_progress',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.records.set(key, record);
    return cloneRecord(record) as IdempotencyRecord<T>;
  }

  async complete<T>(key: string, result: T): Promise<void> {
    const existing = this.records.get(key);
    if (!existing) {
      throw new IdempotencyConflictError(`Idempotency key ${key} was not started`);
    }

    this.records.set(key, {
      ...existing,
      result,
      status: 'completed',
      updatedAt: new Date(),
    });
  }

  async get<T>(key: string): Promise<IdempotencyRecord<T> | undefined> {
    const record = this.records.get(key);
    return record ? (cloneRecord(record) as IdempotencyRecord<T>) : undefined;
  }
}

export class InMemoryLockManager implements LockManager {
  private readonly chains = new Map<string, Promise<unknown>>();

  async withLock<T>(key: string, handler: () => Promise<T>): Promise<T> {
    const previous = this.chains.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.chains.set(key, previous.then(() => current));

    await previous.catch(() => undefined);
    try {
      return await handler();
    } finally {
      release();
      if (this.chains.get(key) === current) {
        this.chains.delete(key);
      }
    }
  }
}

export class InMemoryOutboxStore implements OutboxStore {
  private readonly messages = new Map<string, OutboxMessage>();

  async enqueue(message: OutboxMessage): Promise<void> {
    this.messages.set(message.id, { ...message });
  }

  async listUnprocessed(): Promise<OutboxMessage[]> {
    return Array.from(this.messages.values()).filter((message) => !message.processedAt);
  }

  async markProcessed(id: string): Promise<void> {
    const message = this.messages.get(id);
    if (message) {
      this.messages.set(id, { ...message, processedAt: new Date() });
    }
  }
}

function clonePayment(payment: Payment): Payment {
  return {
    ...payment,
    metadata: { ...payment.metadata },
    createdAt: new Date(payment.createdAt),
    updatedAt: new Date(payment.updatedAt),
    events: payment.events ? [...payment.events] : undefined,
  };
}

function cloneRecord(record: IdempotencyRecord): IdempotencyRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt),
  };
}
