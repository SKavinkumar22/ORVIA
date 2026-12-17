import { describe, expect, it } from 'vitest';
import { cancellationRefundBasisPoints } from './cancellation-policy.js';

describe('reservation cancellation policy', () => {
  const now = new Date('2027-01-01T00:00:00.000Z');
  const atDays = (days: number) => new Date(now.getTime() + days * 86_400_000);

  it('applies full, partial, and no-refund windows at their boundaries', () => {
    expect(cancellationRefundBasisPoints(atDays(8), now, 7, 2, 5000)).toBe(10_000);
    expect(cancellationRefundBasisPoints(atDays(7), now, 7, 2, 5000)).toBe(5000);
    expect(cancellationRefundBasisPoints(atDays(2), now, 7, 2, 5000)).toBe(0);
  });

  it('rejects invalid policy configuration', () => {
    expect(() => cancellationRefundBasisPoints(atDays(8), now, 2, 7, 5000)).toThrow(RangeError);
    expect(() => cancellationRefundBasisPoints(atDays(8), now, 7, 2, 10001)).toThrow(RangeError);
  });
});