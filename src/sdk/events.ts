import { randomUUID } from 'crypto';
import { EventBus, EventStore, PaymentEvent, PaymentEventType } from './types';

export class InMemoryEventBus implements EventBus {
  private readonly handlers = new Set<(event: PaymentEvent) => void | Promise<void>>();
  readonly published: PaymentEvent[] = [];

  async publish(event: PaymentEvent): Promise<void> {
    this.published.push(event);
    for (const handler of this.handlers) {
      await handler(event);
    }
  }

  subscribe(handler: (event: PaymentEvent) => void | Promise<void>): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
}

export class InMemoryEventStore implements EventStore {
  private readonly events: PaymentEvent[] = [];

  async append(event: PaymentEvent): Promise<void> {
    this.events.push(event);
  }

  async list(paymentId?: string): Promise<PaymentEvent[]> {
    return this.events.filter((event) => !paymentId || event.paymentId === paymentId);
  }
}

export function createPaymentEvent(
  type: PaymentEventType,
  payload: Omit<PaymentEvent, 'id' | 'type' | 'createdAt'> = { payload: {} }
): PaymentEvent {
  return {
    id: createId('evt'),
    type,
    paymentId: payload.paymentId,
    gatewayName: payload.gatewayName,
    payload: payload.payload,
    createdAt: new Date(),
  };
}

export function createId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}
