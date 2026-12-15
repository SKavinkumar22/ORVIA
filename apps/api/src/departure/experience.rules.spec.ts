import { describe, expect, it } from 'vitest';
import {
  experienceEntitlements,
  experienceAccess,
  departureTimeline,
} from './experience.rules.js';

describe('Phase 10 experience entitlements', () => {
  it.each([
    [1, 2],
    [2, 4],
    [3, 5],
    [4, 6],
    [5, 7],
  ])('assigns class %i exactly %i entitlements', (rank, count) => {
    expect(
      experienceEntitlements(rank).filter(item => item.included),
    ).toHaveLength(count);
  });

  it('rejects unknown ranks', () => {
    expect(
      experienceEntitlements(6).some(item => item.included),
    ).toBe(false);
  });

  it('rejects invalid fractional ranks', () => {
    expect(
      experienceEntitlements(2.5).some(item => item.included),
    ).toBe(false);
  });

  it('does not grant private transfer to Explorer Class', () => {
    expect(
      experienceEntitlements(1).find(item => item.code === 'transfer')?.included,
    ).toBe(false);
  });
});

describe('Phase 10 spaceport access', () => {
  const valid = {
    included: true,
    active: true,
    ready: true,
    checkedIn: true,
    now: new Date('2027-02-01T09:00:00Z'),
    departureAt: new Date('2027-02-01T12:00:00Z'),
  };

  it('allows an eligible simulated passenger', () => {
    expect(experienceAccess(valid)).toBe('AVAILABLE');
  });

  it('rejects services outside the travel class', () => {
    expect(experienceAccess({
      ...valid, included: false,
    })).toBe('NOT_INCLUDED');
  });

  it('rejects an inactive journey', () => {
    expect(experienceAccess({
      ...valid, active: false,
    })).toBe('UNAVAILABLE');
  });

  it('requires passenger readiness', () => {
    expect(experienceAccess({
      ...valid, ready: false,
    })).toBe('PREPARATION_REQUIRED');
  });

  it('requires check-in', () => {
    expect(experienceAccess({
      ...valid, checkedIn: false,
    })).toBe('PREPARATION_REQUIRED');
  });

  it('prevents premature spaceport access', () => {
    expect(experienceAccess({
      ...valid,
      now: new Date('2027-02-01T07:59:59Z'),
    })).toBe('UPCOMING');
  });

  it('opens exactly four hours before departure', () => {
    expect(experienceAccess({
      ...valid,
      now: new Date('2027-02-01T08:00:00Z'),
    })).toBe('AVAILABLE');
  });

  it('closes at departure', () => {
    expect(experienceAccess({
      ...valid,
      now: valid.departureAt,
    })).toBe('CLOSED');
  });

  it('rejects invalid departure dates', () => {
    expect(experienceAccess({
      ...valid,
      departureAt: new Date('invalid'),
    })).toBe('UNAVAILABLE');
  });
});

describe('Phase 10 departure timeline', () => {
  const departure = new Date('2027-02-01T12:00:00Z');

  it('produces all six timeline milestones', () => {
    expect(departureTimeline(departure)).toHaveLength(6);
  });

  it('preserves the existing check-in opening policy', () => {
    expect(departureTimeline(departure)[0].at.toISOString())
      .toBe('2027-01-30T12:00:00.000Z');
  });

  it('preserves the existing boarding cutoff', () => {
    expect(departureTimeline(departure)[4].at.toISOString())
      .toBe('2027-02-01T11:30:00.000Z');
  });

  it('preserves the scheduled departure', () => {
    expect(departureTimeline(departure)[5].at)
      .toEqual(departure);
  });
});
