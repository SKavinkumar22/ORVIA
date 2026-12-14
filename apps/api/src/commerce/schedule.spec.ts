import { describe, expect, it } from 'vitest';
import { schedule } from './schedule.js';

describe('ORVIA sandbox payment schedules', () => {
  const start = new Date('2027-01-01T12:00:00Z');
  const departure = new Date('2027-02-01T12:00:00Z');
  const cutoff = new Date('2027-01-25T12:00:00Z');

  it('calculates full payment', () => {
    const result = schedule(1200000n, 1, start, departure);
    expect(result).toEqual([
      {
        sequence: 1,
        amount: 1200000n,
        dueAt: start,
      },
    ]);
  });

  it('calculates two equal instalments', () => {
    const result = schedule(1200000n, 2, start, departure);
    expect(result.map((x) => x.amount)).toEqual([
      600000n,
      600000n,
    ]);
  });

  it('calculates three equal instalments', () => {
    const result = schedule(1200000n, 3, start, departure);
    expect(result.map((x) => x.amount)).toEqual([
      400000n,
      400000n,
      400000n,
    ]);
  });

  it('places rounding differences in the final instalment', () => {
    const result = schedule(10001n, 3, start, departure);
    expect(result.map((x) => x.amount)).toEqual([
      3333n,
      3333n,
      3335n,
    ]);
  });

  it('reconciles the instalments exactly to the original total', () => {
    for (const total of [100n, 10001n, 999999999999n]) {
      for (const parts of [1, 2, 3]) {
        const result = schedule(total, parts, start, departure);
        expect(
          result.reduce((sum, item) => sum + item.amount, 0n),
        ).toBe(total);
      }
    }
  });

  it('makes the first instalment due immediately', () => {
    const result = schedule(1200000n, 3, start, departure);
    expect(result[0].dueAt).toEqual(start);
  });

  it('applies the seven-day final payment cutoff', () => {
    const result = schedule(1200000n, 3, start, departure);
    expect(result[2].dueAt).toEqual(cutoff);
  });

  it('distributes the intermediate due date evenly', () => {
    const result = schedule(1200000n, 3, start, departure);
    expect(result[1].dueAt).toEqual(
      new Date('2027-01-13T12:00:00Z'),
    );
  });

  it('supports a configurable final payment deadline', () => {
    const result = schedule(1200000n, 2, start, departure, 14);
    expect(result[1].dueAt).toEqual(
      new Date('2027-01-18T12:00:00Z'),
    );
  });

  it('rejects unsupported instalment counts', () => {
    for (const parts of [0, -1, 4, 5, 1.5]) {
      expect(
        schedule(1200000n, parts, start, departure),
      ).toEqual([]);
    }
  });

  it('rejects zero or negative payable amounts', () => {
    expect(schedule(0n, 1, start, departure)).toEqual([]);
    expect(schedule(-100n, 1, start, departure)).toEqual([]);
  });

  it('rejects amounts too small for the selected plan', () => {
    expect(schedule(2n, 3, start, departure)).toEqual([]);
  });

  it('rejects departures in the past', () => {
    const past = new Date('2026-12-01T12:00:00Z');
    expect(schedule(1200000n, 1, start, past)).toEqual([]);
  });

  it('offers only full payment when inside the cutoff', () => {
    const nearDeparture = new Date('2027-01-05T12:00:00Z');

    expect(
      schedule(1200000n, 2, start, nearDeparture),
    ).toEqual([]);

    expect(
      schedule(1200000n, 3, start, nearDeparture),
    ).toEqual([]);

    expect(
      schedule(1200000n, 1, start, nearDeparture),
    ).toHaveLength(1);
  });

  it('rejects invalid cutoff configuration', () => {
    for (const days of [0, -1, 366, 1.5, NaN]) {
      expect(() =>
        schedule(1200000n, 2, start, departure, days),
      ).toThrow();
    }
  });

  it('preserves precision for large financial amounts', () => {
    const total = 9007199254740993n;
    const result = schedule(total, 3, start, departure);

    expect(
      result.reduce((sum, item) => sum + item.amount, 0n),
    ).toBe(total);
  });

  it('produces sequential instalment numbers', () => {
    const result = schedule(1200000n, 3, start, departure);
    expect(result.map((x) => x.sequence)).toEqual([1, 2, 3]);
  });

  it('produces chronologically increasing instalment dates', () => {
    const result = schedule(1200000n, 3, start, departure);

    expect(result[0].dueAt.getTime())
      .toBeLessThan(result[1].dueAt.getTime());

    expect(result[1].dueAt.getTime())
      .toBeLessThan(result[2].dueAt.getTime());
  });
});