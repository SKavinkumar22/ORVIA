import { describe, expect, it } from 'vitest';
import { reservationFinancialBalance } from './financial-reconciliation.js';

describe('reservation financial reconciliation', () => {
  it('counts transferred credit toward an active balance without treating it as cash', () => {
    expect(reservationFinancialBalance({
      totalMinor: 12500n,
      successfulPaymentsMinor: 0n,
      transferredInMinor: 10000n,
      transferredOutMinor: 0n,
      refundedMinor: 0n,
      closed: false,
    })).toEqual({ netFundedMinor: 10000n, balanceMinor: 2500n });
  });

  it('nets partial refunds and credit transferred onward', () => {
    expect(reservationFinancialBalance({
      totalMinor: 10000n,
      successfulPaymentsMinor: 10000n,
      transferredInMinor: 0n,
      transferredOutMinor: 7000n,
      refundedMinor: 3000n,
      closed: true,
    })).toEqual({ netFundedMinor: 0n, balanceMinor: 0n });
  });

  it('closes cancelled or expired balances without changing their provenance total', () => {
    expect(reservationFinancialBalance({
      totalMinor: 5000n,
      successfulPaymentsMinor: 1000n,
      transferredInMinor: 0n,
      transferredOutMinor: 0n,
      refundedMinor: 0n,
      closed: true,
    })).toEqual({ netFundedMinor: 1000n, balanceMinor: 0n });
  });
});
