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

import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordService } from './services/password.service.js';

describe('AuthService - Login', () => {
  let service: AuthService;

  const prisma = {
    user: {
      findUnique: vi.fn(),
    },
    authAuditLog: {
      create: vi.fn(),
    },
    session: {
      create: vi.fn(),
    },
  };

  const passwordService = {
    verify: vi.fn(),
    verifyDummy: vi.fn(),
  };

  const credentials = {
    email: 'passenger@example.com',
    password: 'ORVIA-Test-Password-2026',
  };

  const activeUser = {
    id: 'test-user-id',
    passwordHash: 'mock-password-hash',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.user.findUnique.mockResolvedValue(activeUser);
    prisma.authAuditLog.create.mockResolvedValue({});
    passwordService.verify.mockResolvedValue(true);
    passwordService.verifyDummy.mockResolvedValue(undefined);

    service = new AuthService(
      prisma as unknown as PrismaService,
      passwordService as unknown as PasswordService,
    );
  });

  // TEST 1

  it('should normalize the email address', async () => {
    await service.login({
      ...credentials,
      email: '  PASSENGER@EXAMPLE.COM  ',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          email: 'passenger@example.com',
        },
      }),
    );
  });

  // TEST 2

  it('should verify the stored password hash', async () => {
    await service.login(credentials);

    expect(passwordService.verify).toHaveBeenCalledWith(
      activeUser.passwordHash,
      credentials.password,
    );
  });

  // TEST 3

  it('should reject an unknown email address', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login(credentials),
    ).rejects.toThrow(UnauthorizedException);
  });

  // TEST 4

  it('should perform dummy verification for unknown users', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login(credentials),
    ).rejects.toThrow(UnauthorizedException);

    expect(passwordService.verifyDummy).toHaveBeenCalledWith(
      credentials.password,
    );

    expect(passwordService.verify).not.toHaveBeenCalled();
  });

  // TEST 5

  it('should reject an incorrect password', async () => {
    passwordService.verify.mockResolvedValue(false);

    await expect(
      service.login(credentials),
    ).rejects.toThrow('Invalid email or password.');
  });

  // TEST 6

  it('should record an unknown account audit event', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login(credentials),
    ).rejects.toThrow(UnauthorizedException);

    expect(prisma.authAuditLog.create).toHaveBeenCalledWith({
      data: {
        userId: null,
        event: 'LOGIN_FAILED',
        success: false,
        metadata: {
          reason: 'INVALID_CREDENTIALS',
        },
      },
    });
  });

  // TEST 7

  it('should record an incorrect password audit event', async () => {
    passwordService.verify.mockResolvedValue(false);

    await expect(
      service.login(credentials),
    ).rejects.toThrow(UnauthorizedException);

    expect(prisma.authAuditLog.create).toHaveBeenCalledWith({
      data: {
        userId: activeUser.id,
        event: 'LOGIN_FAILED',
        success: false,
        metadata: {
          reason: 'INVALID_CREDENTIALS',
        },
      },
    });
  });

  // TEST 8

  it('should reject an unverified passenger account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
    });

    await expect(
      service.login(credentials),
    ).rejects.toThrow('Please verify your email address.');

    expect(prisma.authAuditLog.create).toHaveBeenCalledWith({
      data: {
        userId: activeUser.id,
        event: 'LOGIN_FAILED',
        success: false,
        metadata: {
          reason: 'EMAIL_NOT_VERIFIED',
        },
      },
    });
  });

  // TEST 9

  it('should reject an active account without verified email', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      emailVerifiedAt: null,
    });

    await expect(
      service.login(credentials),
    ).rejects.toThrow(ForbiddenException);
  });

  // TEST 10

  it('should reject a suspended account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: 'SUSPENDED',
    });

    await expect(
      service.login(credentials),
    ).rejects.toThrow('This account is currently unavailable.');
  });

  // TEST 11

  it('should reject a deactivated account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: 'DEACTIVATED',
    });

    await expect(
      service.login(credentials),
    ).rejects.toThrow(ForbiddenException);
  });

  // TEST 12

  it('should not disclose account status for an incorrect password', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...activeUser,
      status: 'SUSPENDED',
    });

    passwordService.verify.mockResolvedValue(false);

    await expect(
      service.login(credentials),
    ).rejects.toThrow(UnauthorizedException);
  });

  // TEST 13

it('should accept valid credentials for an eligible account', async () => {
  const result = await service.login(credentials);

  expect(result).toEqual({
    userId: activeUser.id,
    expectedPasswordHash: activeUser.passwordHash,
  });

  expect(prisma.authAuditLog.create).not.toHaveBeenCalled();
  expect(prisma.session.create).not.toHaveBeenCalled();
});

// TEST 14

it('should return only the required internal session input', async () => {
  const result = await service.login(credentials);

  expect(Object.keys(result).sort()).toEqual([
    'expectedPasswordHash',
    'userId',
  ]);

  expect(result).not.toHaveProperty('password');
  expect(result).not.toHaveProperty('accessToken');
  expect(result).not.toHaveProperty('refreshToken');
});
  // TEST 15

  it('should propagate unexpected database errors', async () => {
    prisma.user.findUnique.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(
      service.login(credentials),
    ).rejects.toThrow('Database unavailable');
  });
});