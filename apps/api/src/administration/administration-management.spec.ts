import { describe, expect, it } from 'vitest';
import {
  validatePassengerTransition,
  validateManagementReason,
} from './administration-management.service.js';

describe('Passenger administrative transitions', () => {
  it('allows suspension of active passengers', () => {
    expect(() =>
      validatePassengerTransition(
        'ACTIVE', 'SUSPENDED', true,
      ),
    ).not.toThrow();
  });

  it('allows verified suspended passengers to reactivate', () => {
    expect(() =>
      validatePassengerTransition(
        'SUSPENDED', 'ACTIVE', true,
      ),
    ).not.toThrow();
  });

  it('rejects activation without email verification', () => {
    expect(() =>
      validatePassengerTransition(
        'SUSPENDED', 'ACTIVE', false,
      ),
    ).toThrow();
  });

  it.each([
    'PENDING_VERIFICATION',
    'DEACTIVATED',
    'UNKNOWN',
  ])('rejects unsupported activation: %s', (status) => {
    expect(() =>
      validatePassengerTransition(
        status, 'ACTIVE', true,
      ),
    ).toThrow();
  });

  it('allows idempotent suspension', () => {
    expect(() =>
      validatePassengerTransition(
        'SUSPENDED', 'SUSPENDED', true,
      ),
    ).not.toThrow();
  });

  it('normalizes administrative reasons', () => {
    expect(
      validateManagementReason('  Account review  '),
    ).toBe('Account review');
  });

  it('rejects empty reasons', () => {
    expect(() =>
      validateManagementReason('   '),
    ).toThrow();
  });

  it('rejects oversized reasons', () => {
    expect(() =>
      validateManagementReason('x'.repeat(241)),
    ).toThrow();
  });

  it('rejects control characters', () => {
    expect(() =>
      validateManagementReason('Account\nreview'),
    ).toThrow();
  });
});
