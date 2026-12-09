import type { SessionRevocationService } from './services/session-revocation.service.js';
import type { SessionManagementService } from './services/session-management.service.js';

import {
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type {
  Request,
  Response,
} from 'express';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

import { SessionService } from './services/session.service.js';
import { AuthCookieService } from './services/auth-cookie.service.js';
import { RefreshTokenService } from './services/refresh-token.service.js';

describe('AuthController - Security', () => {
  let controller: AuthController;

  // ========================================
  // MOCK SERVICES
  // ========================================

  const authService = {
    register: vi.fn(),
    login: vi.fn(),
  };

  const sessionService = {
    createSession: vi.fn(),
  };

  const cookieService = {
    setRefreshToken: vi.fn(),
    readRefreshToken: vi.fn(),
    clearRefreshToken: vi.fn(),
  };

  const refreshTokenService = {
    rotate: vi.fn(),
  };

  // ========================================
  // TEST DATA
  // ========================================

  const credentials = {
    email: 'passenger@example.com',
    password: 'ORVIA-Test-Password-2026',
  };

  const verifiedCredentials = {
    userId: 'test-user-id',
    expectedPasswordHash: 'test-password-hash',
  };

  const session = {
    sessionId: 'test-session-id',
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    accessExpiresIn: 900,
    refreshExpiresAt: new Date(
      Date.now() + 604800000,
    ),
  };

  const request = {
    ip: '127.0.0.1',
    get: vi.fn(),
  };

  const response = {} as Response;

  // ========================================
  // TEST INITIALIZATION
  // ========================================

  beforeEach(() => {
    vi.resetAllMocks();

    request.get.mockReturnValue(
      'ORVIA Test Browser',
    );

    authService.login.mockResolvedValue(
      verifiedCredentials,
    );

    sessionService.createSession.mockResolvedValue(
      session,
    );

    controller = new AuthController(
      authService as unknown as AuthService,
      sessionService as unknown as SessionService,
      cookieService as unknown as AuthCookieService,
      refreshTokenService as unknown as RefreshTokenService,
      {} as unknown as SessionRevocationService,
      {} as unknown as SessionManagementService,
    );
  });

  // ========================================
  // TEST 1 - CREDENTIAL VERIFICATION
  // ========================================

  it('should verify passenger credentials', async () => {
    await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(authService.login).toHaveBeenCalledWith(
      credentials,
    );
  });

  // ========================================
  // TEST 2 - SESSION CREATION
  // ========================================

  it('should create a session using verified credentials', async () => {
    await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(
      sessionService.createSession,
    ).toHaveBeenCalledWith({
      userId: verifiedCredentials.userId,

      expectedPasswordHash:
        verifiedCredentials.expectedPasswordHash,

      context: {
        ipAddress: '127.0.0.1',
        userAgent: 'ORVIA Test Browser',
      },
    });
  });

  // ========================================
  // TEST 3 - REFRESH COOKIE DELIVERY
  // ========================================

  it('should deliver refresh token through the cookie service', async () => {
    await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(
      cookieService.setRefreshToken,
    ).toHaveBeenCalledWith(
      response,
      session.refreshToken,
      session.refreshExpiresAt,
    );
  });

  // ========================================
  // TEST 4 - AUTHENTICATED RESPONSE
  // ========================================

  it('should return the expected authenticated response', async () => {
    const result = await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(result).toEqual({
      success: true,
      authenticated: true,
      message: 'Login successful.',
      accessToken: session.accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    });
  });

  // ========================================
  // TEST 5 - REFRESH TOKEN PROTECTION
  // ========================================

  it('should not expose the raw refresh token', async () => {
    const result = await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(result).not.toHaveProperty(
      'refreshToken',
    );

    expect(JSON.stringify(result)).not.toContain(
      session.refreshToken,
    );
  });

  // ========================================
  // TEST 6 - PASSWORD PROTECTION
  // ========================================

  it('should not expose the password or password hash', async () => {
    const result = await controller.login(
      credentials,
      request as unknown as Request,
      response,
    );

    expect(result).not.toHaveProperty(
      'password',
    );

    expect(result).not.toHaveProperty(
      'passwordHash',
    );

    expect(result).not.toHaveProperty(
      'expectedPasswordHash',
    );

    expect(JSON.stringify(result)).not.toContain(
      verifiedCredentials.expectedPasswordHash,
    );

    expect(JSON.stringify(result)).not.toContain(
      credentials.password,
    );
  });

  // ========================================
  // TEST 7 - INVALID CREDENTIAL REJECTION
  // ========================================

  it('should not create a session for invalid credentials', async () => {
    authService.login.mockRejectedValue(
      new UnauthorizedException(
        'Invalid email or password.',
      ),
    );

    await expect(
      controller.login(
        credentials,
        request as unknown as Request,
        response,
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      sessionService.createSession,
    ).not.toHaveBeenCalled();

    expect(
      cookieService.setRefreshToken,
    ).not.toHaveBeenCalled();
  });

  // ========================================
  // TEST 8 - UNVERIFIED ACCOUNT PROTECTION
  // ========================================

  it('should not create a session for unverified accounts', async () => {
    authService.login.mockRejectedValue(
      new ForbiddenException(
        'Please verify your email address.',
      ),
    );

    await expect(
      controller.login(
        credentials,
        request as unknown as Request,
        response,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(
      sessionService.createSession,
    ).not.toHaveBeenCalled();

    expect(
      cookieService.setRefreshToken,
    ).not.toHaveBeenCalled();
  });

  // ========================================
  // TEST 9 - SESSION FAILURE HANDLING
  // ========================================

  it('should not issue a cookie when session creation fails', async () => {
    sessionService.createSession.mockRejectedValue(
      new Error('Session creation failed'),
    );

    await expect(
      controller.login(
        credentials,
        request as unknown as Request,
        response,
      ),
    ).rejects.toThrow('Session creation failed');

    expect(
      cookieService.setRefreshToken,
    ).not.toHaveBeenCalled();
  });

  // ========================================
  // TEST 10 - OPTIONAL SESSION METADATA
  // ========================================

  it('should support requests without optional session metadata', async () => {
    const minimalRequest = {
      get: vi.fn().mockReturnValue(undefined),
    };

    await controller.login(
      credentials,
      minimalRequest as unknown as Request,
      response,
    );

    expect(
      sessionService.createSession,
    ).toHaveBeenCalledWith({
      ...verifiedCredentials,
      context: {},
    });
  });

  // ========================================
  // TEST 11 - REGISTRATION REGRESSION
  // ========================================

  it('should preserve the registration endpoint behaviour', async () => {
    const registration = {
      firstName: 'Test',
      lastName: 'Passenger',
      email: credentials.email,
      password: credentials.password,
    };

    const expected = {
      success: true,
      message: 'Registration request received.',
    };

    authService.register.mockResolvedValue(
      expected,
    );

    const result =
      await controller.register(registration);

    expect(result).toEqual(expected);

    expect(
      authService.register,
    ).toHaveBeenCalledWith(registration);
  });
});