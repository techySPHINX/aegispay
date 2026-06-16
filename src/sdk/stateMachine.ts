import { InvalidStateTransitionError } from './errors';
import { PaymentStatus } from './types';

const TERMINAL_STATES = new Set<PaymentStatus>([
  PaymentStatus.SUCCEEDED,
  PaymentStatus.FAILED,
  PaymentStatus.CANCELLED,
  PaymentStatus.REFUNDED,
]);

const TRANSITIONS: ReadonlyMap<PaymentStatus, ReadonlySet<PaymentStatus>> = new Map([
  [
    PaymentStatus.INITIATED,
    new Set([
      PaymentStatus.AUTHORIZED,
      PaymentStatus.PROCESSING,
      PaymentStatus.FAILED,
      PaymentStatus.CANCELLED,
    ]),
  ],
  [
    PaymentStatus.AUTHORIZED,
    new Set([PaymentStatus.PROCESSING, PaymentStatus.FAILED, PaymentStatus.CANCELLED]),
  ],
  [
    PaymentStatus.PROCESSING,
    new Set([PaymentStatus.SUCCEEDED, PaymentStatus.FAILED, PaymentStatus.CANCELLED]),
  ],
  [
    PaymentStatus.SUCCEEDED,
    new Set([PaymentStatus.REFUND_INITIATED, PaymentStatus.PARTIALLY_REFUNDED]),
  ],
  [PaymentStatus.REFUND_INITIATED, new Set([PaymentStatus.REFUNDED, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.FAILED])],
  [PaymentStatus.PARTIALLY_REFUNDED, new Set([PaymentStatus.REFUND_INITIATED, PaymentStatus.REFUNDED])],
  [PaymentStatus.FAILED, new Set()],
  [PaymentStatus.CANCELLED, new Set()],
  [PaymentStatus.REFUNDED, new Set()],
]);

export class PaymentStateMachine {
  static canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
    return TRANSITIONS.get(from)?.has(to) ?? false;
  }

  static transition(from: PaymentStatus, to: PaymentStatus): PaymentStatus {
    if (!PaymentStateMachine.canTransition(from, to)) {
      throw new InvalidStateTransitionError(from, to);
    }

    return to;
  }

  static nextStates(from: PaymentStatus): PaymentStatus[] {
    return Array.from(TRANSITIONS.get(from) ?? []);
  }

  static isTerminal(status: PaymentStatus): boolean {
    return TERMINAL_STATES.has(status);
  }
}
