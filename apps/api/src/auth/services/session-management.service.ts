import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

import type {
  SessionContext,
} from '../types/session.types.js';

@Injectable()
export class SessionManagementService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        status: 'ACTIVE',
        emailVerifiedAt: {
          not: null,
        },
      },

      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Account is unavailable.',
      );
    }

    return {
      success: true,
      user,
    };
  }

  async listSessions(
    userId: string,
    currentSessionId: string,
  ) {
    const sessions =
      await this.prisma.session.findMany({
        where: {
          userId,
          revokedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },

        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          lastUsedAt: true,
          expiresAt: true,
        },

        orderBy: {
          createdAt: 'desc',
        },
      });

    return {
      success: true,
      sessions: sessions.map((session) => ({
        ...session,
        current: session.id === currentSessionId,
      })),
    };
  }

  async logoutAll(
    userId: string,
    context: SessionContext = {},
  ) {
    return this.transaction(async (tx) => {
      const revoked =
        await tx.session.updateMany({
          where: {
            userId,
            revokedAt: null,
          },

          data: {
            revokedAt: new Date(),
          },
        });

      if (revoked.count > 0) {
        await tx.authAuditLog.create({
          data: {
            userId,
            event: 'LOGOUT_ALL',
            success: true,
            ipAddress: context.ipAddress ?? null,
            userAgent:
              context.userAgent?.slice(0, 512) ?? null,

            metadata: {
              revokedSessions: revoked.count,
            },
          },
        });
      }

      return {
        success: true,
        message: 'Logged out from all devices.',
        revokedSessions: revoked.count,
      };
    });
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    context: SessionContext = {},
  ) {
    return this.transaction(async (tx) => {
      const target = await tx.session.findFirst({
        where: {
          id: sessionId,
          userId,
        },

        select: {
          id: true,
          familyId: true,
        },
      });

      if (!target) {
        throw new NotFoundException(
          'Session not found.',
        );
      }

      const revoked =
        await tx.session.updateMany({
          where: {
            userId,
            familyId: target.familyId,
            revokedAt: null,
          },

          data: {
            revokedAt: new Date(),
          },
        });

      if (revoked.count > 0) {
        await tx.authAuditLog.create({
          data: {
            userId,
            event: 'SESSION_REVOKED',
            success: true,
            ipAddress: context.ipAddress ?? null,
            userAgent:
              context.userAgent?.slice(0, 512) ?? null,

            metadata: {
              sessionId,
              familyId: target.familyId,
              revokedSessions: revoked.count,
            },
          },
        });
      }

      return {
        success: true,
        message: 'Session revoked.',
        revokedSessions: revoked.count,
      };
    });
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
            'Authentication service temporarily unavailable.',
          );
        }

        throw error;
      }
    }

    throw new ServiceUnavailableException(
      'Authentication service temporarily unavailable.',
    );
  }
}