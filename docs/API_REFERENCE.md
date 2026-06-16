# API Reference

## `AegisPay`

```ts
new AegisPay(config?: AegisPayConfig)
```

Methods:

- `registerGateway(name, adapter, options?)`
- `createPayment(request)`
- `getPayment(paymentId)`
- `listCustomerPayments(customerId)`
- `getGatewayRegistry()`
- `getCircuitBreakerState(gatewayName)`

## `CreatePaymentRequest`

- `amount`: positive integer in minor units.
- `currency`: three-letter ISO currency code.
- `customerId`: caller-defined customer identifier.
- `orderId`: caller-defined order identifier.
- `idempotencyKey`: required by default.
- `metadata`: optional sanitized metadata.

## `PaymentStatus`

`INITIATED`, `AUTHORIZED`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `REFUND_INITIATED`, `REFUNDED`, `PARTIALLY_REFUNDED`.

## `RoutingStrategy`

`ROUND_ROBIN`, `WEIGHTED`, `PRIORITY`, `LATENCY_BASED`, `SUCCESS_RATE_BASED`, `COST_BASED`, `CUSTOM`.
