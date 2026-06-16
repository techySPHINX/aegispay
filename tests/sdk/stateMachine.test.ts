import { InvalidStateTransitionError, PaymentStateMachine, PaymentStatus } from '../../src';

describe('PaymentStateMachine', () => {
  it('allows required payment lifecycle transitions', () => {
    expect(PaymentStateMachine.transition(PaymentStatus.INITIATED, PaymentStatus.AUTHORIZED)).toBe(
      PaymentStatus.AUTHORIZED
    );
    expect(PaymentStateMachine.transition(PaymentStatus.AUTHORIZED, PaymentStatus.PROCESSING)).toBe(
      PaymentStatus.PROCESSING
    );
    expect(PaymentStateMachine.transition(PaymentStatus.PROCESSING, PaymentStatus.SUCCEEDED)).toBe(
      PaymentStatus.SUCCEEDED
    );
    expect(PaymentStateMachine.transition(PaymentStatus.SUCCEEDED, PaymentStatus.REFUND_INITIATED)).toBe(
      PaymentStatus.REFUND_INITIATED
    );
    expect(PaymentStateMachine.transition(PaymentStatus.REFUND_INITIATED, PaymentStatus.REFUNDED)).toBe(
      PaymentStatus.REFUNDED
    );
  });

  it('blocks invalid and unsafe terminal transitions', () => {
    expect(() => PaymentStateMachine.transition(PaymentStatus.SUCCEEDED, PaymentStatus.PROCESSING)).toThrow(
      InvalidStateTransitionError
    );
    expect(() => PaymentStateMachine.transition(PaymentStatus.FAILED, PaymentStatus.PROCESSING)).toThrow(
      InvalidStateTransitionError
    );
  });
});
