import { describe, expect, it } from 'vitest';
import {
  adminDateRange,
  adminPagination,
  adminSearch,
} from './administration-query.js';

describe('Administration query validation', () => {
  it('defaults to bounded pagination', () => {
    expect(
      adminPagination(undefined, undefined),
    ).toEqual({
      page: 1,
      limit: 25,
      skip: 0,
    });
  });

  it('calculates the correct offset', () => {
    expect(
      adminPagination('3', '20'),
    ).toEqual({
      page: 3,
      limit: 20,
      skip: 40,
    });
  });

  it.each([
    '0',
    '-1',
    '1.5',
    '10001',
    'abc',
    '01',
  ])('rejects invalid pages: %s', (page) => {
    expect(() =>
      adminPagination(page, '25'),
    ).toThrow();
  });

  it('rejects oversized page limits', () => {
    expect(() =>
      adminPagination('1', '101'),
    ).toThrow();
  });

  it('rejects repeated pagination parameters', () => {
    expect(() =>
      adminPagination(['1', '2'], '25'),
    ).toThrow();
  });

  it('uses an inclusive calendar-day range', () => {
    const range = adminDateRange(
      '2026-12-01',
      '2026-12-17',
    );

    expect(range.start.toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );

    expect(range.end.toISOString()).toBe(
      '2026-12-18T00:00:00.000Z',
    );
  });

  it('defaults to the latest 30 UTC calendar days', () => {
    const range = adminDateRange(
      undefined,
      undefined,
      new Date('2026-12-17T12:00:00.000Z'),
    );

    expect(range.start.toISOString()).toBe(
      '2026-11-18T00:00:00.000Z',
    );

    expect(range.end.toISOString()).toBe(
      '2026-12-18T00:00:00.000Z',
    );
  });

  it('rejects reversed date ranges', () => {
    expect(() =>
      adminDateRange(
        '2026-12-17',
        '2026-12-01',
      ),
    ).toThrow();
  });

  it('rejects nonexistent calendar dates', () => {
    expect(() =>
      adminDateRange(
        '2026-02-30',
        '2026-03-01',
      ),
    ).toThrow();
  });

  it('rejects oversized date ranges', () => {
    expect(() =>
      adminDateRange(
        '2024-01-01',
        '2026-01-01',
      ),
    ).toThrow();
  });

  it('normalizes search whitespace', () => {
    expect(adminSearch('  ORVIA  ')).toBe('ORVIA');
  });

  it('rejects oversized searches', () => {
    expect(() =>
      adminSearch('x'.repeat(101)),
    ).toThrow();
  });

  it('rejects non-string searches', () => {
    expect(() =>
      adminSearch(['ORVIA']),
    ).toThrow();
  });
});
