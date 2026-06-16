import { AegisPay, MockGateway } from '../src';

async function main(): Promise<void> {
  const aegisPay = new AegisPay();
  aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

  const request = {
    amount: 10000,
    currency: 'INR',
    customerId: 'customer_123',
    orderId: 'order_idempotency_123',
    idempotencyKey: 'idem_same_request_123',
  };

  const first = await aegisPay.createPayment(request);
  const second = await aegisPay.createPayment(request);

  console.log(first.id === second.id);
}

void main();
