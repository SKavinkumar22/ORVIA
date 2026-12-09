import {
  ForbiddenException,
} from '@nestjs/common';

import type {
  ExecutionContext,
} from '@nestjs/common';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { CsrfOriginGuard } from './csrf-origin.guard.js';

describe('CsrfOriginGuard - Security', () => {
  let guard: CsrfOriginGuard;

  function createContext(
    origin?: string | string[],
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            origin,
          },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('CORS_ORIGINS', '');

    guard = new CsrfOriginGuard();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // TEST 1
  it('should allow the development frontend origin', () => {
    expect(
      guard.canActivate(
        createContext('http://localhost:5173'),
      ),
    ).toBe(true);
  });

  // TEST 2
  it('should allow the production preview origin in development', () => {
    expect(
      guard.canActivate(
        createContext('http://localhost:4173'),
      ),
    ).toBe(true);
  });

  // TEST 3
  it('should reject an untrusted origin', () => {
    expect(() =>
      guard.canActivate(
        createContext('https://untrusted.example.com'),
      ),
    ).toThrow(ForbiddenException);
  });

  // TEST 4
  it('should reject a missing origin header', () => {
    expect(() =>
      guard.canActivate(createContext()),
    ).toThrow(ForbiddenException);
  });

  // TEST 5
  it('should reject a null origin', () => {
    expect(() =>
      guard.canActivate(createContext('null')),
    ).toThrow(ForbiddenException);
  });

  // TEST 6
  it('should reject a similar but unauthorized origin', () => {
    expect(() =>
      guard.canActivate(
        createContext('http://localhost:51730'),
      ),
    ).toThrow(ForbiddenException);
  });

  // TEST 7
  it('should reject multiple origin values', () => {
    expect(() =>
      guard.canActivate(
        createContext([
          'http://localhost:5173',
          'https://untrusted.example.com',
        ]),
      ),
    ).toThrow(ForbiddenException);
  });

  // TEST 8
  it('should allow an explicitly configured origin', () => {
    vi.stubEnv(
      'CORS_ORIGINS',
      'https://orvia.example.com',
    );

    expect(
      guard.canActivate(
        createContext('https://orvia.example.com'),
      ),
    ).toBe(true);
  });

  // TEST 9
  it('should support multiple configured origins', () => {
    vi.stubEnv(
      'CORS_ORIGINS',
      'https://orvia.example.com, https://app.example.com',
    );

    expect(
      guard.canActivate(
        createContext('https://app.example.com'),
      ),
    ).toBe(true);
  });

  // TEST 10
  it('should prioritize explicitly configured origins', () => {
    vi.stubEnv(
      'CORS_ORIGINS',
      'https://orvia.example.com',
    );

    expect(() =>
      guard.canActivate(
        createContext('http://localhost:5173'),
      ),
    ).toThrow(ForbiddenException);
  });

  // TEST 11
  it('should deny default localhost origins in production', () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(() =>
      guard.canActivate(
        createContext('http://localhost:5173'),
      ),
    ).toThrow(ForbiddenException);
  });

  // TEST 12
  it('should allow trusted production origins', () => {
    vi.stubEnv('NODE_ENV', 'production');

    vi.stubEnv(
      'CORS_ORIGINS',
      'https://orvia.example.com',
    );

    expect(
      guard.canActivate(
        createContext('https://orvia.example.com'),
      ),
    ).toBe(true);
  });

  // TEST 13
  it('should not interpret a wildcard as an allowed website', () => {
    vi.stubEnv('CORS_ORIGINS', '*');

    expect(() =>
      guard.canActivate(
        createContext('https://untrusted.example.com'),
      ),
    ).toThrow(ForbiddenException);
  });
});