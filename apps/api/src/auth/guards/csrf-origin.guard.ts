import {
  Injectable,
  ForbiddenException,
} from '@nestjs/common';

import type {
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import type { Request } from 'express';

@Injectable()
export class CsrfOriginGuard
  implements CanActivate
{
  private getAllowedOrigins(): Set<string> {
    const configuredOrigins =
      process.env.CORS_ORIGINS?.trim();

    if (configuredOrigins) {
      return new Set(
        configuredOrigins
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      );
    }

    if (process.env.NODE_ENV === 'development') {
      return new Set([
        'http://localhost:5173',
        'http://localhost:4173',
      ]);
    }

    return new Set();
  }

  canActivate(
    context: ExecutionContext,
  ): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request>();

    const origin = request.headers.origin;

    const allowedOrigins =
      this.getAllowedOrigins();

    if (
      typeof origin !== 'string' ||
      origin === 'null' ||
      !allowedOrigins.has(origin)
    ) {
      throw new ForbiddenException(
        'Request origin is not permitted.',
      );
    }

    return true;
  }
}