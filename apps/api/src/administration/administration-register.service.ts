import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  adminPagination,
  adminDateRange,
  adminSearch,
} from './administration-query.js';
import { createCsv } from './administration-csv.js';

function result<T>(
  pagination: ReturnType<typeof adminPagination>,
  total: number,
  items: T[],
) {
  return {
    page: pagination.page,
    limit: pagination.limit,
    total,
    items,
  };
}

@Injectable()
export class AdministrationRegisterService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async reservations(
    page: unknown,
    limit: unknown,
    search: unknown,
  ) {
    const p = adminPagination(page, limit);
    const q = adminSearch(search);

    const where: Prisma.ReservationWhereInput = {};

    if (q) {
      where.OR = [
        {
          reference: {
            contains: q,
            mode: 'insensitive',
          },
        },
        {
          travelerName: {
            contains: q,
            mode: 'insensitive',
          },
        },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.reservation.count({ where }),
      this.prisma.reservation.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          reference: true,
          travelerName: true,
          status: true,
          departureId: true,
          partyLeaderId: true,
          position: true,
          amountMinor: true,
          currency: true,
          createdAt: true,
          confirmedAt: true,
          cancelledAt: true,
          _count: {
            select: {
              partyMembers: true,
            },
          },
        },
      }),
    ]);

    return result(
      p,
      total,
      rows.map((row) => ({
        ...row,
        amountMinor:
          row.amountMinor?.toString() ?? null,
      })),
    );
  }

  async missions(
    page: unknown,
    limit: unknown,
    search: unknown,
  ) {
    const p = adminPagination(page, limit);
    const q = adminSearch(search);

    const where: Prisma.MissionWhereInput = q
      ? {
          OR: [
            {
              name: {
                contains: q,
                mode: 'insensitive',
              },
            },
            {
              slug: {
                contains: q,
                mode: 'insensitive',
              },
            },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      this.prisma.mission.count({ where }),
      this.prisma.mission.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { name: 'asc' },
          { id: 'asc' },
        ],
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          destination: {
            select: {
              name: true,
              slug: true,
            },
          },
          spacecraft: {
            select: {
              name: true,
              slug: true,
              passengerCapacity: true,
            },
          },
          _count: {
            select: {
              departures: true,
              classes: true,
            },
          },
        },
      }),
    ]);

    return result(p, total, rows);
  }

  async payments(
    page: unknown,
    limit: unknown,
    from: unknown,
    to: unknown,
    outcome: unknown,
    currency?: unknown,
    kind?: unknown,
  ) {
    const p = adminPagination(page, limit);
    const { start, end } = adminDateRange(from, to);

    const where: Prisma.PaymentAttemptWhereInput = {
      createdAt: {
        gte: start,
        lt: end,
      },
    };

    if (outcome !== undefined) {
      if (
        outcome !== 'SUCCEEDED' &&
        outcome !== 'DECLINED'
      ) {
        throw new BadRequestException(
          'Invalid payment outcome.',
        );
      }

      where.outcome = outcome;
    }

    if (currency !== undefined) {
      if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
        throw new BadRequestException('Invalid currency filter.');
      }
      where.currency = currency;
    }

    if (kind !== undefined) {
      if (kind !== 'RESERVATION' && kind !== 'COMMERCE') {
        throw new BadRequestException('Invalid payment source.');
      }

      if (kind === 'RESERVATION') {
        where.reservationId = { not: null };
      } else {
        where.reservationId = null;
        where.orderId = { not: null };
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.paymentAttempt.count({ where }),
      this.prisma.paymentAttempt.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          reservationId: true,
          orderId: true,
          amount: true,
          currency: true,
          parts: true,
          sequence: true,
          outcome: true,
          createdAt: true,
        },
      }),
    ]);

    return result(
      p,
      total,
      rows.map((row) => ({
        ...row,
        amount: row.amount.toString(),
      })),
    );
  }

  async refunds(
    page: unknown,
    limit: unknown,
    from: unknown,
    to: unknown,
    currency?: unknown,
  ) {
    const p = adminPagination(page, limit);
    const { start, end } = adminDateRange(from, to);

    if (currency !== undefined &&
      (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency))
    ) {
      throw new BadRequestException('Invalid currency filter.');
    }

    const where: Prisma.RefundRecordWhereInput = {
      status: 'SUCCEEDED',
      createdAt: {
        gte: start,
        lt: end,
      },
      currency: currency as string | undefined,
    };

    const [total, rows] = await Promise.all([
      this.prisma.refundRecord.count({ where }),
      this.prisma.refundRecord.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          reservationId: true,
          orderId: true,
          paymentAttemptId: true,
          amountMinor: true,
          currency: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    return result(
      p,
      total,
      rows.map((row) => ({
        ...row,
        amountMinor: row.amountMinor.toString(),
      })),
    );
  }

  async products(
    page: unknown,
    limit: unknown,
    search: unknown,
  ) {
    const p = adminPagination(page, limit);
    const q = adminSearch(search);

    const where: Prisma.ProductWhereInput = q
      ? {
          name: {
            contains: q,
            mode: 'insensitive',
          },
        }
      : {};

    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { name: 'asc' },
          { slug: 'asc' },
        ],
        select: {
          slug: true,
          name: true,
          category: true,
          priceMinor: true,
          active: true,
          essential: true,
          featured: true,
          variants: {
            select: { sku: true, label: true, onHand: true, reserved: true },
            orderBy: { sku: 'asc' },
          },
          _count: {
            select: { variants: true },
          },
        },
      }),
    ]);

    return result(p, total, rows);
  }

  async inventory(
    page: unknown,
    limit: unknown,
    search: unknown,
  ) {
    const p = adminPagination(page, limit);
    const q = adminSearch(search);

    const where: Prisma.VariantWhereInput = q
      ? {
          OR: [
            {
              sku: {
                contains: q,
                mode: 'insensitive',
              },
            },
            {
              product: {
                name: {
                  contains: q,
                  mode: 'insensitive',
                },
              },
            },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      this.prisma.variant.count({ where }),
      this.prisma.variant.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: { sku: 'asc' },
        select: {
          sku: true,
          slug: true,
          label: true,
          onHand: true,
          reserved: true,
          product: {
            select: {
              name: true,
              active: true,
            },
          },
        },
      }),
    ]);

    return result(
      p,
      total,
      rows.map((row) => ({
        ...row,
        available: row.onHand - row.reserved,
        lowStock:
          row.product.active &&
          row.onHand - row.reserved <= 5,
      })),
    );
  }

  async stockMovements(page: unknown, limit: unknown, sku: unknown) {
    const p = adminPagination(page, limit);
    const q = adminSearch(sku);
    const where: Prisma.StockMovementWhereInput = q
      ? { sku: { contains: q, mode: 'insensitive' } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          sku: true,
          action: true,
          delta: true,
          at: true,
          reference: true,
          actor: { select: { firstName: true, lastName: true, role: true } },
        },
      }),
    ]);
    return result(p, total, rows.map((row) => ({
      id: row.id,
      sku: row.sku,
      action: row.action,
      delta: row.delta,
      occurredAt: row.at,
      actor: row.actor ? `${row.actor.firstName} ${row.actor.lastName} (${row.actor.role})` : 'System',
      hasOrderReference: row.reference !== null,
    })));
  }

  async orders(
    page: unknown,
    limit: unknown,
  ) {
    const p = adminPagination(page, limit);

    const [total, rows] = await Promise.all([
      this.prisma.storeOrder.count(),
      this.prisma.storeOrder.findMany({
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { createdAt: 'desc' },
          { reference: 'desc' },
        ],
        select: {
          reference: true,
          state: true,
          currency: true,
          totalMinor: true,
          preference: true,
          createdAt: true,
          fulfilledAt: true,
          _count: {
            select: { lines: true },
          },
        },
      }),
    ]);

    return result(p, total, rows);
  }

  async readiness(
    page: unknown,
    limit: unknown,
  ) {
    const p = adminPagination(page, limit);
    const now = new Date();
    const where: Prisma.ReservationWhereInput = {
      status: 'CONFIRMED',
      cancelledAt: null,
      inventory: {
        departure: {
          status: 'SCHEDULED',
          departureAt: { gt: now },
          mission: {
            status: 'SIMULATION',
            slug: { not: 'europa-ice-shell-flyby' },
            destination: { passengerVisible: true },
            training: { some: { mandatory: true } },
          },
        },
      },
    };

    const [total, rows] = await Promise.all([
      this.prisma.reservation.count({ where }),
      this.prisma.reservation.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          reference: true,
          travelerName: true,
          assessment: { select: { state: true } },
          inventory: {
            select: {
              departure: {
                select: {
                  id: true,
                  departureAt: true,
                  mission: { select: { name: true, slug: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      simulation: true,
      ...result(p, total, rows.map((row) => ({
        reservationId: row.id,
        reference: row.reference,
        travelerName: row.travelerName,
        state: row.assessment?.state ?? 'NOT_STARTED',
        departureId: row.inventory.departure.id,
        departureAt: row.inventory.departure.departureAt,
        mission: row.inventory.departure.mission,
      }))),
    };
  }

  async enrolments(page: unknown, limit: unknown, state: unknown) {
    const p = adminPagination(page, limit);
    const where: Prisma.EnrolmentWhereInput = {};
    if (state !== undefined) {
      if (typeof state !== 'string' || !['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED'].includes(state)) {
        throw new BadRequestException('Invalid enrolment state.');
      }
      where.state = state as Prisma.EnrolmentWhereInput['state'];
    }
    const [total, rows] = await Promise.all([
      this.prisma.enrolment.count({ where }),
      this.prisma.enrolment.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: [{ session: { starts: 'asc' } }, { id: 'asc' }],
        select: {
          id: true,
          state: true,
          reservationId: true,
          reservation: {
            select: {
              reference: true,
              travelerName: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
          session: {
            select: {
              id: true,
              code: true,
              starts: true,
              ends: true,
              cancelled: true,
              programme: { select: { title: true } },
              _count: { select: { bookings: { where: { state: { not: 'CANCELLED' } } } } },
            },
          },
          events: {
            select: { actorId: true, state: true, at: true },
            orderBy: { at: 'asc' },
          },
        },
      }),
    ]);
    return result(p, total, rows.map((row) => ({
      id: row.id,
      state: row.state,
      reservationId: row.reservationId,
      reference: row.reservation.reference,
      travelerName: row.reservation.travelerName ??
        row.reservation.user.firstName + ' ' + row.reservation.user.lastName,
      sessionId: row.session.id,
      programme: row.session.programme.title,
      code: row.session.code,
      starts: row.session.starts,
      ends: row.session.ends,
      cancelled: row.session.cancelled,
      occupied: row.session._count.bookings,
      history: row.events,
    })));
  }

  async outbox(
    page: unknown,
    limit: unknown,
  ) {
    const p = adminPagination(page, limit);

    const [total, rows] = await Promise.all([
      this.prisma.communicationOutbox.count(),
      this.prisma.communicationOutbox.findMany({
        skip: p.skip,
        take: p.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          category: true,
          state: true,
          attempts: true,
          availableAt: true,
          deliveredAt: true,
          createdAt: true,
        },
      }),
    ]);

    return result(p, total, rows);
  }

  async financialCsv(
    from: unknown,
    to: unknown,
    outcome: unknown,
    currency: unknown,
    kind: unknown,
  ) {
    const { start, end } = adminDateRange(from, to);
    if (outcome !== undefined && outcome !== 'SUCCEEDED' && outcome !== 'DECLINED') {
      throw new BadRequestException('Invalid payment outcome filter.');
    }
    if (currency !== undefined && (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency))) {
      throw new BadRequestException('Invalid currency filter.');
    }
    if (kind !== undefined && kind !== 'RESERVATION' && kind !== 'COMMERCE') {
      throw new BadRequestException('Invalid payment type filter.');
    }
    const where: Prisma.PaymentAttemptWhereInput = {
      createdAt: { gte: start, lt: end },
      outcome: outcome as string | undefined,
      currency: currency as string | undefined,
      reservationId: kind === 'RESERVATION' ? { not: null }
        : kind === 'COMMERCE' ? null : undefined,
      orderId: kind === 'COMMERCE' ? { not: null } : undefined,
    };

    const rows =
      await this.prisma.paymentAttempt.findMany({
        where,
        take: 5001,
        orderBy: [
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
        select: {
          id: true,
          reservationId: true,
          orderId: true,
          currency: true,
          amount: true,
          outcome: true,
          createdAt: true,
        },
      });

    if (rows.length > 5000) {
      throw new BadRequestException(
        'Export exceeds 5000 records. Select a smaller date range.',
      );
    }

    return createCsv(
      [
        'paymentId',
        'type',
        'relatedId',
        'currency',
        'amountMinor',
        'outcome',
        'createdAtUtc',
        'simulation',
      ],
      rows.map((row) => [
        row.id,
        row.reservationId ? 'TRIP' : 'COMMERCE',
        row.reservationId ?? row.orderId,
        row.currency,
        row.amount.toString(),
        row.outcome,
        row.createdAt.toISOString(),
        true,
      ]),
    );
  }

  async refundsCsv(from: unknown, to: unknown, currency: unknown) {
    const { start, end } = adminDateRange(from, to);
    if (currency !== undefined && (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency))) {
      throw new BadRequestException('Invalid currency filter.');
    }
    const rows = await this.prisma.refundRecord.findMany({
      where: {
        status: 'SUCCEEDED',
        createdAt: { gte: start, lt: end },
        currency: currency as string | undefined,
      },
      take: 5001,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        paymentAttemptId: true,
        reservationId: true,
        orderId: true,
        currency: true,
        amountMinor: true,
        status: true,
        createdAt: true,
      },
    });
    if (rows.length > 5000) {
      throw new BadRequestException('Export exceeds 5000 records. Select a smaller date range.');
    }
    return createCsv(
      ['refundId', 'paymentId', 'type', 'relatedId', 'currency', 'amountMinor', 'status', 'createdAtUtc', 'simulation'],
      rows.map((row) => [
        row.id,
        row.paymentAttemptId,
        row.reservationId ? 'RESERVATION' : 'COMMERCE',
        row.reservationId ?? row.orderId,
        row.currency,
        row.amountMinor.toString(),
        row.status,
        row.createdAt.toISOString(),
        true,
      ]),
    );
  }
}
