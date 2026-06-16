import { AegisPay, IdempotencyConflictError, MockGateway, PaymentStatus } from '../../src';

const request = {
  amount: 10000,
  currency: 'INR',
  customerId: 'customer_123',
  orderId: 'order_123',
  idempotencyKey: 'idem_123',
};

describe('idempotency', () => {
  it('returns the same payment for the same key and same request fingerprint', async () => {
    const aegisPay = new AegisPay();
    aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

    const first = await aegisPay.createPayment(request);
    const second = await aegisPay.createPayment(request);

    expect(first.id).toBe(second.id);
    expect(second.status).toBe(PaymentStatus.SUCCEEDED);
  });

  it('rejects the same idempotency key with a different request fingerprint', async () => {
    const aegisPay = new AegisPay();
    aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

    await aegisPay.createPayment(request);

    await expect(
      aegisPay.createPayment({
        ...request,
        amount: 20000,
      })
    ).rejects.toThrow(IdempotencyConflictError);
  });

  it('does not create duplicates for concurrent calls with the same idempotency key', async () => {
    const aegisPay = new AegisPay();
    aegisPay.registerGateway(
      'mock-primary',
      new MockGateway({ gatewayName: 'mock-primary', latencyMs: 5 })
    );

    const results = await Promise.all([
      aegisPay.createPayment(request),
      aegisPay.createPayment(request),
      aegisPay.createPayment(request),
    ]);

    expect(new Set(results.map((payment) => payment.id)).size).toBe(1);
  });
});
