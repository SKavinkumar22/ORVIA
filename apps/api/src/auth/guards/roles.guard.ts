import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import type {
  UserRole,
} from '../../generated/prisma/client.js';

import { PrismaService } from '../../prisma/prisma.service.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

import type {
  AuthenticatedRequest,
} from '../types/authenticated-request.types.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const allowed =
      this.reflector.getAllAndOverride<UserRole[]>(
        ROLES_KEY,
        [
          context.getHandler(),
          context.getClass(),
        ],
      );

    if (!allowed?.length) {
      return false;
    }

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    if (!request.auth?.userId) {
      throw new UnauthorizedException(
        'Authentication required.',
      );
    }

    const user = await this.prisma.user.findFirst({
      where: {
        id: request.auth.userId,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
      },
      select: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Account unavailable.',
      );
    }

    if (!allowed.includes(user.role)) {
      throw new ForbiddenException(
        'Insufficient permissions.',
      );
    }

    return true;
  }
}