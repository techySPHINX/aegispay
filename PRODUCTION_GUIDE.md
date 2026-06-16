# Production Notes

AegisPay core is gateway-agnostic and storage-agnostic. Production readiness depends on the adapters and infrastructure you provide around it.

## Required Replacements

Replace these in-memory defaults before running multiple application instances:

- `InMemoryPaymentRepository`
- `InMemoryIdempotencyStore`
- `InMemoryLockManager`
- `InMemoryEventStore`
- `InMemoryEventBus`
- `InMemoryOutboxStore`

Use durable systems such as Postgres, Redis, Kafka, SQS, or NATS where appropriate. The exact choice belongs to the consuming application.

## Gateway Adapters

Real gateway SDKs, API keys, webhook secrets, and network calls must live outside AegisPay core. A production adapter should normalize provider responses into the `PaymentGatewayAdapter` result statuses and throw or return typed gateway errors where appropriate.

## Security

Do not pass raw card numbers, CVV, bearer tokens, API keys, or gateway secrets to AegisPay metadata. Metadata is redacted defensively, but callers remain responsible for PCI, privacy, and logging controls.

## Reliability Claims

AegisPay does not guarantee exactly-once event delivery, zero data loss, or a fixed availability percentage. Durable behavior depends on your storage, locking, gateway, event, and outbox implementations.
