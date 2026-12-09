import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TokenService } from './token.service.js';

import type {
  SessionContext,
} from '../types/session.types.js';

@Injectable()
export class SessionRevocationService {
  private readonly maxRetries = 5;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  // LOGOUT CURRENT SESSION FAMILY

  async logout(
    rawToken: string,
    context: SessionContext = {},
  ): Promise<void> {
    // Ignore missing or malformed tokens.

    if (!/^[A-Za-z0-9_-]{86}$/.test(rawToken)) {
      return;
    }

    const tokenHash =
      this.tokenService.hashRefreshToken(rawToken);

    for (
      let attempt = 1;
      attempt <= this.maxRetries;
      attempt++
    ) {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const current =
              await tx.session.findUnique({
                where: {
                  refreshTokenHash: tokenHash,
                },

                select: {
                  id: true,
                  userId: true,
                  familyId: true,
                  revokedAt: true,
                  replacedById: true,
                  expiresAt: true,
                },
              });

            // Unknown session: safe logout.

            if (!current) {
              return;
            }

            // Reject expired credentials.

            if (current.expiresAt <= new Date()) {
              return;
            }

            // Already revoked without replacement.

            if (
              current.revokedAt &&
              !current.replacedById
            ) {
              return;
            }

            const now = new Date();

            // Revoke the current session family.

            const revoked =
              await tx.session.updateMany({
                where: {
                  userId: current.userId,
                  familyId: current.familyId,
                  revokedAt: null,
                },

                data: {
                  revokedAt: now,
                },
              });

            // Avoid duplicate logout audit records.

            if (revoked.count === 0) {
              return;
            }

            // Record successful session revocation.

            await tx.authAuditLog.create({
              data: {
                userId: current.userId,
                event: 'LOGOUT',
                success: true,

                ipAddress:
                  context.ipAddress ?? null,

                userAgent:
                  context.userAgent?.slice(
                    0,
                    512,
                  ) ?? null,

                metadata: {
                  sessionId: current.id,
                  familyId: current.familyId,
                  revokedSessions: revoked.count,
                },
              },
            });
          },
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel
                .Serializable,

            maxWait: 5000,
            timeout: 10000,
          },
        );

        return;

      } catch (error) {
        if (
          error instanceof
            Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          if (attempt < this.maxRetries) {
            continue;
          }

          throw new ServiceUnavailableException(
            'Authentication service temporarily unavailable.',
          );
        }

        throw error;
      }
    }
  }
}