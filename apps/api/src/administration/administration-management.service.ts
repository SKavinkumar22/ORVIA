import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export function validatePassengerTransition(
  current: string,
  requested: 'ACTIVE' | 'SUSPENDED',
  verified: boolean,
): void {
  if (current === requested) return;

  if (
    current === 'PENDING_VERIFICATION' ||
    current === 'DEACTIVATED'
  ) {
    throw new ConflictException(
      'This account requires a separate recovery workflow.',
    );
  }

  if (
    !['ACTIVE', 'SUSPENDED'].includes(current)
  ) {
    throw new ConflictException(
      'Unsupported account state.',
    );
  }

  if (requested === 'ACTIVE' && !verified) {
    throw new ConflictException(
      'Email verification is required before activation.',
    );
  }
}

export function validateManagementReason(
  reason: string,
): string {
  const normalized = reason.trim();

  if (
    normalized.length < 5 ||
    normalized.length > 240 ||
    Array.from(normalized).some((character) => { const code = character.charCodeAt(0); return code < 32 || code === 127; })
  ) {
    throw new BadRequestException(
      'A valid administrative reason is required.',
    );
  }

  return normalized;
}

@Injectable()
export class AdministrationManagementService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async passenger(id: string) {
    const passenger =
      await this.prisma.user.findFirst({
        where: {
          id,
          role: 'CUSTOMER',
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
          lastLoginAt: true,
          passengerProfile: {
            select: {
              nationality: true,
              country: true,
              city: true,
              timezone: true,
              language: true,
            },
          },
          _count: {
            select: {
              reservations: true,
              orders: true,
            },
          },
          reservations: {
            take: 20,
            orderBy: [
              { createdAt: 'desc' },
              { id: 'desc' },
            ],
            select: {
              id: true,
              reference: true,
              status: true,
              departureId: true,
              createdAt: true,
              confirmedAt: true,
              cancelledAt: true,
            },
          },
          orders: {
            take: 20,
            orderBy: [
              { createdAt: 'desc' },
              { reference: 'desc' },
            ],
            select: {
              reference: true,
              state: true,
              createdAt: true,
            },
          },
        },
      });

    if (!passenger) {
      throw new NotFoundException(
        'Passenger account not found.',
      );
    }

    return passenger;
  }

  async changeStatus(
    actorId: string,
    id: string,
    status: 'ACTIVE' | 'SUSPENDED',
    reason: string,
  ) {
    const normalizedReason =
      validateManagementReason(reason);

    if (actorId === id) {
      throw new ForbiddenException(
        'Self-administration is prohibited.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.user.findFirst({
        where: {
          id: actorId,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
        select: { id: true },
      });

      if (!actor) {
        throw new ForbiddenException(
          'Active administrator required.',
        );
      }

      const target = await tx.user.findFirst({
        where: {
          id,
          role: 'CUSTOMER',
        },
        select: {
          id: true,
          status: true,
          emailVerifiedAt: true,
        },
      });

      if (!target) {
        throw new NotFoundException(
          'Passenger account not found.',
        );
      }

      validatePassengerTransition(
        target.status,
        status,
        Boolean(target.emailVerifiedAt),
      );

      if (target.status === status) {
        return {
          id,
          status,
          changed: false,
          sessionsRevoked: 0,
        };
      }

      const changed = await tx.user.updateMany({
        where: {
          id,
          role: 'CUSTOMER',
          status: target.status,
        },
        data: { status },
      });

      if (changed.count !== 1) {
        throw new ConflictException(
          'Account changed. Refresh and retry.',
        );
      }

      const revoked = await tx.session.updateMany({
        where: {
          userId: id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      await tx.authAuditLog.create({
        data: {
          userId: id,
          event: status === 'SUSPENDED'
            ? 'ACCOUNT_SUSPENDED'
            : 'ACCOUNT_REACTIVATED',
          success: true,
          metadata: {
            actorId,
            previousStatus: target.status,
            newStatus: status,
            reason: normalizedReason,
            sessionsRevoked: revoked.count,
            source: 'ADMINISTRATION',
          },
        },
      });

      return {
        id,
        status,
        changed: true,
        sessionsRevoked: revoked.count,
      };
    });
  }

  async revokeSessions(
    actorId: string,
    id: string,
    reason: string,
  ) {
    const normalizedReason =
      validateManagementReason(reason);

    if (actorId === id) {
      throw new ForbiddenException(
        'Self-administration is prohibited.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.user.findFirst({
        where: {
          id: actorId,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
        select: { id: true },
      });

      if (!actor) {
        throw new ForbiddenException(
          'Active administrator required.',
        );
      }

      const target = await tx.user.findFirst({
        where: {
          id,
          role: 'CUSTOMER',
        },
        select: { id: true },
      });

      if (!target) {
        throw new NotFoundException(
          'Passenger account not found.',
        );
      }

      const revoked = await tx.session.updateMany({
        where: {
          userId: id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      await tx.authAuditLog.create({
        data: {
          userId: id,
          event: 'SESSION_REVOKED',
          success: true,
          metadata: {
            actorId,
            reason: normalizedReason,
            sessionsRevoked: revoked.count,
            source: 'ADMINISTRATION',
          },
        },
      });

      return {
        id,
        sessionsRevoked: revoked.count,
      };
    });
  }
}
