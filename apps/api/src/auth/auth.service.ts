import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { PasswordService } from './services/password.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
  ) {}

  // PASSENGER REGISTRATION

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const passwordHash = await this.passwordService.hash(
      dto.password,
    );

    try {
      await this.prisma.user.create({
        data: {
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email,
          passwordHash,
          phone: dto.phone ?? null,
          role: 'CUSTOMER',
          status: 'PENDING_VERIFICATION',

          passengerProfile: {
            create: {
              language: 'en',
            },
          },

          authAuditLogs: {
            create: {
              event: 'REGISTER',
              success: true,
            },
          },
        },

        select: {
          id: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existingUser = await this.prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });

        if (!existingUser) {
          throw error;
        }
      } else {
        throw error;
      }
    }

    return {
      success: true,
      message: 'Registration request received.',
    };
  }

  // SECURE CREDENTIAL VERIFICATION

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },

      select: {
        id: true,
        passwordHash: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    // Unknown account

    if (!user) {
      await this.passwordService.verifyDummy(dto.password);

      await this.recordLoginFailure(
        null,
        'INVALID_CREDENTIALS',
      );

      throw new UnauthorizedException(
        'Invalid email or password.',
      );
    }

    // Password verification

    const validPassword =
      await this.passwordService.verify(
        user.passwordHash,
        dto.password,
      );

    if (!validPassword) {
      await this.recordLoginFailure(
        user.id,
        'INVALID_CREDENTIALS',
      );

      throw new UnauthorizedException(
        'Invalid email or password.',
      );
    }

    // Account eligibility verification

    if (
      user.status === 'PENDING_VERIFICATION' ||
      (user.status === 'ACTIVE' && !user.emailVerifiedAt)
    ) {
      await this.recordLoginFailure(
        user.id,
        'EMAIL_NOT_VERIFIED',
      );

      throw new ForbiddenException(
        'Please verify your email address.',
      );
    }

    if (user.status !== 'ACTIVE') {
      await this.recordLoginFailure(
        user.id,
        'ACCOUNT_UNAVAILABLE',
      );

      throw new ForbiddenException(
        'This account is currently unavailable.',
      );
    }

    // Credential verification only.
    // Session creation will be implemented in Phase 2.6.

    return {
  userId: user.id,
  expectedPasswordHash: user.passwordHash,
};
  }

  // FAILED LOGIN AUDIT

  private async recordLoginFailure(
    userId: string | null,
    reason: string,
  ): Promise<void> {
    await this.prisma.authAuditLog.create({
      data: {
        userId,
        event: 'LOGIN_FAILED',
        success: false,
        metadata: {
          reason,
        },
      },
    });
  }
}