import { describe, expect, it } from 'vitest';
import {
  baggageAllowance,
  validBaggage,
  boardingWindow,
  boardingEligible,
} from './boarding.rules.js';

describe('Phase 10 baggage rules', () => {
  it.each([
    [1, 2, 20000],
    [2, 3, 30000],
    [3, 4, 40000],
    [4, 5, 50000],
    [5, 6, 60000],
  ])('assigns the correct allowance for rank %i', (rank, bags, weightGrams) => {
    expect(baggageAllowance(rank)).toEqual({ bags, weightGrams });
  });

  it('rejects an unknown class rank', () => {
    expect(baggageAllowance(6)).toBeNull();
  });

  it('accepts exact allowance limits', () => {
    expect(validBaggage(1, 2, 20000)).toBe(true);
  });

  it('rejects excessive weight', () => {
    expect(validBaggage(1, 2, 20001)).toBe(false);
  });

  it('rejects excessive bag count', () => {
    expect(validBaggage(1, 3, 10000)).toBe(false);
  });

  it('rejects negative baggage values', () => {
    expect(validBaggage(1, -1, 1000)).toBe(false);
  });

  it('rejects fractional baggage counts', () => {
    expect(validBaggage(1, 1.5, 1000)).toBe(false);
  });

  it('allows travelling without baggage', () => {
    expect(validBaggage(1, 0, 0)).toBe(true);
  });

  it('rejects weight without declared bags', () => {
    expect(validBaggage(1, 0, 1000)).toBe(false);
  });

  it('rejects bags with no declared weight', () => {
    expect(validBaggage(1, 1, 0)).toBe(false);
  });
});

describe('Phase 10 boarding window', () => {
  const departure = new Date('2027-02-01T12:00:00Z');

  it('opens exactly two hours before departure', () => {
    expect(boardingWindow(
      new Date('2027-02-01T10:00:00Z'), departure,
    ).open).toBe(true);
  });

  it('blocks premature boarding', () => {
    expect(boardingWindow(
      new Date('2027-02-01T09:59:59Z'), departure,
    ).open).toBe(false);
  });

  it('allows boarding immediately before cutoff', () => {
    expect(boardingWindow(
      new Date('2027-02-01T11:29:59Z'), departure,
    ).open).toBe(true);
  });

  it('closes thirty minutes before departure', () => {
    expect(boardingWindow(
      new Date('2027-02-01T11:30:00Z'), departure,
    ).open).toBe(false);
  });
});

describe('Phase 10 boarding eligibility', () => {
  const valid = {
    active: true,
    readiness: true,
    preparation: true,
    checkIn: true,
    baggage: true,
    state: 'ISSUED' as const,
    windowOpen: true,
  };

  it('accepts a fully eligible passenger', () => {
    expect(boardingEligible(valid)).toBe(true);
  });

  it('blocks cancelled or inactive journeys', () => {
    expect(boardingEligible({ ...valid, active: false })).toBe(false);
  });

  it('blocks incomplete readiness', () => {
    expect(boardingEligible({ ...valid, readiness: false })).toBe(false);
  });

  it('blocks incomplete preparation', () => {
    expect(boardingEligible({ ...valid, preparation: false })).toBe(false);
  });

  it('blocks missing check-in', () => {
    expect(boardingEligible({ ...valid, checkIn: false })).toBe(false);
  });

  it('blocks missing baggage declaration', () => {
    expect(boardingEligible({ ...valid, baggage: false })).toBe(false);
  });

  it('prevents duplicate boarding', () => {
    expect(boardingEligible({ ...valid, state: 'BOARDED' })).toBe(false);
  });

  it('rejects invalidated passes', () => {
    expect(boardingEligible({ ...valid, state: 'INVALIDATED' })).toBe(false);
  });

  it('blocks boarding outside the permitted window', () => {
    expect(boardingEligible({ ...valid, windowOpen: false })).toBe(false);
  });
});
