import { AegisPay, RoutingStrategy, ScenarioGateway } from '../src';

async function main(): Promise<void> {
  const aegisPay = new AegisPay({
    routing: { strategy: RoutingStrategy.PRIORITY, priorities: ['primary', 'backup'] },
    retry: { maxAttempts: 1 },
  });

  aegisPay.registerGateway('primary', ScenarioGateway.alwaysFailure('primary'));
  aegisPay.registerGateway('backup', ScenarioGateway.alwaysSuccess('backup'));

  const payment = await aegisPay.createPayment({
    amount: 10000,
    currency: 'INR',
    customerId: 'customer_123',
    orderId: 'order_failover_123',
    idempotencyKey: 'idem_failover_123',
  });

  console.log(payment.gatewayName);
}

void main();
