import { AegisPay, ScenarioGateway } from '../src';

async function main(): Promise<void> {
  const aegisPay = new AegisPay({
    retry: { maxAttempts: 1 },
    circuitBreaker: { failureThreshold: 1, openStateTtlMs: 5000 },
  });

  aegisPay.registerGateway('failing', ScenarioGateway.alwaysFailure('failing'));

  try {
    await aegisPay.createPayment({
      amount: 10000,
      currency: 'INR',
      customerId: 'customer_123',
      orderId: 'order_circuit_123',
      idempotencyKey: 'idem_circuit_123',
    });
  } catch {
    console.log(aegisPay.getCircuitBreakerState('failing'));
  }
}

void main();
