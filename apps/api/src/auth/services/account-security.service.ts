import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { createHash, randomBytes } from 'node:crypto';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PasswordService } from './password.service.js';
import { AuthMailService } from './auth-mail.service.js';

type Purpose = 'verify' | 'reset';

@Injectable()
export class AccountSecurityService {
  private readonly logger =
    new Logger(AccountSecurityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly mail: AuthMailService,
  ) {}

  private hash(token: string): string {
    return createHash('sha256')
      .update(token)
      .digest('hex');
  }

  private invalidToken(): BadRequestException {
    return new BadRequestException(
      'Invalid or expired security token.',
    );
  }

  async requestVerification(email: string) {
    await this.issue(email, 'verify');

    return {
      success: true,
      message:
        'If eligible, a verification email will be sent.',
    };
  }

  async requestPasswordReset(email: string) {
    await this.issue(email, 'reset');

    return {
      success: true,
      message:
        'If eligible, a password reset email will be sent.',
    };
  }

  private async issue(
    email: string,
    purpose: Purpose,
  ): Promise<void> {
    const token = randomBytes(32).toString('base64url');

    const result = await this.transaction(async (tx) => {
      const now = new Date();

      const user = await tx.user.findUnique({
        where: {
          email: email.trim().toLowerCase(),
        },
        select: {
          id: true,
          email: true,
          status: true,
          emailVerifiedAt: true,
        },
      });

      if (!user) {
        return null;
      }

      if (
        purpose === 'verify' &&
        (
          user.status !== 'PENDING_VERIFICATION' ||
          user.emailVerifiedAt
        )
      ) {
        return null;
      }

      if (
        purpose === 'reset' &&
        (
          user.status !== 'ACTIVE' ||
          !user.emailVerifiedAt
        )
      ) {
        return null;
      }

      const cooldown = new Date(
        now.getTime() - 60000,
      );

      const recentWhere = {
        userId: user.id,
        createdAt: { gt: cooldown },
      };

      const recent = purpose === 'verify'
        ? await tx.emailVerificationToken.findFirst({
            where: recentWhere,
            select: { id: true },
          })
        : await tx.passwordResetToken.findFirst({
            where: recentWhere,
            select: { id: true },
          });

      if (recent) {
        return null;
      }

      const outstanding = {
        userId: user.id,
        consumedAt: null,
      };

      const tokenData = {
        userId: user.id,
        tokenHash: this.hash(token),
        expiresAt: new Date(
          now.getTime() +
          (purpose === 'verify'
            ? 86400000
            : 900000),
        ),
      };

      if (purpose === 'verify') {
        await tx.emailVerificationToken.updateMany({
          where: outstanding,
          data: { consumedAt: now },
        });

        await tx.emailVerificationToken.create({
          data: tokenData,
        });
      } else {
        await tx.passwordResetToken.updateMany({
          where: outstanding,
          data: { consumedAt: now },
        });

        await tx.passwordResetToken.create({
          data: tokenData,
        });
      }

      await tx.authAuditLog.create({
        data: {
          userId: user.id,
          event: purpose === 'verify'
            ? 'VERIFICATION_REQUESTED'
            : 'PASSWORD_RESET_REQUESTED',
          success: true,
        },
      });

      return user.email;
    });

    if (!result) {
      return;
    }

    try {
      await this.mail.send(
        result,
        purpose,
        token,
      );
    } catch {
      // Never log the token or SMTP credentials.
      // Preserve the same public response for every account.
      this.logger.warn(
        'Authentication email delivery failed.',
      );
    }
  }

  async verifyEmail(token: string) {
    await this.transaction(async (tx) => {
      const now = new Date();

      const record =
        await tx.emailVerificationToken.findUnique({
          where: {
            tokenHash: this.hash(token),
          },
        });

      if (
        !record ||
        record.consumedAt ||
        record.expiresAt <= now
      ) {
        throw this.invalidToken();
      }

      const activated = await tx.user.updateMany({
        where: {
          id: record.userId,
          status: 'PENDING_VERIFICATION',
          emailVerifiedAt: null,
        },
        data: {
          status: 'ACTIVE',
          emailVerifiedAt: now,
        },
      });

      if (activated.count !== 1) {
        throw this.invalidToken();
      }

      const consumed =
        await tx.emailVerificationToken.updateMany({
          where: {
            id: record.id,
            consumedAt: null,
            expiresAt: { gt: now },
          },
          data: {
            consumedAt: now,
          },
        });

      if (consumed.count !== 1) {
        throw this.invalidToken();
      }

      await tx.emailVerificationToken.updateMany({
        where: {
          userId: record.userId,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      await tx.authAuditLog.create({
        data: {
          userId: record.userId,
          event: 'EMAIL_VERIFIED',
          success: true,
        },
      });
    });

    return {
      success: true,
      message: 'Email verified successfully.',
    };
  }

  async resetPassword(
    token: string,
    password: string,
  ) {
    const tokenHash = this.hash(token);

    const candidate =
      await this.prisma.passwordResetToken.findUnique({
        where: { tokenHash },
      });

    if (
      !candidate ||
      candidate.consumedAt ||
      candidate.expiresAt <= new Date()
    ) {
      throw this.invalidToken();
    }

    const passwordHash =
      await this.passwords.hash(password);

    await this.transaction(async (tx) => {
      const now = new Date();

      const record =
        await tx.passwordResetToken.findUnique({
          where: { tokenHash },
        });

      if (
        !record ||
        record.consumedAt ||
        record.expiresAt <= now
      ) {
        throw this.invalidToken();
      }

      const updated = await tx.user.updateMany({
        where: {
          id: record.userId,
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
        },
        data: { passwordHash },
      });

      if (updated.count !== 1) {
        throw this.invalidToken();
      }

      const consumed =
        await tx.passwordResetToken.updateMany({
          where: {
            id: record.id,
            consumedAt: null,
            expiresAt: { gt: now },
          },
          data: {
            consumedAt: now,
          },
        });

      if (consumed.count !== 1) {
        throw this.invalidToken();
      }

      await tx.passwordResetToken.updateMany({
        where: {
          userId: record.userId,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      const revoked = await tx.session.updateMany({
        where: {
          userId: record.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      await tx.authAuditLog.create({
        data: {
          userId: record.userId,
          event: 'PASSWORD_RESET_COMPLETED',
          success: true,
          metadata: {
            revokedSessions: revoked.count,
          },
        },
      });
    });

    return {
      success: true,
      message: 'Password reset successfully. Please sign in.',
    };
  }

  private async transaction<T>(
    operation: (
      tx: Prisma.TransactionClient,
    ) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        return await this.prisma.$transaction(
          operation,
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
            maxWait: 5000,
            timeout: 10000,
          },
        );
      } catch (error) {
        if (
          error instanceof
            Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          if (attempt < 5) {
            continue;
          }

          throw new ServiceUnavailableException(
            'Authentication temporarily unavailable.',
          );
        }

        throw error;
      }
    }

    throw new ServiceUnavailableException(
      'Authentication temporarily unavailable.',
    );
  }
}