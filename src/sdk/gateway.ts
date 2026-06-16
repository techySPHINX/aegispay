import {
  GatewayAuthenticationError,
  GatewayDeclinedError,
  GatewayError,
  GatewayRateLimitError,
  GatewayTimeoutError,
  GatewayUnavailableError,
  GatewayValidationError,
  UnknownGatewayError,
} from './errors';
import { GatewayResultStatus } from './types';

export interface GatewayMoney {
  amount: number;
  currency: string;
}

export interface GatewayBaseRequest {
  paymentId: string;
  orderId: string;
  customerId: string;
  money: GatewayMoney;
  metadata: Record<string, unknown>;
}

export type GatewayChargeRequest = GatewayBaseRequest;

export interface GatewayAuthorizeRequest extends GatewayBaseRequest {}

export interface GatewayCaptureRequest {
  paymentId: string;
  gatewayTransactionId: string;
  money: GatewayMoney;
  metadata: Record<string, unknown>;
}

export interface GatewayRefundRequest {
  paymentId: string;
  gatewayTransactionId: string;
  money: GatewayMoney;
  metadata: Record<string, unknown>;
}

export interface GatewayStatusRequest {
  paymentId: string;
  gatewayTransactionId: string;
}

export interface GatewayResult {
  status: GatewayResultStatus;
  gatewayTransactionId?: string;
  message?: string;
  error?: GatewayError;
  rawResponse?: Record<string, unknown>;
}

export type GatewayChargeResult = GatewayResult;
export type GatewayAuthorizeResult = GatewayResult;
export type GatewayCaptureResult = GatewayResult;
export type GatewayRefundResult = GatewayResult & { refundedAmount?: number };
export type GatewayStatusResult = GatewayResult;

export interface GatewayHealthResult {
  healthy: boolean;
  latencyMs?: number;
  message?: string;
}

export interface PaymentGatewayAdapter {
  readonly name: string;
  authorize?(request: GatewayAuthorizeRequest): Promise<GatewayAuthorizeResult>;
  capture?(request: GatewayCaptureRequest): Promise<GatewayCaptureResult>;
  charge(request: GatewayChargeRequest): Promise<GatewayChargeResult>;
  refund?(request: GatewayRefundRequest): Promise<GatewayRefundResult>;
  getStatus?(request: GatewayStatusRequest): Promise<GatewayStatusResult>;
  healthCheck(): Promise<GatewayHealthResult>;
}

export function errorForGatewayStatus(status: GatewayResultStatus, message?: string): GatewayError {
  switch (status) {
    case 'timeout':
      return new GatewayTimeoutError(message);
    case 'gateway_error':
      return new GatewayUnavailableError(message ?? 'Gateway returned an error');
    case 'failed':
      return new GatewayDeclinedError(message);
    default:
      return new UnknownGatewayError(message ?? `Gateway returned unsupported retry status ${status}`);
  }
}

export {
  GatewayAuthenticationError,
  GatewayDeclinedError,
  GatewayError,
  GatewayRateLimitError,
  GatewayTimeoutError,
  GatewayUnavailableError,
  GatewayValidationError,
  UnknownGatewayError,
};
