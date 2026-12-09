import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './services/password.service.js';

describe('AuthService', () => {
  const prismaMock = {
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
  };

  const passwordServiceMock = {
    hash: vi.fn(),
  };

  const service = new AuthService(
    prismaMock as unknown as PrismaService,
    passwordServiceMock as unknown as PasswordService,
  );

  const dto = {
    firstName: 'Test',
    lastName: 'Passenger',
    email: 'Passenger@Example.com',
    password: 'ORVIA-Test-Password-2026',
    phone: '+919000000000',
  };

  beforeEach(() => {
    vi.resetAllMocks();

    passwordServiceMock.hash.mockResolvedValue(
      'mocked-argon2id-hash',
    );

    prismaMock.user.create.mockResolvedValue({
      id: 'test-user-id',
    });
  });

  it('should register a passenger successfully', async () => {
    const result = await service.register(dto);

    expect(result).toEqual({
      success: true,
      message: 'Registration request received.',
    });
  });

  it('should normalize the email address', async () => {
    await service.register(dto);

    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'passenger@example.com',
        }),
      }),
    );
  });

  it('should hash the password before database insertion', async () => {
    await service.register(dto);

    expect(passwordServiceMock.hash).toHaveBeenCalledWith(
      dto.password,
    );

    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          passwordHash: 'mocked-argon2id-hash',
        }),
      }),
    );
  });

  it('should assign CUSTOMER role and pending status', async () => {
    await service.register(dto);

    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: 'CUSTOMER',
          status: 'PENDING_VERIFICATION',
        }),
      }),
    );
  });

  it('should create a passenger profile', async () => {
    await service.register(dto);

    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          passengerProfile: {
            create: {
              language: 'en',
            },
          },
        }),
      }),
    );
  });

  it('should create a registration audit record', async () => {
    await service.register(dto);

    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          authAuditLogs: {
            create: {
              event: 'REGISTER',
              success: true,
            },
          },
        }),
      }),
    );
  });

  it('should handle an existing email safely', async () => {
    prismaMock.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        {
          code: 'P2002',
          clientVersion: '7.10.1',
        },
      ),
    );

    prismaMock.user.findUnique.mockResolvedValue({
      id: 'existing-user-id',
    });

    const result = await service.register(dto);

    expect(result).toEqual({
      success: true,
      message: 'Registration request received.',
    });
  });

  it('should not expose passwords or password hashes', async () => {
    const result = await service.register(dto);

    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain(dto.password);
    expect(JSON.stringify(result)).not.toContain(
      'mocked-argon2id-hash',
    );
  });

  it('should propagate unexpected database errors', async () => {
    prismaMock.user.create.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(service.register(dto)).rejects.toThrow(
      'Database unavailable',
    );
  });

  it('should not create an account if hashing fails', async () => {
    passwordServiceMock.hash.mockRejectedValue(
      new Error('Hashing failed'),
    );

    await expect(service.register(dto)).rejects.toThrow(
      'Hashing failed',
    );

    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });
});