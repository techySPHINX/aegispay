import { AegisPay, MockGateway, RoutingStrategy } from '../src';

async function main(): Promise<void> {
  const aegisPay = new AegisPay({
    routing: { strategy: RoutingStrategy.ROUND_ROBIN },
    retry: { maxAttempts: 3 },
  });

  aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

  const payment = await aegisPay.createPayment({
    amount: 10000,
    currency: 'INR',
    customerId: 'customer_123',
    orderId: 'order_123',
    idempotencyKey: 'idem_basic_123',
  });

  console.log(payment);
}

void main();
