import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  calculateCompletion,
} from './profile-completion.js';

const complete = {
  firstName: 'ORVIA',
  lastName: 'Passenger',
  nationality: 'Indian',
  country: 'India',
  city: 'Coimbatore',
  timezone: 'Asia/Kolkata',
  language: 'en',
};

describe('Passenger profile completion', () => {
  it('returns 100 percent for a complete profile', () => {
    const result = calculateCompletion(complete);

    expect(result.percentage).toBe(100);
    expect(result.isComplete).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it('returns 0 percent for an empty profile', () => {
    const result = calculateCompletion({
      firstName: '',
      lastName: '',
      nationality: null,
      country: null,
      city: null,
      timezone: null,
      language: null,
    });

    expect(result.percentage).toBe(0);
    expect(result.completed).toBe(0);
  });

  it('calculates partial profile completion', () => {
    const result = calculateCompletion({
      ...complete,
      nationality: null,
      country: null,
      city: null,
      timezone: null,
    });

    expect(result.percentage).toBe(43);
    expect(result.completed).toBe(3);
    expect(result.total).toBe(7);
  });

  it('identifies missing fields', () => {
    const result = calculateCompletion({
      ...complete,
      city: null,
      timezone: null,
    });

    expect(result.missing).toEqual([
      'city',
      'timezone',
    ]);
  });

  it('treats whitespace-only values as missing', () => {
    const result = calculateCompletion({
      ...complete,
      city: '   ',
    });

    expect(result.missing).toContain('city');
    expect(result.isComplete).toBe(false);
  });

  it('does not require an optional phone number', () => {
    expect(
      calculateCompletion(complete).isComplete,
    ).toBe(true);
  });
});