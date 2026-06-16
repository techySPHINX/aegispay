# Production Notes

The in-memory implementations are demo/test defaults. They are not durable and are not shared across application instances.

## Replace For Multi-Instance Use

- Payment repository: use a database with optimistic concurrency or transactions.
- Idempotency store: use atomic compare-and-set semantics.
- Lock manager: use a process-external lock or transactional uniqueness.
- Event store/outbox: use durable storage if events drive side effects.
- Circuit breaker metrics: use shared metrics if routing decisions must be global.

## Events And Outbox

AegisPay exposes `EventStore` and `OutboxStore` abstractions. This supports outbox-style extension, but the SDK does not provide a durable transactional outbox by default and does not claim exactly-once event delivery.

## Gateway Concerns

Real adapters should handle provider authentication, webhook verification, reconciliation, settlement IDs, rate limits, and provider-specific error mapping outside AegisPay core.
