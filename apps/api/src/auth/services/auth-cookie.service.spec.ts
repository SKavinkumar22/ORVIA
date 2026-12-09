import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { Response } from 'express';

import { AuthCookieService } from './auth-cookie.service.js';

describe('AuthCookieService - Security', () => {
  let service: AuthCookieService;

  const response = {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };

  const token = 'test-refresh-token';

  const expiresAt = new Date(
    Date.now() + 604800000,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NODE_ENV', 'development');

    service = new AuthCookieService();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // TEST 1
  it('should use the correct cookie name', () => {
    expect(service.getCookieName())
      .toBe('orvia_refresh');
  });

  // TEST 2
  it('should create an HttpOnly refresh cookie', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        httpOnly: true,
      }),
    );
  });

  // TEST 3
  it('should enforce SameSite Strict', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        sameSite: 'strict',
      }),
    );
  });

  // TEST 4
  it('should restrict the cookie to authentication routes', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        path: '/api/auth',
      }),
    );
  });

  // TEST 5
  it('should enforce Secure cookies in production', () => {
    vi.stubEnv('NODE_ENV', 'production');

    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        secure: true,
      }),
    );
  });

  // TEST 6
  it('should support local HTTP development', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        secure: false,
      }),
    );
  });

  // TEST 7
  it('should use Secure cookies outside development', () => {
    vi.stubEnv('NODE_ENV', '');

    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        secure: true,
      }),
    );
  });

  // TEST 8
  it('should apply the configured expiration date', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'orvia_refresh',
      token,
      expect.objectContaining({
        expires: expiresAt,
      }),
    );
  });

  // TEST 9
  it('should create a host-only cookie', () => {
    service.setRefreshToken(
      response as unknown as Response,
      token,
      expiresAt,
    );

    const options =
      response.cookie.mock.calls[0]![2];

    expect(options).not.toHaveProperty('domain');
  });

  // TEST 10
  it('should clear cookies using matching security options', () => {
    vi.stubEnv('NODE_ENV', 'production');

    service.clearRefreshToken(
      response as unknown as Response,
    );

    expect(response.clearCookie).toHaveBeenCalledWith(
      'orvia_refresh',
      {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/api/auth',
      },
    );
  });
});