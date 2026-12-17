import { describe, expect, it } from 'vitest';
import { calculateRefund } from './refund-policy.js';

describe('refund policy arithmetic', () => {
  it('calculates full, partial, and zero refunds in minor units', () => {
    expect(calculateRefund(12345n, 10_000)).toBe(12345n);
    expect(calculateRefund(12345n, 2_500)).toBe(3086n);
    expect(calculateRefund(12345n, 0)).toBe(0n);
  });

  it('rounds partial minor units down without floating-point arithmetic', () => {
    expect(calculateRefund(19n, 5_000)).toBe(9n);
  });

  it('rejects invalid policy inputs', () => {
    expect(() => calculateRefund(-1n, 10_000)).toThrow(RangeError);
    expect(() => calculateRefund(1n, 10_001)).toThrow(RangeError);
    expect(() => calculateRefund(1n, 1.5)).toThrow(RangeError);
  });
});