import { UnauthorizedException } from '@nestjs/common';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { PrismaService } from '../../prisma/prisma.service.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

describe('SessionService - Security', () => {
  let service: SessionService;

  const tx = {
    user: {
      updateMany: vi.fn(),
    },
    session: {
      create: vi.fn(),
    },
    authAuditLog: {
      create: vi.fn(),
    },
  };

  const prisma = {
    $transaction: vi.fn(),
  };

  const tokenService = {
    generateAccessToken: vi.fn(),
    generateRefreshToken: vi.fn(),
    getAccessTokenLifetime: vi.fn(),
  };

  const refreshExpiry = new Date(
    Date.now() + 604800000,
  );

  const input = {
    userId: 'test-user-id',
    expectedPasswordHash: 'test-password-hash',
    context: {
      ipAddress: '127.0.0.1',
      userAgent: 'ORVIA Test Browser',
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();

    tx.user.updateMany.mockResolvedValue({
      count: 1,
    });

    tx.session.create.mockResolvedValue({});
    tx.authAuditLog.create.mockResolvedValue({});

    prisma.$transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => callback(tx),
    );

    tokenService.generateAccessToken.mockResolvedValue(
      'test-access-token',
    );

    tokenService.generateRefreshToken.mockReturnValue({
      token: 'test-refresh-token',
      tokenHash: 'a'.repeat(64),
      expiresAt: refreshExpiry,
    });

    tokenService.getAccessTokenLifetime.mockReturnValue(
      900,
    );

    service = new SessionService(
      prisma as unknown as PrismaService,
      tokenService as unknown as TokenService,
    );
  });

  // TEST 1

  it('should create a successful authenticated session', async () => {
    const result = await service.createSession(input);

    expect(result).toEqual({
      sessionId: expect.any(String),
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
      accessExpiresIn: 900,
      refreshExpiresAt: refreshExpiry,
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);

    expect(
      tokenService.generateAccessToken,
    ).toHaveBeenCalledWith(
      input.userId,
      result.sessionId,
    );
  });

  // TEST 2

  it('should generate unique session identifiers', async () => {
    const first = await service.createSession(input);
    const second = await service.createSession(input);

    expect(first.sessionId).not.toBe(second.sessionId);
  });

  // TEST 3

  it('should generate unique token family identifiers', async () => {
    await service.createSession(input);
    await service.createSession(input);

    const first =
      tx.session.create.mock.calls[0]![0].data.familyId;

    const second =
      tx.session.create.mock.calls[1]![0].data.familyId;

    expect(first).not.toBe(second);
  });

  // TEST 4

  it('should recheck account eligibility', async () => {
    await service.createSession(input);

    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: input.userId,
          status: 'ACTIVE',
          emailVerifiedAt: {
            not: null,
          },
        }),
      }),
    );
  });

  // TEST 5

  it('should recheck the expected password hash', async () => {
    await service.createSession(input);

    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          passwordHash: input.expectedPasswordHash,
        }),
      }),
    );
  });

  // TEST 6

  it('should reject an ineligible account', async () => {
    tx.user.updateMany.mockResolvedValue({
      count: 0,
    });

    await expect(
      service.createSession(input),
    ).rejects.toThrow(UnauthorizedException);

    expect(tx.session.create).not.toHaveBeenCalled();
    expect(tx.authAuditLog.create).not.toHaveBeenCalled();
  });

  // TEST 7

  it('should store only the hashed refresh token', async () => {
    await service.createSession(input);

    const data =
      tx.session.create.mock.calls[0]![0].data;

    expect(data.refreshTokenHash).toBe('a'.repeat(64));

    expect(data).not.toHaveProperty('refreshToken');

    expect(JSON.stringify(data)).not.toContain(
      'test-refresh-token',
    );

    expect(JSON.stringify(data)).not.toContain(
      'test-access-token',
    );
  });

  // TEST 8

  it('should update the last successful login timestamp', async () => {
    await service.createSession(input);

    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          lastLoginAt: expect.any(Date),
        },
      }),
    );
  });

  // TEST 9

  it('should create a successful login audit record', async () => {
    const result = await service.createSession(input);

    expect(tx.authAuditLog.create).toHaveBeenCalledWith({
      data: {
        userId: input.userId,
        event: 'LOGIN_SUCCESS',
        success: true,
        ipAddress: '127.0.0.1',
        userAgent: 'ORVIA Test Browser',
        metadata: {
          sessionId: result.sessionId,
        },
      },
    });
  });

  // TEST 10

  it('should record the session IP address', async () => {
    await service.createSession(input);

    expect(tx.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ipAddress: '127.0.0.1',
        }),
      }),
    );
  });

  // TEST 11

  it('should truncate oversized user agent values', async () => {
    await service.createSession({
      ...input,
      context: {
        ipAddress: '127.0.0.1',
        userAgent: 'A'.repeat(1000),
      },
    });

    const sessionData =
      tx.session.create.mock.calls[0]![0].data;

    const auditData =
      tx.authAuditLog.create.mock.calls[0]![0].data;

    expect(sessionData.userAgent).toHaveLength(512);
    expect(auditData.userAgent).toHaveLength(512);
  });

  // TEST 12

  it('should support missing optional session metadata', async () => {
    await service.createSession({
      userId: input.userId,
      expectedPasswordHash: input.expectedPasswordHash,
    });

    expect(tx.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ipAddress: null,
          userAgent: null,
        }),
      }),
    );
  });

  // TEST 13

  it('should reject failed session database operations', async () => {
    tx.session.create.mockRejectedValue(
      new Error('Session database failure'),
    );

    await expect(
      service.createSession(input),
    ).rejects.toThrow('Session database failure');

    expect(tx.authAuditLog.create).not.toHaveBeenCalled();
  });

  // TEST 14

  it('should reject failed authentication audit operations', async () => {
    tx.authAuditLog.create.mockRejectedValue(
      new Error('Audit database failure'),
    );

    await expect(
      service.createSession(input),
    ).rejects.toThrow('Audit database failure');
  });

  // TEST 15

  it('should reject token generation failures before database writes', async () => {
    tokenService.generateAccessToken.mockRejectedValue(
      new Error('Token generation failed'),
    );

    await expect(
      service.createSession(input),
    ).rejects.toThrow('Token generation failed');

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.session.create).not.toHaveBeenCalled();
  });
});