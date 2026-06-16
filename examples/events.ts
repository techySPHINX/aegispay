import { AegisPay, InMemoryEventBus, MockGateway } from '../src';

async function main(): Promise<void> {
  const eventBus = new InMemoryEventBus();
  eventBus.subscribe((event) => {
    console.log(event.type, event.paymentId);
  });

  const aegisPay = new AegisPay({ events: { eventBus } });
  aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

  await aegisPay.createPayment({
    amount: 10000,
    currency: 'INR',
    customerId: 'customer_123',
    orderId: 'order_events_123',
    idempotencyKey: 'idem_events_123',
  });
}

void main();
