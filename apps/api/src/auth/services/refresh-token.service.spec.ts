import {
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TokenService } from './token.service.js';
import { RefreshTokenService } from './refresh-token.service.js';

describe('RefreshTokenService - Security', () => {
  let service: RefreshTokenService;
  let transactionCompleted: boolean;

  const rawToken = 'A'.repeat(86);
  const replacementToken = 'B'.repeat(86);

  const originalHash = 'a'.repeat(64);
  const replacementHash = 'b'.repeat(64);

  const context = {
    ipAddress: '127.0.0.1',
    userAgent: 'ORVIA Test Browser',
  };

  const currentExpiry = new Date(
    Date.now() + 3600000,
  );

  const replacementExpiry = new Date(
    Date.now() + 604800000,
  );

  const activeSession = {
    id: 'original-session-id',
    userId: 'test-user-id',
    familyId: 'original-family-id',

    refreshTokenHash: originalHash,

    expiresAt: currentExpiry,
    revokedAt: null,
    replacedById: null,

    user: {
      id: 'test-user-id',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  };

  const tx = {
    session: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },

    authAuditLog: {
      create: vi.fn(),
    },
  };

  const prisma = {
    $transaction: vi.fn(),
  };

  const tokenService = {
    hashRefreshToken: vi.fn(),
    generateRefreshToken: vi.fn(),
    generateAccessToken: vi.fn(),
    getAccessTokenLifetime: vi.fn(),
  };

  function transactionConflict() {
    return new Prisma.PrismaClientKnownRequestError(
      'Transaction write conflict',
      {
        code: 'P2034',
        clientVersion: '7.10.1',
      },
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();

    transactionCompleted = false;

    tx.session.findUnique.mockResolvedValue(
      activeSession,
    );

    tx.session.create.mockResolvedValue({});
    tx.session.update.mockResolvedValue({});

    tx.session.updateMany.mockResolvedValue({
      count: 1,
    });

    tx.authAuditLog.create.mockResolvedValue({});

    prisma.$transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => {
        const result = await callback(tx);

        transactionCompleted = true;

        return result;
      },
    );

    tokenService.hashRefreshToken.mockReturnValue(
      originalHash,
    );

    tokenService.generateRefreshToken.mockReturnValue({
      token: replacementToken,
      tokenHash: replacementHash,
      expiresAt: replacementExpiry,
    });

    tokenService.generateAccessToken.mockResolvedValue(
      'replacement-access-token',
    );

    tokenService.getAccessTokenLifetime.mockReturnValue(
      900,
    );

    service = new RefreshTokenService(
      prisma as unknown as PrismaService,
      tokenService as unknown as TokenService,
    );
  });

  // TOKEN VALIDATION

  // TEST 1

  it('should reject malformed refresh tokens', async () => {
    await expect(
      service.rotate('invalid-token'),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      prisma.$transaction,
    ).not.toHaveBeenCalled();
  });

  // TEST 2

  it('should reject unknown refresh tokens', async () => {
    tx.session.findUnique.mockResolvedValue(null);

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      tx.session.create,
    ).not.toHaveBeenCalled();
  });

  // TEST 3

  it('should reject expired sessions', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);
  });

  // TEST 4

  it('should reject revoked sessions', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      tx.session.create,
    ).not.toHaveBeenCalled();
  });

  // TEST 5

  it('should reject suspended accounts', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      user: {
        ...activeSession.user,
        status: 'SUSPENDED',
      },
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);
  });

  // TEST 6

  it('should reject deactivated accounts', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      user: {
        ...activeSession.user,
        status: 'DEACTIVATED',
      },
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);
  });

  // TEST 7

  it('should reject accounts without verified email', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      user: {
        ...activeSession.user,
        emailVerifiedAt: null,
      },
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);
  });

  // SUCCESSFUL TOKEN ROTATION

  // TEST 8

  it('should successfully rotate a valid refresh token', async () => {
    const result = await service.rotate(
      rawToken,
      context,
    );

    expect(result).toEqual({
      sessionId: expect.any(String),
      accessToken: 'replacement-access-token',
      refreshToken: replacementToken,
      accessExpiresIn: 900,
      refreshExpiresAt: currentExpiry,
    });

    expect(result.sessionId).not.toBe(
      activeSession.id,
    );
  });

  // TEST 9

  it('should locate sessions using only the token hash', async () => {
    await service.rotate(rawToken);

    expect(
      tokenService.hashRefreshToken,
    ).toHaveBeenCalledWith(rawToken);

    expect(
      tx.session.findUnique,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          refreshTokenHash: originalHash,
        },
      }),
    );
  });

  // TEST 10

  it('should preserve the original session family', async () => {
    await service.rotate(rawToken);

    expect(
      tx.session.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: activeSession.userId,
          familyId: activeSession.familyId,
          refreshTokenHash: replacementHash,
        }),
      }),
    );

    const data =
      tx.session.create.mock.calls[0]![0].data;

    expect(JSON.stringify(data)).not.toContain(
      replacementToken,
    );
  });

  // TEST 11

  it('should preserve the absolute session expiration', async () => {
    const result = await service.rotate(rawToken);

    expect(result.refreshExpiresAt.getTime()).toBe(
      currentExpiry.getTime(),
    );

    expect(
      tx.session.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          expiresAt: currentExpiry,
        }),
      }),
    );
  });

  // TEST 12

  it('should revoke and link the previous session', async () => {
    const result = await service.rotate(rawToken);

    expect(
      tx.session.update,
    ).toHaveBeenCalledWith({
      where: {
        id: activeSession.id,
      },

      data: {
        revokedAt: expect.any(Date),
        replacedById: result.sessionId,
        lastUsedAt: expect.any(Date),
      },
    });
  });

  // TEST 13

  it('should record successful rotation with session metadata', async () => {
    const result = await service.rotate(
      rawToken,
      context,
    );

    expect(
      tx.authAuditLog.create,
    ).toHaveBeenCalledWith({
      data: {
        userId: activeSession.userId,
        event: 'TOKEN_REFRESH',
        success: true,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,

        metadata: {
          previousSessionId: activeSession.id,
          sessionId: result.sessionId,
          familyId: activeSession.familyId,
        },
      },
    });

    expect(
      tokenService.generateAccessToken,
    ).toHaveBeenCalledWith(
      activeSession.userId,
      result.sessionId,
    );
  });

  // TOKEN REUSE DETECTION

  // TEST 14

  it('should revoke the entire session family when reuse is detected', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
      replacedById: 'replacement-session-id',
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      tx.session.updateMany,
    ).toHaveBeenCalledWith({
      where: {
        userId: activeSession.userId,
        familyId: activeSession.familyId,
        revokedAt: null,
      },

      data: {
        revokedAt: expect.any(Date),
      },
    });
  });

  // TEST 15

  it('should record a token reuse security audit', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
      replacedById: 'replacement-session-id',
    });

    await expect(
      service.rotate(rawToken, context),
    ).rejects.toThrow(UnauthorizedException);

    expect(
      tx.authAuditLog.create,
    ).toHaveBeenCalledWith({
      data: {
        userId: activeSession.userId,
        event: 'TOKEN_REUSE_DETECTED',
        success: false,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,

        metadata: {
          sessionId: activeSession.id,
          familyId: activeSession.familyId,
        },
      },
    });
  });

  // TEST 16

  it('should complete the transaction before rejecting token reuse', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
      replacedById: 'replacement-session-id',
    });

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(UnauthorizedException);

    expect(transactionCompleted).toBe(true);

    expect(
      tx.session.create,
    ).not.toHaveBeenCalled();

    expect(
      tokenService.generateAccessToken,
    ).not.toHaveBeenCalled();

    expect(
      tokenService.generateRefreshToken,
    ).not.toHaveBeenCalled();
  });

  // TRANSACTION SECURITY

  // TEST 17

  it('should retry serializable transaction conflicts', async () => {
    prisma.$transaction.mockRejectedValueOnce(
      transactionConflict(),
    );

    const result = await service.rotate(rawToken);

    expect(result.accessToken).toBe(
      'replacement-access-token',
    );

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledTimes(2);

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledWith(
      expect.any(Function),
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000,
      },
    );
  });

  // TEST 18

  it('should stop after the maximum retry limit', async () => {
    prisma.$transaction.mockRejectedValue(
      transactionConflict(),
    );

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledTimes(5);
  });

  // TEST 19

  it('should propagate unexpected database errors', async () => {
    prisma.$transaction.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow('Database unavailable');

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledTimes(1);
  });

  // TEST 20

  it('should reject rotation when audit persistence fails', async () => {
    tx.authAuditLog.create.mockRejectedValue(
      new Error('Audit persistence failed'),
    );

    await expect(
      service.rotate(rawToken),
    ).rejects.toThrow('Audit persistence failed');

    expect(transactionCompleted).toBe(false);
  });
});