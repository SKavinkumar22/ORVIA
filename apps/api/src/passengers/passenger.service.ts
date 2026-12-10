import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client.js';

import { PrismaService } from '../prisma/prisma.service.js';

import type {
  UpdatePassengerDto,
} from './dto/update-passenger.dto.js';

import {
  calculateCompletion,
} from './profile-completion.js';

const profileSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  passengerProfile: {
    select: {
      nationality: true,
      country: true,
      city: true,
      timezone: true,
      language: true,
    },
  },
} satisfies Prisma.UserSelect;

type SelectedPassenger =
  Prisma.UserGetPayload<{
    select: typeof profileSelect;
  }>;

@Injectable()
export class PassengerService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private format(user: SelectedPassenger) {
    const profile = user.passengerProfile;

    const details = {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      nationality: profile?.nationality ?? null,
      country: profile?.country ?? null,
      city: profile?.city ?? null,
      timezone: profile?.timezone ?? null,
      language: profile?.language ?? 'en',
    };

    return {
      success: true,
      profile: details,
      completion: calculateCompletion(details),
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
      },
      select: profileSelect,
    });

    if (!user) {
      throw new NotFoundException(
        'Passenger profile not found.',
      );
    }

    return this.format(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdatePassengerDto,
  ) {
    if (!Object.values(dto).some(value => value !== undefined)) {
      throw new BadRequestException(
        'Provide at least one profile field.',
      );
    }

    let timezone = dto.timezone;
    let language = dto.language;

    if (timezone) {
      try {
        timezone = new Intl.DateTimeFormat(
          'en',
          { timeZone: timezone },
        ).resolvedOptions().timeZone;
      } catch {
        throw new BadRequestException(
          'Invalid timezone.',
        );
      }
    }

    if (language !== undefined) {
      try {
        language = Intl.getCanonicalLocales(
          language,
        )[0];

        if (!language || language.length > 20) {
          throw new Error('Invalid language');
        }
      } catch {
        throw new BadRequestException(
          'Invalid language code.',
        );
      }
    }

    const profileData = {
      ...(dto.nationality !== undefined
        ? { nationality: dto.nationality || null }
        : {}),

      ...(dto.country !== undefined
        ? { country: dto.country || null }
        : {}),

      ...(dto.city !== undefined
        ? { city: dto.city || null }
        : {}),

      ...(timezone !== undefined
        ? { timezone: timezone || null }
        : {}),

      ...(language !== undefined
        ? { language }
        : {}),
    };

    const data: Prisma.UserUpdateInput = {
      authAuditLogs: {
        create: {
          event: 'PROFILE_UPDATED',
          success: true,
        },
      },
      ...(dto.firstName !== undefined
        ? { firstName: dto.firstName }
        : {}),

      ...(dto.lastName !== undefined
        ? { lastName: dto.lastName }
        : {}),

      ...(dto.phone !== undefined
        ? { phone: dto.phone || null }
        : {}),

      ...(Object.keys(profileData).length > 0
        ? {
            passengerProfile: {
              upsert: {
                create: profileData,
                update: profileData,
              },
            },
          }
        : {}),
    };

    try {
      const user = await this.prisma.user.update({
        where: {
          id: userId,
          role: 'CUSTOMER',
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
        },
        data,
        select: profileSelect,
      });

      return this.format(user);

    } catch (error) {
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException(
          'Passenger profile not found.',
        );
      }

      throw error;
    }
  }

  async getCompletion(userId: string) {
    const result = await this.getProfile(userId);

    return {
      success: true,
      completion: result.completion,
    };
  }
}