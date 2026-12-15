import { describe, expect, it } from 'vitest';
import {
  hospitalityCatalogue,
  hospitalityIncluded,
  hospitalityRequestAllowed,
  hospitalityTransition,
} from './hospitality.rules.js';

describe('Phase 10 hospitality entitlements', () => {
  it.each([
    [1, 3],
    [2, 4],
    [3, 5],
    [4, 6],
    [5, 7],
  ])('assigns rank %i exactly %i included services', (rank, count) => {
    expect(
      hospitalityCatalogue(rank).filter(s => s.included),
    ).toHaveLength(count);
  });

  it('rejects unknown service codes', () => {
    expect(hospitalityIncluded(5, 'unknown')).toBe(false);
  });

  it('rejects unknown travel classes', () => {
    expect(hospitalityIncluded(6, 'meal-service')).toBe(false);
  });

  it('blocks Explorer private dining', () => {
    expect(hospitalityIncluded(1, 'private-dining')).toBe(false);
  });

  it('allows Sovereign bespoke hospitality', () => {
    expect(hospitalityIncluded(5, 'bespoke-hospitality')).toBe(true);
  });
});

describe('Phase 10 hospitality eligibility', () => {
  const valid = {
    active: true,
    ready: true,
    prepared: true,
    checkedIn: true,
    included: true,
    now: new Date('2027-02-01T09:00:00Z'),
    departureAt: new Date('2027-02-01T12:00:00Z'),
  };

  it('allows eligible passenger requests', () => {
    expect(hospitalityRequestAllowed(valid)).toBe(true);
  });

  it('blocks inactive journeys', () => {
    expect(hospitalityRequestAllowed({
      ...valid, active: false,
    })).toBe(false);
  });

  it('blocks incomplete readiness', () => {
    expect(hospitalityRequestAllowed({
      ...valid, ready: false,
    })).toBe(false);
  });

  it('blocks incomplete preparation', () => {
    expect(hospitalityRequestAllowed({
      ...valid, prepared: false,
    })).toBe(false);
  });

  it('requires digital check-in', () => {
    expect(hospitalityRequestAllowed({
      ...valid, checkedIn: false,
    })).toBe(false);
  });

  it('rejects unavailable class services', () => {
    expect(hospitalityRequestAllowed({
      ...valid, included: false,
    })).toBe(false);
  });

  it('blocks requests too early', () => {
    expect(hospitalityRequestAllowed({
      ...valid,
      now: new Date('2027-01-29T12:00:00Z'),
    })).toBe(false);
  });

  it('blocks requests at departure', () => {
    expect(hospitalityRequestAllowed({
      ...valid, now: valid.departureAt,
    })).toBe(false);
  });

  it('rejects invalid dates', () => {
    expect(hospitalityRequestAllowed({
      ...valid, now: new Date('invalid'),
    })).toBe(false);
  });
});

describe('Phase 10 hospitality transitions', () => {
  it('allows staff acceptance', () => {
    expect(hospitalityTransition(
      'REQUESTED', 'ACCEPTED', true,
    )).toBe(true);
  });

  it('allows staff completion', () => {
    expect(hospitalityTransition(
      'ACCEPTED', 'COMPLETED', true,
    )).toBe(true);
  });

  it('allows passenger cancellation before acceptance', () => {
    expect(hospitalityTransition(
      'REQUESTED', 'CANCELLED', false,
    )).toBe(true);
  });

  it('blocks customer self-acceptance', () => {
    expect(hospitalityTransition(
      'REQUESTED', 'ACCEPTED', false,
    )).toBe(false);
  });

  it('blocks customer self-completion', () => {
    expect(hospitalityTransition(
      'ACCEPTED', 'COMPLETED', false,
    )).toBe(false);
  });

  it('blocks completed request modification', () => {
    expect(hospitalityTransition(
      'COMPLETED', 'CANCELLED', true,
    )).toBe(false);
  });

  it('blocks cancelled request reopening', () => {
    expect(hospitalityTransition(
      'CANCELLED', 'ACCEPTED', true,
    )).toBe(false);
  });

  it('blocks duplicate state transitions', () => {
    expect(hospitalityTransition(
      'ACCEPTED', 'ACCEPTED', true,
    )).toBe(false);
  });

  it('blocks skipping acceptance', () => {
    expect(hospitalityTransition(
      'REQUESTED', 'COMPLETED', true,
    )).toBe(false);
  });
});
