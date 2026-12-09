import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';
import { TokenService } from '../services/token.service.js';

import type {
  AuthenticatedRequest,
} from '../types/authenticated-request.types.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const authorization =
      request.headers.authorization;

    if (typeof authorization !== 'string') {
      throw new UnauthorizedException(
        'Authentication required.',
      );
    }

    const match =
      /^Bearer ([^\s]+)$/i.exec(authorization);

    const token = match?.[1];

    if (!token || token.length > 4096) {
      throw new UnauthorizedException(
        'Authentication required.',
      );
    }

    let payload;

    try {
      payload =
        await this.tokenService.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired access token.',
      );
    }

    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !uuid.test(payload.sub) ||
      !uuid.test(payload.sid)
    ) {
      throw new UnauthorizedException(
        'Invalid access token.',
      );
    }

    const session =
      await this.prisma.session.findFirst({
        where: {
          id: payload.sid,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: {
            gt: new Date(),
          },
          user: {
            status: 'ACTIVE',
            emailVerifiedAt: {
              not: null,
            },
          },
        },

        select: {
          id: true,
          userId: true,
        },
      });

    if (!session) {
      throw new UnauthorizedException(
        'Session is no longer active.',
      );
    }

    request.auth = {
      userId: session.userId,
      sessionId: session.id,
    };

    return true;
  }
}