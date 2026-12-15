import { describe, expect, it } from 'vitest';
import { checkInWindow, readiness } from './departure.rules.js';

describe('Phase 10 readiness rules', () => {
  const departure = new Date('2027-02-01T12:00:00Z');

  it('opens check-in exactly 48 hours before departure', () => {
    const now = new Date('2027-01-30T12:00:00Z');
    expect(checkInWindow(now, departure).open).toBe(true);
  });

  it('does not open check-in early', () => {
    const now = new Date('2027-01-30T11:59:59Z');
    expect(checkInWindow(now, departure).state).toBe('UPCOMING');
  });

  it('closes check-in exactly two hours before departure', () => {
    const now = new Date('2027-02-01T10:00:00Z');
    expect(checkInWindow(now, departure).open).toBe(false);
  });

  it('keeps check-in open immediately before cutoff', () => {
    const now = new Date('2027-02-01T09:59:59Z');
    expect(checkInWindow(now, departure).open).toBe(true);
  });

  it('rejects check-in after departure', () => {
    const now = new Date('2027-02-02T12:00:00Z');
    expect(checkInWindow(now, departure).state).toBe('CLOSED');
  });

  it('requires every base readiness requirement', () => {
    const result = readiness({
      reservation: true,
      payment: true,
      training: true,
      assessment: true,
    });

    expect(result.ready).toBe(true);
    expect(result.percent).toBe(100);
  });

  it('blocks an unpaid reservation', () => {
    const result = readiness({
      reservation: true,
      payment: false,
      training: true,
      assessment: true,
    });

    expect(result.ready).toBe(false);
    expect(result.percent).toBe(75);
  });

  it('blocks incomplete training', () => {
    expect(readiness({
      reservation: true,
      payment: true,
      training: false,
      assessment: true,
    }).ready).toBe(false);
  });

  it('blocks incomplete demo assessment', () => {
    expect(readiness({
      reservation: true,
      payment: true,
      training: true,
      assessment: false,
    }).ready).toBe(false);
  });

  it('blocks inactive reservations', () => {
    expect(readiness({
      reservation: false,
      payment: true,
      training: true,
      assessment: true,
    }).ready).toBe(false);
  });
});
