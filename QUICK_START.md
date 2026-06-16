# Quick Start

AegisPay is an orchestration SDK. It does not contact real payment gateways unless your application registers an adapter that does so.

```ts
import { AegisPay, MockGateway, RoutingStrategy } from 'aegispay';

const aegisPay = new AegisPay({
  idempotency: { enabled: true },
  routing: { strategy: RoutingStrategy.ROUND_ROBIN },
  retry: { maxAttempts: 3 },
});

aegisPay.registerGateway('mock-primary', new MockGateway({ gatewayName: 'mock-primary' }));

const payment = await aegisPay.createPayment({
  amount: 10000,
  currency: 'INR',
  customerId: 'customer_123',
  orderId: 'order_123',
  idempotencyKey: 'idem_123',
});
```

Use `MockGateway` and `ScenarioGateway` for local development and tests. For real payments, implement `PaymentGatewayAdapter` in your application and register it by name.
