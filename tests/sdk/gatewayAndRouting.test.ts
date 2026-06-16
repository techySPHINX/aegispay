import {
  AegisPay,
  GatewayRegistry,
  GatewayRouter,
  MockGateway,
  NoHealthyGatewayError,
  PaymentStatus,
  RoutingStrategy,
  ScenarioGateway,
} from '../../src';

const request = {
  amount: 10000,
  currency: 'INR',
  customerId: 'customer_123',
  orderId: 'order_123',
  idempotencyKey: 'idem_route_123',
};

describe('gateway registry and routing', () => {
  it('registers gateways and routes round-robin', async () => {
    const registry = new GatewayRegistry();
    registry.register('one', new MockGateway({ gatewayName: 'one' }));
    registry.register('two', new MockGateway({ gatewayName: 'two' }));
    const router = new GatewayRouter(registry, new Map(), RoutingStrategy.ROUND_ROBIN, {}, []);

    await expect(router.select(request)).resolves.toBe('one');
    await expect(router.select(request)).resolves.toBe('two');
  });

  it('routes to a backup when the primary gateway fails', async () => {
    const aegisPay = new AegisPay({
      routing: { strategy: RoutingStrategy.PRIORITY, priorities: ['primary', 'backup'] },
      retry: { maxAttempts: 1 },
    });
    aegisPay.registerGateway('primary', ScenarioGateway.alwaysFailure('primary'));
    aegisPay.registerGateway('backup', ScenarioGateway.alwaysSuccess('backup'));

    const payment = await aegisPay.createPayment(request);

    expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
    expect(payment.gatewayName).toBe('backup');
  });

  it('throws when no gateway is healthy', async () => {
    const aegisPay = new AegisPay();
    aegisPay.registerGateway('unhealthy', new MockGateway({ gatewayName: 'unhealthy', successRate: 0 }));

    await expect(
      aegisPay.createPayment({ ...request, idempotencyKey: 'idem_unhealthy' })
    ).rejects.toThrow(NoHealthyGatewayError);
  });
});
