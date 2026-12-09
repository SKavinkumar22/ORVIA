import { ServiceUnavailableException } from '@nestjs/common';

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
import { SessionRevocationService } from './session-revocation.service.js';

describe('SessionRevocationService - Security', () => {
  let service: SessionRevocationService;

  const rawToken = 'A'.repeat(86);
  const tokenHash = 'a'.repeat(64);

  const context = {
    ipAddress: '127.0.0.1',
    userAgent: 'ORVIA Test Browser',
  };

  const activeSession = {
    id: 'test-session-id',
    userId: 'test-user-id',
    familyId: 'test-family-id',
    revokedAt: null,
    replacedById: null,
    expiresAt: new Date(Date.now() + 3600000),
  };

  const tx = {
    session: {
      findUnique: vi.fn(),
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

    tx.session.findUnique.mockResolvedValue(
      activeSession,
    );

    tx.session.updateMany.mockResolvedValue({
      count: 1,
    });

    tx.authAuditLog.create.mockResolvedValue({});

    tokenService.hashRefreshToken.mockReturnValue(
      tokenHash,
    );

    prisma.$transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => callback(tx),
    );

    service = new SessionRevocationService(
      prisma as unknown as PrismaService,
      tokenService as unknown as TokenService,
    );
  });

  // TEST 1 - MALFORMED TOKEN

  it('should safely ignore malformed refresh tokens', async () => {
    await service.logout('invalid-token');

    expect(
      prisma.$transaction,
    ).not.toHaveBeenCalled();

    expect(
      tokenService.hashRefreshToken,
    ).not.toHaveBeenCalled();
  });

  // TEST 2 - EMPTY TOKEN

  it('should safely ignore empty refresh tokens', async () => {
    await service.logout('');

    expect(
      prisma.$transaction,
    ).not.toHaveBeenCalled();
  });

  // TEST 3 - HASHED TOKEN LOOKUP

  it('should locate sessions using the token hash', async () => {
    await service.logout(rawToken);

    expect(
      tokenService.hashRefreshToken,
    ).toHaveBeenCalledWith(rawToken);

    expect(
      tx.session.findUnique,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          refreshTokenHash: tokenHash,
        },
      }),
    );
  });

  // TEST 4 - UNKNOWN SESSION

  it('should safely handle unknown sessions', async () => {
    tx.session.findUnique.mockResolvedValue(null);

    await service.logout(rawToken);

    expect(
      tx.session.updateMany,
    ).not.toHaveBeenCalled();

    expect(
      tx.authAuditLog.create,
    ).not.toHaveBeenCalled();
  });

  // TEST 5 - EXPIRED SESSION

  it('should safely ignore expired sessions', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      expiresAt: new Date(Date.now() - 1000),
    });

    await service.logout(rawToken);

    expect(
      tx.session.updateMany,
    ).not.toHaveBeenCalled();
  });

  // TEST 6 - ALREADY REVOKED SESSION

  it('should safely handle an already revoked session', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
      replacedById: null,
    });

    await service.logout(rawToken);

    expect(
      tx.session.updateMany,
    ).not.toHaveBeenCalled();

    expect(
      tx.authAuditLog.create,
    ).not.toHaveBeenCalled();
  });

  // TEST 7 - SESSION FAMILY REVOCATION

  it('should revoke the current session family', async () => {
    await service.logout(rawToken);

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

  // TEST 8 - ROTATED SESSION REVOCATION

  it('should revoke a session family using a previously rotated token', async () => {
    tx.session.findUnique.mockResolvedValue({
      ...activeSession,
      revokedAt: new Date(),
      replacedById: 'replacement-session-id',
    });

    await service.logout(rawToken);

    expect(
      tx.session.updateMany,
    ).toHaveBeenCalledTimes(1);
  });

  // TEST 9 - LOGOUT AUDIT

  it('should record a successful logout audit event', async () => {
    await service.logout(rawToken, context);

    expect(
      tx.authAuditLog.create,
    ).toHaveBeenCalledWith({
      data: {
        userId: activeSession.userId,
        event: 'LOGOUT',
        success: true,

        ipAddress: context.ipAddress,
        userAgent: context.userAgent,

        metadata: {
          sessionId: activeSession.id,
          familyId: activeSession.familyId,
          revokedSessions: 1,
        },
      },
    });
  });

  // TEST 10 - IDEMPOTENT LOGOUT

  it('should avoid duplicate logout audit records', async () => {
    tx.session.updateMany.mockResolvedValue({
      count: 0,
    });

    await service.logout(rawToken);

    expect(
      tx.authAuditLog.create,
    ).not.toHaveBeenCalled();
  });

  // TEST 11 - OPTIONAL METADATA

  it('should support missing optional session metadata', async () => {
    await service.logout(rawToken);

    expect(
      tx.authAuditLog.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ipAddress: null,
          userAgent: null,
        }),
      }),
    );
  });

  // TEST 12 - USER AGENT PROTECTION

  it('should truncate oversized user agent values', async () => {
    await service.logout(rawToken, {
      userAgent: 'A'.repeat(1000),
    });

    const data =
      tx.authAuditLog.create.mock.calls[0]![0].data;

    expect(data.userAgent).toHaveLength(512);
  });

  // TEST 13 - TRANSACTION RETRY

  it('should retry serializable transaction conflicts', async () => {
    prisma.$transaction.mockRejectedValueOnce(
      transactionConflict(),
    );

    await service.logout(rawToken);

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

  // TEST 14 - MAXIMUM RETRY LIMIT

  it('should stop after the maximum retry limit', async () => {
    prisma.$transaction.mockRejectedValue(
      transactionConflict(),
    );

    await expect(
      service.logout(rawToken),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledTimes(5);
  });

  // TEST 15 - DATABASE FAILURE

  it('should propagate unexpected database errors', async () => {
    prisma.$transaction.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(
      service.logout(rawToken),
    ).rejects.toThrow('Database unavailable');

    expect(
      prisma.$transaction,
    ).toHaveBeenCalledTimes(1);
  });
});