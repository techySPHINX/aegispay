import { AegisPay, PaymentStatus, ScenarioGateway } from '../../src';

describe('retry policy and circuit breaker', () => {
  it('retries retryable gateway errors and succeeds', async () => {
    const aegisPay = new AegisPay({ retry: { maxAttempts: 3, baseDelayMs: 0 } });
    aegisPay.registerGateway('eventual', ScenarioGateway.failNTimesThenSuccess(2, 'eventual'));

    const payment = await aegisPay.createPayment({
      amount: 10000,
      currency: 'INR',
      customerId: 'customer_123',
      orderId: 'order_retry',
      idempotencyKey: 'idem_retry',
    });

    expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
  });

  it('opens the circuit after the configured failure threshold', async () => {
    const aegisPay = new AegisPay({
      retry: { maxAttempts: 1 },
      circuitBreaker: { failureThreshold: 1, openStateTtlMs: 1000 },
    });
    aegisPay.registerGateway('failing', ScenarioGateway.alwaysFailure('failing'));

    await expect(
      aegisPay.createPayment({
        amount: 10000,
        currency: 'INR',
        customerId: 'customer_123',
        orderId: 'order_circuit',
        idempotencyKey: 'idem_circuit',
      })
    ).rejects.toThrow('Scenario failure');

    expect(aegisPay.getCircuitBreakerState('failing')).toBe('open');
  });
});
