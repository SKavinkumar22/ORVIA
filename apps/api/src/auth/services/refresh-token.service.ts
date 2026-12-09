import {
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TokenService } from './token.service.js';

import type {
  CreatedSession,
  SessionContext,
} from '../types/session.types.js';

type RotationResult =
  | {
      kind: 'SUCCESS';
      session: CreatedSession;
    }
  | {
      kind: 'INVALID';
    }
  | {
      kind: 'REUSE_DETECTED';
    };

@Injectable()
export class RefreshTokenService {
  private readonly maxRetries = 5;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async rotate(
    rawToken: string,
    context: SessionContext = {},
  ): Promise<CreatedSession> {
    // Validate refresh token format.

    if (!/^[A-Za-z0-9_-]{86}$/.test(rawToken)) {
      throw new UnauthorizedException(
        'Invalid or expired refresh token.',
      );
    }

    const tokenHash =
      this.tokenService.hashRefreshToken(rawToken);

    for (
      let attempt = 1;
      attempt <= this.maxRetries;
      attempt++
    ) {
      try {
        const result =
          await this.prisma.$transaction(
            async (tx): Promise<RotationResult> => {
              const now = new Date();

              // Find the session using the token hash.

              const current =
                await tx.session.findUnique({
                  where: {
                    refreshTokenHash: tokenHash,
                  },

                  include: {
                    user: {
                      select: {
                        id: true,
                        status: true,
                        emailVerifiedAt: true,
                      },
                    },
                  },
                });

              if (!current) {
                return { kind: 'INVALID' };
              }

              // Detect reuse of an already rotated token.

              if (current.replacedById) {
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

                await tx.authAuditLog.create({
                  data: {
                    userId: current.userId,
                    event: 'TOKEN_REUSE_DETECTED',
                    success: false,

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
                    },
                  },
                });

                return {
                  kind: 'REUSE_DETECTED',
                };
              }

              // Reject revoked or expired sessions.

              if (
                current.revokedAt ||
                current.expiresAt <= now
              ) {
                return { kind: 'INVALID' };
              }

              // Recheck passenger eligibility.

              if (
                current.user.status !== 'ACTIVE' ||
                !current.user.emailVerifiedAt
              ) {
                return { kind: 'INVALID' };
              }

              // Generate replacement credentials.

              const newSessionId = randomUUID();

              const refresh =
                this.tokenService.generateRefreshToken();

              const accessToken =
                await this.tokenService.generateAccessToken(
                  current.userId,
                  newSessionId,
                );

              // Preserve the original expiration date.

              const expiresAt = new Date(
                Math.min(
                  current.expiresAt.getTime(),
                  refresh.expiresAt.getTime(),
                ),
              );

              // Create the replacement session.

              await tx.session.create({
                data: {
                  id: newSessionId,
                  userId: current.userId,
                  familyId: current.familyId,

                  refreshTokenHash:
                    refresh.tokenHash,

                  ipAddress:
                    context.ipAddress ?? null,

                  userAgent:
                    context.userAgent?.slice(
                      0,
                      512,
                    ) ?? null,

                  expiresAt,
                  lastUsedAt: now,
                },
              });

              // Revoke the previous refresh token.

              await tx.session.update({
                where: {
                  id: current.id,
                },

                data: {
                  revokedAt: now,
                  replacedById: newSessionId,
                  lastUsedAt: now,
                },
              });

              // Record successful rotation.

              await tx.authAuditLog.create({
                data: {
                  userId: current.userId,
                  event: 'TOKEN_REFRESH',
                  success: true,

                  ipAddress:
                    context.ipAddress ?? null,

                  userAgent:
                    context.userAgent?.slice(
                      0,
                      512,
                    ) ?? null,

                  metadata: {
                    previousSessionId: current.id,
                    sessionId: newSessionId,
                    familyId: current.familyId,
                  },
                },
              });

              return {
                kind: 'SUCCESS',

                session: {
                  sessionId: newSessionId,
                  accessToken,
                  refreshToken: refresh.token,

                  accessExpiresIn:
                    this.tokenService.getAccessTokenLifetime(),

                  refreshExpiresAt: expiresAt,
                },
              };
            },
            {
              isolationLevel:
                Prisma.TransactionIsolationLevel
                  .Serializable,

              maxWait: 5000,
              timeout: 10000,
            },
          );

        // Handle rejected tokens after transaction commit.

        if (result.kind !== 'SUCCESS') {
          throw new UnauthorizedException(
            'Invalid or expired refresh token.',
          );
        }

        return result.session;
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

    throw new ServiceUnavailableException(
      'Authentication service temporarily unavailable.',
    );
  }
}