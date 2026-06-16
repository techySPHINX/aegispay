# Architecture

AegisPay is organized around a small public SDK surface:

- `AegisPay`: orchestration facade.
- `PaymentGatewayAdapter`: gateway boundary.
- `GatewayRegistry`: named adapter registration and in-memory metrics.
- `GatewayRouter`: routing strategies.
- `RetryPolicy`: retryable failure handling.
- `CircuitBreaker`: per-gateway closed/open/half-open state.
- `PaymentStateMachine`: valid lifecycle transitions.
- Storage interfaces: payment repository, idempotency store, lock manager, event store, outbox store.
- Event interfaces: event bus and sanitized payment events.

## Payment Flow

1. Validate create-payment input.
2. Acquire an idempotency lock when a key is present.
3. Compare idempotency request fingerprint.
4. Create an `INITIATED` payment in the repository.
5. Select a gateway by routing strategy.
6. Execute `charge` through retry policy and circuit breaker accounting.
7. Persist `SUCCEEDED`, `PROCESSING`, or `FAILED` state.
8. Emit sanitized audit events.

## Boundaries

AegisPay core deliberately avoids:

- Real gateway SDK dependencies.
- Real payment API calls.
- Gateway credentials.
- Provider-specific business rules.
- Durable infrastructure assumptions.

Applications provide those at the adapter and storage boundaries.
