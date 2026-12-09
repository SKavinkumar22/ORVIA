import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import { PrismaService } from '../../prisma/prisma.service.js';
import { TokenService } from './token.service.js';

import type {
  CreateSessionInput,
  CreatedSession,
} from '../types/session.types.js';

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async createSession(
    input: CreateSessionInput,
  ): Promise<CreatedSession> {
    const sessionId = randomUUID();
    const familyId = randomUUID();

    const refresh =
      this.tokenService.generateRefreshToken();

    const accessToken =
      await this.tokenService.generateAccessToken(
        input.userId,
        sessionId,
      );

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Recheck account eligibility and password state.

      const updated = await tx.user.updateMany({
        where: {
          id: input.userId,
          status: 'ACTIVE',
          emailVerifiedAt: {
            not: null,
          },
          passwordHash: input.expectedPasswordHash,
        },

        data: {
          lastLoginAt: now,
        },
      });

      if (updated.count !== 1) {
        throw new UnauthorizedException(
          'Account is not eligible for authentication.',
        );
      }

      // Persist only the hashed refresh token.

      await tx.session.create({
        data: {
          id: sessionId,
          userId: input.userId,
          familyId,
          refreshTokenHash: refresh.tokenHash,

          ipAddress:
            input.context?.ipAddress ?? null,

          userAgent:
            input.context?.userAgent?.slice(0, 512) ?? null,

          expiresAt: refresh.expiresAt,
          lastUsedAt: now,
        },
      });

      // Record successful session creation.

      await tx.authAuditLog.create({
        data: {
          userId: input.userId,
          event: 'LOGIN_SUCCESS',
          success: true,

          ipAddress:
            input.context?.ipAddress ?? null,

          userAgent:
            input.context?.userAgent?.slice(0, 512) ?? null,

          metadata: {
            sessionId,
          },
        },
      });
    });

    // Return tokens only after transaction success.

    return {
      sessionId,
      accessToken,
      refreshToken: refresh.token,
      accessExpiresIn:
        this.tokenService.getAccessTokenLifetime(),

      refreshExpiresAt: refresh.expiresAt,
    };
  }
}