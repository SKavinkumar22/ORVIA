import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { reservationFinancialBalance } from '../commerce/financial-reconciliation.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  adminDateRange,
  adminPagination,
  adminSearch,
} from './administration-query.js';

@Injectable()
export class AdministrationService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async overview() {
    const now = new Date();

    const [
      passengers,
      activePassengers,
      confirmedSeats,
      cancelledSeats,
      rescheduledReservations,
      upcomingDepartures,
      orders,
      trainingSessions,
      notifications,
      pendingCommunications,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { role: 'CUSTOMER' },
      }),
      this.prisma.user.count({
        where: {
          role: 'CUSTOMER',
          status: 'ACTIVE',
        },
      }),
      this.prisma.reservation.count({
        where: { status: 'CONFIRMED' },
      }),
      this.prisma.reservation.count({
        where: { status: 'CANCELLED' },
      }),
      this.prisma.reservationChange.count(),
      this.prisma.missionDeparture.count({
        where: {
          status: 'SCHEDULED',
          departureAt: { gt: now },
        },
      }),
      this.prisma.storeOrder.count(),
      this.prisma.trainingSession.count({
        where: {
          cancelled: false,
          starts: { gt: now },
        },
      }),
      this.prisma.notification.count(),
      this.prisma.communicationOutbox.count({
        where: {
          state: {
            in: ['PENDING', 'PROCESSING'],
          },
        },
      }),
    ]);

    return {
      generatedAt: now.toISOString(),
      simulation: true,
      passengers,
      activePassengers,
      confirmedSeats,
      cancelledSeats,
      rescheduledReservations,
      upcomingDepartures,
      orders,
      trainingSessions,
      notifications,
      pendingCommunications,
    };
  }

  async passengers(
    page: unknown,
    limit: unknown,
    search: unknown,
    status: unknown,
  ) {
    const pagination = adminPagination(page, limit);
    const query = adminSearch(search);

    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
    };

    if (status !== undefined) {
      switch (status) {
        case 'ACTIVE':
        case 'PENDING_VERIFICATION':
        case 'SUSPENDED':
        case 'DEACTIVATED':
          where.status = status;
          break;
        default:
          throw new BadRequestException(
            'Invalid account status.',
          );
      }
    }

    if (query) {
      where.OR = [
        {
          firstName: {
            contains: query,
            mode: 'insensitive',
          },
        },
        {
          lastName: {
            contains: query,
            mode: 'insensitive',
          },
        },
        {
          email: {
            contains: query,
            mode: 'insensitive',
          },
        },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
          passengerProfile: {
            select: {
              country: true,
              city: true,
            },
          },
          _count: {
            select: {
              reservations: true,
              orders: true,
            },
          },
        },
      }),
    ]);

    return {
      page: pagination.page,
      limit: pagination.limit,
      total,
      items,
    };
  }

  async finance(from: unknown, to: unknown) {
    const { start, end } = adminDateRange(from, to);
    const now = new Date();

    // Use immutable successful payment attempts,
    // not reservation prices or transferred credits.

    const [payments, refunds, outcomes, dailyCollections, dailyRefunds, reservations] =
      await Promise.all([
        this.prisma.paymentAttempt.groupBy({
          by: ['currency'],
          where: {
            outcome: 'SUCCEEDED',
            createdAt: {
              gte: start,
              lt: end,
            },
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.refundRecord.groupBy({
          by: ['currency'],
          where: {
            status: 'SUCCEEDED',
            createdAt: {
              gte: start,
              lt: end,
            },
          },
          _sum: { amountMinor: true },
          _count: { _all: true },
        }),
        this.prisma.paymentAttempt.groupBy({
          by: ['outcome'],
          where: {
            createdAt: {
              gte: start,
              lt: end,
            },
          },
          _count: { _all: true },
        }),
        this.prisma.$queryRaw<{
          day: string;
          currency: string;
          source: string;
          amountMinor: bigint;
          count: number;
        }[]>`
          SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
            currency, CASE WHEN "reservationId" IS NULL THEN 'COMMERCE' ELSE 'RESERVATION' END AS source,
            SUM(amount) AS "amountMinor", COUNT(*)::int AS count
          FROM "PaymentAttempt"
          WHERE outcome = 'SUCCEEDED' AND "createdAt" >= ${start} AND "createdAt" < ${end}
          GROUP BY 1, currency, source
          ORDER BY 1, currency, source
        `,
        this.prisma.$queryRaw<{
          day: string;
          currency: string;
          amountMinor: bigint;
          count: number;
        }[]>`
          SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
            currency, SUM("amountMinor") AS "amountMinor", COUNT(*)::int AS count
          FROM refund_records
          WHERE status = 'SUCCEEDED' AND "createdAt" >= ${start} AND "createdAt" < ${end}
          GROUP BY 1, currency
          ORDER BY 1, currency
        `,
        this.prisma.reservation.findMany({
          where: {
            partyLeaderId: null,
            status: 'CONFIRMED',
            cancelledAt: null,
            inventory: {
              departure: {
                departureAt: { gt: now },
                status: 'SCHEDULED',
                mission: { status: 'SIMULATION' },
              },
            },
          },
          select: {
            id: true,
            amountMinor: true,
            currency: true,
            partyMembers: {
              select: { status: true, cancelledAt: true, amountMinor: true, currency: true },
            },
            paymentAttempts: {
              where: { outcome: 'SUCCEEDED' },
              select: { sequence: true, amount: true },
            },
            refunds: { select: { amountMinor: true } },
            paymentPlan: {
              include: { dues: { orderBy: { sequence: 'asc' } } },
            },
            changesTo: { select: { transferredCreditMinor: true } },
            changesFrom: { select: { transferredCreditMinor: true } },
            inventory: {
              select: {
                departure: {
                  select: {
                    departureAt: true,
                    currency: true,
                    status: true,
                    mission: { select: { status: true } },
                  },
                },
              },
            },
          },
        }),
      ]);

    const collectionTotals = new Map<string, { currency: string; source: string; amountMinor: bigint; count: number }>();
    for (const row of dailyCollections) {
      const key = row.currency + ':' + row.source;
      const current = collectionTotals.get(key) ?? {
        currency: row.currency, source: row.source, amountMinor: 0n, count: 0,
      };
      current.amountMinor += BigInt(row.amountMinor.toString());
      current.count += row.count;
      collectionTotals.set(key, current);
    }

    const outstandingDueItems: {
      reservationId: string;
      currency: string;
      dueAt: string;
      sequence: number;
      amountMinor: string;
    }[] = [];
    const outstandingTotals = new Map<string, bigint>();
    const eligibleBalances: {
      reservationId: string;
      currency: string;
      balanceMinor: bigint;
      dueMinor: bigint;
      unallocatedMinor: bigint;
    }[] = [];
    for (const reservation of reservations) {
      const departure = reservation.inventory.departure;
      const travelers = [
        { status: 'CONFIRMED', cancelledAt: null, amountMinor: reservation.amountMinor, currency: reservation.currency },
        ...reservation.partyMembers,
      ];
      const totalMinor = travelers.reduce((sum, traveler) => sum + (traveler.amountMinor ?? 0n), 0n);
      const plan = reservation.paymentPlan;
      const deadline = plan && plan.parts > 1
        ? plan.dues[plan.dues.length - 1]?.dueAt
        : departure.departureAt;
      const closed = departure.departureAt <= now || !deadline || deadline <= now ||
        departure.status !== 'SCHEDULED' || departure.mission.status !== 'SIMULATION' ||
        travelers.some((traveler) => traveler.status !== 'CONFIRMED' || traveler.cancelledAt ||
          traveler.currency !== 'USD' || !traveler.amountMinor || traveler.amountMinor <= 0n);
      const { balanceMinor } = reservationFinancialBalance({
        totalMinor,
        successfulPaymentsMinor: reservation.paymentAttempts.reduce((sum, payment) => sum + payment.amount, 0n),
        transferredInMinor: reservation.changesTo.reduce((sum, change) => sum + change.transferredCreditMinor, 0n),
        transferredOutMinor: reservation.changesFrom.reduce((sum, change) => sum + change.transferredCreditMinor, 0n),
        refundedMinor: reservation.refunds.reduce((sum, refund) => sum + refund.amountMinor, 0n),
        closed,
      });
      if (closed || balanceMinor <= 0n) continue;
      const currency = reservation.currency ?? departure.currency;
      const paidSequences = new Set(reservation.paymentAttempts.map((payment) => payment.sequence));
      const dueMinor = (plan?.dues ?? []).reduce((sum, due) => {
        if (paidSequences.has(due.sequence)) return sum;
        outstandingDueItems.push({
          reservationId: reservation.id,
          currency,
          dueAt: due.dueAt.toISOString(),
          sequence: due.sequence,
          amountMinor: due.amount.toString(),
        });
        return sum + due.amount;
      }, 0n);
      eligibleBalances.push({
        reservationId: reservation.id,
        currency,
        balanceMinor,
        dueMinor,
        unallocatedMinor: balanceMinor - dueMinor,
      });
      outstandingTotals.set(currency, (outstandingTotals.get(currency) ?? 0n) + balanceMinor);
    }

    const currencies = new Set([
      ...payments.map((row) => row.currency),
      ...refunds.map((row) => row.currency),
    ]);

    return {
      simulation: true,
      period: {
        from: start.toISOString(),
        toExclusive: end.toISOString(),
      },
      currencies: [...currencies].sort().map((currency) => {
        const payment = payments.find(
          (row) => row.currency === currency,
        );

        const refund = refunds.find(
          (row) => row.currency === currency,
        );

        const gross = payment?._sum.amount ?? 0n;
        const refunded =
          refund?._sum.amountMinor ?? 0n;

        return {
          currency,
          grossMinor: gross.toString(),
          refundedMinor: refunded.toString(),
          netMinor: (gross - refunded).toString(),
          successfulPayments:
            payment?._count._all ?? 0,
          completedRefunds:
            refund?._count._all ?? 0,
        };
      }),
      outcomes: outcomes.map((row) => ({
        outcome: row.outcome,
        count: row._count._all,
      })),
      dailyCollections: dailyCollections.map((row) => ({
        ...row,
        amountMinor: row.amountMinor.toString(),
      })),
      collectionTotals: [...collectionTotals.values()]
        .sort((a, b) => a.currency.localeCompare(b.currency) || a.source.localeCompare(b.source))
        .map((row) => ({ ...row, amountMinor: row.amountMinor.toString() })),
      dailyRefunds: dailyRefunds.map((row) => ({
        ...row,
        amountMinor: row.amountMinor.toString(),
      })),
      outstandingBalances: [...outstandingTotals.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, amountMinor]) => ({ currency, amountMinor: amountMinor.toString() })),
      outstandingPlans: eligibleBalances.map((row) => ({
        ...row,
        balanceMinor: row.balanceMinor.toString(),
        dueMinor: row.dueMinor.toString(),
        unallocatedMinor: row.unallocatedMinor.toString(),
      })),
      outstandingDues: outstandingDueItems,
    };
  }

  async operations() {
    const now = new Date();

    const [departures, states, checkedIn, boarded] =
      await Promise.all([
        this.prisma.missionDeparture.findMany({
          where: {
            status: 'SCHEDULED',
            departureAt: { gt: now },
          },
          take: 100,
          orderBy: [
            { departureAt: 'asc' },
            { id: 'asc' },
          ],
          select: {
            id: true,
            departureAt: true,
            arrivalAt: true,
            passengerCapacity: true,
            allocatedCapacity: true,
            status: true,
            mission: {
              select: {
                name: true,
                slug: true,
              },
            },
            spacecraft: {
              select: { name: true },
            },
          },
        }),
        this.prisma.reservation.groupBy({
          by: ['status'],
          _count: { _all: true },
        }),
        this.prisma.passengerCheckIn.count(),
        this.prisma.boardingPass.count({
          where: { state: 'BOARDED' },
        }),
      ]);

    return {
      generatedAt: now.toISOString(),
      departures,
      reservationStates: states.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      checkedIn,
      boarded,
    };
  }

  async commerce() {
    const [products, activeProducts, inventory, states] =
      await Promise.all([
        this.prisma.product.count(),
        this.prisma.product.count({
          where: { active: true },
        }),
        this.prisma.variant.findMany({
          where: {
            product: { active: true },
            onHand: { lte: 5 },
          },
          take: 100,
          orderBy: [
            { onHand: 'asc' },
            { sku: 'asc' },
          ],
          select: {
            sku: true,
            label: true,
            onHand: true,
            reserved: true,
            product: {
              select: {
                name: true,
                slug: true,
              },
            },
          },
        }),
        this.prisma.storeOrder.groupBy({
          by: ['state'],
          _count: { _all: true },
        }),
      ]);

    return {
      products,
      activeProducts,
      lowOnHandThreshold: 5,
      lowOnHandInventory: inventory.map((row) => ({
        ...row,
        available: row.onHand - row.reserved,
      })),
      orderStates: states.map((row) => ({
        state: row.state,
        count: row._count._all,
      })),
    };
  }

  async training() {
    const now = new Date();

    const [programmes, sessions, states] =
      await Promise.all([
        this.prisma.programme.count(),
        this.prisma.trainingSession.findMany({
          where: {
            starts: { gt: now },
            cancelled: false,
          },
          take: 100,
          orderBy: [
            { starts: 'asc' },
            { id: 'asc' },
          ],
          select: {
            id: true,
            code: true,
            starts: true,
            ends: true,
            capacity: true,
            programme: {
              select: { title: true },
            },
            centre: {
              select: { name: true, city: true },
            },
            instructor: {
              select: { name: true },
            },
            _count: {
              select: {
                bookings: {
                  where: {
                    state: { not: 'CANCELLED' },
                  },
                },
              },
            },
          },
        }),
        this.prisma.enrolment.groupBy({
          by: ['state'],
          _count: { _all: true },
        }),
      ]);

    return {
      programmes,
      upcomingSessions: sessions,
      enrolmentStates: states.map((row) => ({
        state: row.state,
        count: row._count._all,
      })),
    };
  }

  async communications() {
    const [states, categories, unread] =
      await Promise.all([
        this.prisma.communicationOutbox.groupBy({
          by: ['state'],
          _count: { _all: true },
        }),
        this.prisma.notification.groupBy({
          by: ['category'],
          _count: { _all: true },
        }),
        this.prisma.notification.count({
          where: { readAt: null },
        }),
      ]);

    return {
      unreadNotifications: unread,
      deliveryStates: states.map((row) => ({
        state: row.state,
        count: row._count._all,
      })),
      notificationCategories: categories.map((row) => ({
        category: row.category,
        count: row._count._all,
      })),
    };
  }

  async audit(page: unknown, limit: unknown) {
    const pagination = adminPagination(page, limit);
    const [result] = await this.prisma.$queryRaw<{ total: number; items: unknown }[]>`
      WITH activity AS (
        SELECT "createdAt" AS occurred_at, metadata->>'actorId' AS actor_id,
          event::text AS action, COALESCE("userId"::text, 'unknown') AS entity,
          jsonb_build_object('success', success, 'source', 'ACCOUNT') AS metadata
        FROM auth_audit_logs
        WHERE event::text IN ('SESSION_REVOKED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REACTIVATED')
        UNION ALL
        SELECT "createdAt", "actorId"::text, action, subject,
          jsonb_build_object('changedFields', COALESCE(
            (SELECT jsonb_agg(key ORDER BY key) FROM jsonb_object_keys(changes) AS key), '[]'::jsonb
          ))
        FROM mission_catalog_audit
        UNION ALL
        SELECT at, "actorId"::text, action::text, sku,
          jsonb_build_object('delta', delta, 'hasOrderReference', reference IS NOT NULL)
        FROM "StockMovement"
        WHERE action IN ('ADJUST', 'OPENING', 'RESTOCK')
        UNION ALL
        SELECT "occurredAt", "actorId"::text, action::text, "reservationId"::text,
          jsonb_build_object('boardingState', action::text)
        FROM "BoardingEvent"
        UNION ALL
        SELECT "occurredAt", "actorId"::text, status::text, "hospitalityRequestId"::text,
          jsonb_build_object('status', status::text)
        FROM "HospitalityEvent"
        UNION ALL
        SELECT at, "actorId"::text, state::text, "enrolmentId"::text,
          jsonb_build_object('trainingState', state::text)
        FROM "ProgressEvent"
        UNION ALL
        SELECT at, NULL::text, state::text, reference::text,
          jsonb_build_object('orderState', state::text)
        FROM "StoreEvent"
      ), page AS (
        SELECT occurred_at, actor_id, action, entity, metadata
        FROM activity
        ORDER BY occurred_at DESC, action ASC, entity ASC
        LIMIT ${pagination.limit} OFFSET ${pagination.skip}
      )
      SELECT (SELECT COUNT(*)::int FROM activity) AS total,
        COALESCE((SELECT jsonb_agg(to_jsonb(page)) FROM page), '[]'::jsonb) AS items
    `;
    return {
      page: pagination.page,
      limit: pagination.limit,
      total: result?.total ?? 0,
      items: result?.items ?? [],
    };
  }
}
