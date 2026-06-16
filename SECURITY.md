# Security

## Supported Scope

AegisPay is an orchestration SDK. It does not collect card data, store CVV, host checkout pages, or ship real gateway credentials.

## Sensitive Data

Do not put the following in AegisPay requests or metadata:

- Card numbers or PAN
- CVV/CVC
- Gateway API keys or secrets
- Bearer tokens
- Passwords
- Raw authentication payloads

The SDK includes `sanitizeMetadata` and `redactSensitiveData` helpers, but callers must still prevent sensitive data from entering logs, events, storage, and adapters.

## Reporting Issues

Please report security issues privately to the maintainers. Do not open public issues with exploit details or credentials.
