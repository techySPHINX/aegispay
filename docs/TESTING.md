# Testing

Run:

```bash
npm test
npm run test:coverage
```

The active suite under `tests/sdk` covers:

- Payment state machine transitions.
- Idempotency hits, conflicts, and concurrent duplicate prevention.
- Gateway registry and routing.
- Retry policy and circuit breaker opening.
- Mock/custom gateway behavior.
- Validation and metadata redaction.
- Public API quickstart usage.

Use `MockGateway` for probabilistic simulation and `ScenarioGateway` for deterministic tests.
