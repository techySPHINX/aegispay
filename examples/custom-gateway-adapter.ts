import {
  AegisPay,
  GatewayChargeRequest,
  GatewayChargeResult,
  GatewayHealthResult,
  PaymentGatewayAdapter,
} from '../src';

class CustomGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'custom-gateway';

  async charge(request: GatewayChargeRequest): Promise<GatewayChargeResult> {
    return {
      status: 'success',
      gatewayTransactionId: `custom_txn_${request.paymentId}`,
      rawResponse: {},
    };
  }

  async healthCheck(): Promise<GatewayHealthResult> {
    return { healthy: true };
  }
}

async function main(): Promise<void> {
  const aegisPay = new AegisPay();
  aegisPay.registerGateway('custom-gateway', new CustomGatewayAdapter());

  const payment = await aegisPay.createPayment({
    amount: 2500,
    currency: 'USD',
    customerId: 'customer_123',
    orderId: 'order_custom_123',
    idempotencyKey: 'idem_custom_123',
  });

  console.log(payment);
}

void main();
