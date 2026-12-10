import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { plainToInstance } from 'class-transformer';

import {
  BadRequestException,
} from '@nestjs/common';

import type {
  PrismaService,
} from '../prisma/prisma.service.js';

import {
  PassengerService,
} from './passenger.service.js';

import {
  UpdatePassengerDto,
} from './dto/update-passenger.dto.js';

function setup() {
  const update = vi.fn();

  const prisma = {
    user: { update },
  } as unknown as PrismaService;

  return {
    update,
    service: new PassengerService(prisma),
  };
}

describe('Passenger profile service regression', () => {
  it('rejects an empty transformed DTO', async () => {
    const { service, update } = setup();

    const dto = plainToInstance(
      UpdatePassengerDto,
      {},
    );

    await expect(
      service.updateProfile('test-user', dto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(update).not.toHaveBeenCalled();
  });

  it('rejects undefined-only DTO values', async () => {
    const { service, update } = setup();

    const dto = plainToInstance(
      UpdatePassengerDto,
      { firstName: undefined },
    );

    await expect(
      service.updateProfile('test-user', dto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(update).not.toHaveBeenCalled();
  });

  it('allows optional field clearing and audit logging', async () => {
    const { service, update } = setup();

    update.mockResolvedValue({
      id: 'test-user',
      firstName: 'ORVIA',
      lastName: 'Passenger',
      email: 'test@example.com',
      phone: null,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      passengerProfile: {
        nationality: null,
        country: null,
        city: null,
        timezone: null,
        language: 'en',
      },
    });

    const result = await service.updateProfile(
      'test-user',
      { phone: '' },
    );

    expect(result.profile.phone).toBeNull();

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'test-user',
          role: 'CUSTOMER',
          status: 'ACTIVE',
        }),
        data: expect.objectContaining({
          phone: null,
          authAuditLogs: {
            create: {
              event: 'PROFILE_UPDATED',
              success: true,
            },
          },
        }),
      }),
    );
  });
});