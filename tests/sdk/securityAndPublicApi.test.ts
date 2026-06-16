import {
  AegisPay,
  MockGateway,
  PaymentGatewayAdapter,
  PaymentStatus,
  RoutingStrategy,
  sanitizeMetadata,
  ValidationError,
} from '../../src';

describe('security and public API', () => {
  it('supports the documented quickstart import and usage', async () => {
    const aegisPay = new AegisPay({
      idempotency: { enabled: true },
      routing: { strategy: RoutingStrategy.ROUND_ROBIN },
      retry: { maxAttempts: 3 },
      circuitBreaker: { failureThreshold: 5 },
    });

    aegisPay.registerGateway('mock-primary', new MockGateway({ successRate: 0.95, gatewayName: 'mock-primary' }));
    aegisPay.registerGateway('mock-backup', new MockGateway({ successRate: 0.9, gatewayName: 'mock-backup' }));

    const payment = await aegisPay.createPayment({
      amount: 10000,
      currency: 'INR',
      customerId: 'customer_123',
      orderId: 'order_123',
      idempotencyKey: 'idem_quickstart',
    });

    expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
  });

  it('rejects invalid payment input', async () => {
    const aegisPay = new AegisPay();
    aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

    await expect(
      aegisPay.createPayment({
        amount: 0,
        currency: 'INR',
        customerId: 'customer_123',
        orderId: 'order_123',
        idempotencyKey: 'idem_invalid',
      })
    ).rejects.toThrow(ValidationError);
  });

  it('redacts sensitive metadata recursively', () => {
    expect(
      sanitizeMetadata({
        cardNumber: '4111111111111111',
        nested: { apiKey: 'secret', safe: 'ok' },
      })
    ).toEqual({
      cardNumber: '[REDACTED]',
      nested: { apiKey: '[REDACTED]', safe: 'ok' },
    });
  });

  it('allows userland gateway adapters without package changes', async () => {
    const adapter: PaymentGatewayAdapter = {
      name: 'custom',
      async charge() {
        return { status: 'success', gatewayTransactionId: 'txn_custom' };
      },
      async healthCheck() {
        return { healthy: true };
      },
    };

    const aegisPay = new AegisPay();
    aegisPay.registerGateway('custom', adapter);

    const payment = await aegisPay.createPayment({
      amount: 10000,
      currency: 'INR',
      customerId: 'customer_123',
      orderId: 'order_custom',
      idempotencyKey: 'idem_custom',
    });

    expect(payment.gatewayTransactionId).toBe('txn_custom');
  });
});
