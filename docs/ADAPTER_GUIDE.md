# Adapter Guide

`PaymentGatewayAdapter` is the boundary between AegisPay core and any real payment provider. AegisPay does not depend on provider SDKs and does not own provider credentials.

## Contract

```ts
interface PaymentGatewayAdapter {
  readonly name: string;
  authorize?(request: GatewayAuthorizeRequest): Promise<GatewayAuthorizeResult>;
  capture?(request: GatewayCaptureRequest): Promise<GatewayCaptureResult>;
  charge(request: GatewayChargeRequest): Promise<GatewayChargeResult>;
  refund?(request: GatewayRefundRequest): Promise<GatewayRefundResult>;
  getStatus?(request: GatewayStatusRequest): Promise<GatewayStatusResult>;
  healthCheck(): Promise<GatewayHealthResult>;
}
```

Normalize provider results into:

- `success`
- `failed`
- `pending`
- `requires_action`
- `timeout`
- `gateway_error`

Use typed gateway errors for failures:

- `GatewayTimeoutError`
- `GatewayUnavailableError`
- `GatewayAuthenticationError`
- `GatewayRateLimitError`
- `GatewayValidationError`
- `GatewayDeclinedError`
- `UnknownGatewayError`

## Userland Skeleton

```ts
import {
  GatewayChargeRequest,
  GatewayChargeResult,
  GatewayHealthResult,
  PaymentGatewayAdapter,
} from 'aegispay';

export class MyGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'my-gateway';

  async charge(request: GatewayChargeRequest): Promise<GatewayChargeResult> {
    // Implement real gateway call here in userland.
    // Keep SDK clients, API keys, and provider-specific mapping outside AegisPay core.
    return {
      status: 'success',
      gatewayTransactionId: `txn_${request.paymentId}`,
      rawResponse: {},
    };
  }

  async healthCheck(): Promise<GatewayHealthResult> {
    return { healthy: true };
  }
}
```

You can name userland adapters `RazorpayGatewayAdapter`, `StripeGatewayAdapter`, or `PayUGatewayAdapter`, but those classes should live outside this package unless they are published as separate optional packages.
