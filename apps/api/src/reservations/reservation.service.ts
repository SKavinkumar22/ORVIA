import { randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException, GoneException, Injectable, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ConfirmReservationDto, CreateHoldDto, CancelReservationDto } from './reservation.dto.js';
import { RefundService } from '../commerce/refund.service.js';
import { CommunicationsService } from '../communications/communications.service.js';
import { calculateRefund } from '../commerce/refund-policy.js';
import { cancellationRefundBasisPoints } from './cancellation-policy.js';

const catalog = {
  departure: {
    include: {
      mission: { include: { destination: true } },
      spacecraft: { include: { cabin: true, facilities: true } },
      requirements: true,
    },
  },
  missionClass: { include: { travelClass: true } },
} satisfies Prisma.DepartureClassInventoryInclude;

const reservationInclude = {
  inventory: { include: catalog },
  user: { select: { firstName: true, lastName: true } },
  partyMembers: {
    orderBy: { position: 'asc' },
    include: { passengerCheckIn: { include: { boardingPass: true } } },
  },
  cancellation: true,
  passengerCheckIn: { include: { boardingPass: true } },
  paymentAttempts: { where: { outcome: 'SUCCEEDED' }, select: { amount: true } },
  changesFrom: { select: { replacementReservation: { select: { reference: true } } } },
  changesTo: { select: { originalReservation: { select: { reference: true } } } },
} satisfies Prisma.ReservationInclude;
type Inventory = Prisma.DepartureClassInventoryGetPayload<{ include: typeof catalog }>;
type ReservationRow = Prisma.ReservationGetPayload<{ include: typeof reservationInclude }>;

function context(row: Inventory) {
  const { departure: d, missionClass: c } = row;
  const { slug, name, rank, privacy, observation, hospitality, concierge, storage } = c.travelClass;
  return {
    departureId: d.id, departureAt: d.departureAt, arrivalAt: d.arrivalAt,
    departureStatus: d.status,
    destination: { name: d.mission.destination.name, slug: d.mission.destination.slug },
    mission: { name: d.mission.name, slug: d.mission.slug },
    spacecraft: { name: d.spacecraft.name, slug: d.spacecraft.slug, facilities: d.spacecraft.facilities.map(({label, detail}) => ({label, detail})) },
    travelClass: { slug, name, rank, privacy, observation, hospitality, concierge, storage, accommodation: c.accommodation },
    layout: d.spacecraft.cabin ? { name: d.spacecraft.cabin.name, columns: d.spacecraft.cabin.columns, sectionSize: d.spacecraft.cabin.sectionSize } : null,
    kind: rank >= 4 ? 'PRIVATE CABIN' : d.durationMinutes <= 1440 ? 'SEAT' : 'BERTH',
    capacity: row.capacity,
    amountMinor: row.priceMinor.toString(),
    currency: d.currency,
    requirements: d.requirements.map(({ detail }) => detail),
  };
}

function open(row: Inventory, now: Date) {
  return row.departure.mission.destination.passengerVisible &&
    row.departure.mission.status === 'SIMULATION' && row.departure.status === 'SCHEDULED' &&
    row.departure.departureAt > now && Boolean(row.departure.spacecraft.cabin);
}

function reservation(row: ReservationRow, now: Date) {
  const detail = context(row.inventory);
  const rows = [row, ...row.partyMembers];
  const travelers = rows.map((member, index) => ({
    primary: index === 0,
    name: member.travelerName ?? (index === 0 ? row.user.firstName + ' ' + row.user.lastName : null),
    position: member.position,
    accommodation: 'C' + detail.travelClass.rank + '-' + String(member.position).padStart(2, '0'),
  }));
  const cancellationBasisPoints = cancellationRefundBasisPoints(
    row.inventory.departure.departureAt,
    now,
    Number(process.env.ORVIA_CANCEL_FULL_REFUND_DAYS ?? 7),
    Number(process.env.ORVIA_CANCEL_PARTIAL_REFUND_DAYS ?? 2),
    Number(process.env.ORVIA_CANCEL_PARTIAL_REFUND_BPS ?? 5000),
  );
  const successfulPaymentsMinor = row.paymentAttempts.reduce(
    (sum, payment) => sum + payment.amount,
    0n,
  );
  return {
    ...detail, id: row.id, reference: row.reference, position: row.position,
    accommodation: 'C' + detail.travelClass.rank + '-' + String(row.position).padStart(2, '0'),
    passengerCount: travelers.length, travelers,
    status: row.cancelledAt ? 'CANCELLED' : row.status === 'HELD' && row.expiresAt <= now ? 'EXPIRED' : row.status,
    serverTime: now, expiresAt: row.expiresAt, confirmedAt: row.confirmedAt,
    cancelledAt: row.cancelledAt,
    cancellationReason: row.cancellation?.reason ?? null,
    refundAmountMinor: row.cancellation?.refundAmountMinor.toString() ?? '0',
    rescheduledFrom: row.changesTo[0]?.originalReservation.reference ?? null,
    rescheduledTo: row.changesFrom[0]?.replacementReservation.reference ?? null,
    cancellationRefundBasisPoints: cancellationBasisPoints,
    estimatedRefundMinor: calculateRefund(successfulPaymentsMinor, cancellationBasisPoints).toString(),
    canCancel: row.status === 'CONFIRMED' && !row.cancelledAt &&
      row.inventory.departure.departureAt > now &&
      !rows.some((member) => member.passengerCheckIn?.boardingPass?.state === 'BOARDED'),
    amountMinor: rows.reduce((total, member) => total + (member.amountMinor ?? row.inventory.priceMinor), 0n).toString(),
    currency: row.currency ?? detail.currency,
  };
}

function party(id: string): Prisma.ReservationWhereInput {
  return { OR: [{ id }, { partyLeaderId: id }] };
}

function matchesPositions(row: ReservationRow, positions: number[]) {
  return row.position === positions[0] && row.partyMembers.length === positions.length - 1 &&
    row.partyMembers.every(member => positions.includes(member.position));
}

@Injectable()
export class ReservationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refunds: RefundService,
    private readonly communications: CommunicationsService,
  ) {}

  private enabled() {
    if (process.env.ORVIA_RESERVATIONS_ENABLED !== 'true') {
      throw new ServiceUnavailableException('Simulated reservations are not active in this environment.');
    }
  }

  private write<T>(action: (tx: Prisma.TransactionClient, now: Date) => Promise<T>) {
    this.enabled();
    return this.prisma.$transaction(async tx => {
      // A transaction-scoped lock orders all reservation transitions across API instances.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
      await tx.$executeRaw`
        WITH expired AS (
          UPDATE reservations SET status = 'EXPIRED'
          WHERE status = 'HELD' AND "expiresAt" <= ${now}
          RETURNING id
        )
        INSERT INTO reservation_events ("reservationId", status, "occurredAt")
        SELECT id, 'EXPIRED', ${now} FROM expired
      `;
      return action(tx, now);
    });
  }

  async availability(userId: string, departureId: string) {
    this.enabled();
    const now = new Date();
    const rows = await this.prisma.departureClassInventory.findMany({
      where: { departureId, departure: { mission: { destination: { passengerVisible: true } } } },
      include: {
        ...catalog,
        reservations: {
          where: { cancelledAt: null, OR: [{ status: 'CONFIRMED' }, { status: 'HELD', expiresAt: { gt: now } }] },
          select: { position: true, status: true, userId: true },
        },
      },
      orderBy: { missionClass: { travelClass: { rank: 'asc' } } },
    });
    if (!rows.length) throw new NotFoundException('Departure not found.');
    return {
      serverTime: now,
      classes: rows.map(row => {
        const active = new Map(row.reservations.map(item => [item.position, item]));
        const detail = context(row);
        return {
          ...detail,
          units: Array.from({ length: row.capacity }, (_, index) => {
            const position = index + 1;
            const item = active.get(position);
            const state = item?.status === 'CONFIRMED' ? 'RESERVED'
              : item ? (item.userId === userId ? 'HELD_BY_YOU' : 'HELD')
              : open(row, now) ? 'AVAILABLE' : 'UNAVAILABLE';
            return { position, label: 'C' + detail.travelClass.rank + '-' + String(position).padStart(2, '0'), state };
          }),
        };
      }),
    };
  }

  async hold(userId: string, input: CreateHoldDto) {
    const positions = input.positions ?? [input.position];
    if (positions[0] !== input.position) throw new ConflictException('Choose a primary accommodation for this booking.');
    const ttl = Number(process.env.ORVIA_HOLD_SECONDS ?? 600);
    if (!Number.isSafeInteger(ttl) || ttl < 5 || ttl > 900) {
      throw new ServiceUnavailableException('Reservation holds are unavailable.');
    }
    return this.write(async (tx, now) => {
      const previous = await tx.reservation.findUnique({
        where: { userId_requestId: { userId, requestId: input.requestId } }, include: reservationInclude,
      });
      if (previous) {
        if (previous.partyLeaderId || previous.departureId !== input.departureId || !matchesPositions(previous, positions) ||
          previous.inventory.missionClass.travelClass.slug !== input.travelClass) {
          throw new ConflictException('This request has already been used for another accommodation.');
        }
        return reservation(previous, now);
      }
      const keys = await tx.$queryRaw<{ travelClassId: string }[]>`
        SELECT i."travelClassId" FROM departure_class_inventory i
        JOIN travel_classes c ON c.id = i."travelClassId"
        JOIN mission_departures d ON d.id = i."departureId"
        JOIN missions m ON m.id = d."missionId"
        JOIN destinations w ON w.id = m."destinationId"
        WHERE i."departureId" = ${input.departureId}::uuid AND c.slug = ${input.travelClass}
        FOR SHARE OF i, d, m, w
      `;
      if (!keys.length) throw new NotFoundException('Travel class not available for this departure.');
      const row = await tx.departureClassInventory.findUniqueOrThrow({
        where: { departureId_travelClassId: { departureId: input.departureId, travelClassId: keys[0].travelClassId } },
        include: catalog,
      });
      if (!open(row, now) || positions.some(position => position > row.capacity)) throw new ConflictException('This accommodation is unavailable.');
      if (await tx.reservation.findFirst({
        where: { userId, departureId: row.departureId, status: 'CONFIRMED', partyLeaderId: null, cancelledAt: null }, select: { id: true },
      })) throw new ConflictException('You already have a reservation for this departure.');
      const existing = await tx.reservation.findFirst({
        where: { userId, status: 'HELD', partyLeaderId: null }, include: reservationInclude,
      });
      if (existing && existing.departureId === row.departureId &&
        existing.travelClassId === row.travelClassId && matchesPositions(existing, positions)) {
        throw new ConflictException('You already hold this accommodation.');
      }
      const occupied = await tx.reservation.findFirst({ where: {
        departureId: row.departureId, travelClassId: row.travelClassId, position: { in: positions },
        status: { in: ['HELD', 'CONFIRMED'] }, cancelledAt: null,
        id: existing ? { notIn: [existing.id, ...existing.partyMembers.map(member => member.id)] } : undefined,
      }, select: { id: true } });
      if (occupied) throw new ConflictException('This accommodation was just taken. Choose another.');
      if (existing) await this.transition(tx, existing.id, 'RELEASED', now);
      const shared = {
        userId, departureId: row.departureId, travelClassId: row.travelClassId, classCapacity: row.capacity,
        createdAt: now, expiresAt: new Date(Math.min(now.getTime() + ttl * 1000, row.departure.departureAt.getTime())),
        events: { create: { status: 'HELD' as const, occurredAt: now } },
      };
      const leader = await tx.reservation.create({
        data: { ...shared, position: input.position, requestId: input.requestId }, select: { id: true },
      });
      for (const position of positions.slice(1)) {
        await tx.reservation.create({ data: { ...shared, position, requestId: randomUUID(), partyLeaderId: leader.id } });
      }
      return reservation(await tx.reservation.findUniqueOrThrow({ where: { id: leader.id }, include: reservationInclude }), now);
    });
  }

  private async transition(tx: Prisma.TransactionClient, id: string, status: 'RELEASED' | 'CANCELLED', now: Date) {
    const rows = await tx.reservation.updateManyAndReturn({
      where: party(id), data: status === 'CANCELLED' ? { cancelledAt: now } : { status }, select: { id: true },
    });
    await tx.reservationEvent.createMany({
      data: rows.map(row => ({ reservationId: row.id, status, occurredAt: now })),
    });
  }

  private async funding(tx: Prisma.TransactionClient, userId: string, reservationId: string) {
    const lineage = await tx.$queryRaw<{ id: string }[]>`
      WITH RECURSIVE chain(id) AS (
        SELECT ${reservationId}::uuid
        UNION
        SELECT change."originalReservationId"
        FROM reservation_changes change
        JOIN chain ON change."replacementReservationId" = chain.id
      )
      SELECT id::text FROM chain
    `;
    const payments = await tx.paymentAttempt.findMany({
      where: {
        userId,
        reservationId: { in: lineage.map(({ id }) => id) },
        outcome: 'SUCCEEDED',
      },
      include: { refunds: { select: { amountMinor: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const availableByPayment = new Map(
      payments.map((payment) => [
        payment.id,
        payment.amount - payment.refunds.reduce((sum, refund) => sum + refund.amountMinor, 0n),
      ]),
    );
    return {
      payments,
      availableByPayment,
      availableMinor: [...availableByPayment.values()].reduce((sum, amount) => sum + amount, 0n),
    };
  }

  async current(userId: string) {
    this.enabled();
    const now = new Date();
    const row = await this.prisma.reservation.findFirst({
      where: { userId, partyLeaderId: null, status: 'HELD', expiresAt: { gt: now } }, include: reservationInclude,
    });
    return { hold: row ? reservation(row, now) : null, partyLimit: 6 };
  }

  async preview(userId: string, id: string) {
    this.enabled();
    const row = await this.prisma.reservation.findUnique({ where: { id, userId, partyLeaderId: null }, include: reservationInclude });
    if (!row) throw new NotFoundException('Reservation hold not found.');
    return reservation(row, new Date());
  }

  release(userId: string, id: string) {
    return this.write(async (tx, now) => {
      const row = await tx.reservation.findUnique({ where: { id, userId, partyLeaderId: null }, select: { status: true } });
      if (!row) throw new NotFoundException('Reservation hold not found.');
      if (row.status === 'HELD') await this.transition(tx, id, 'RELEASED', now);
      return { released: row.status !== 'CONFIRMED' };
    });
  }

  async confirm(userId: string, id: string, input: ConfirmReservationDto) {
    const result = await this.write(async (tx, now) => {
      await tx.$executeRaw`
        SELECT i."departureId" FROM reservations r
        JOIN departure_class_inventory i ON i."departureId" = r."departureId" AND i."travelClassId" = r."travelClassId"
        JOIN mission_departures d ON d.id = i."departureId"
        JOIN missions m ON m.id = d."missionId"
        JOIN destinations w ON w.id = m."destinationId"
        WHERE r.id = ${id}::uuid AND r."userId" = ${userId}::uuid FOR SHARE OF i, d, m, w
      `;
      const row = await tx.reservation.findUnique({ where: { id, userId, partyLeaderId: null }, include: reservationInclude });
      if (!row) throw new NotFoundException('Reservation hold not found.');
      if (row.cancelledAt) throw new GoneException('This reservation was cancelled.');
      if (row.status === 'CONFIRMED') return reservation(row, now);
      const [{ checkedAt }] = await tx.$queryRaw<{ checkedAt: Date }[]>`SELECT clock_timestamp() AS "checkedAt"`;
      if (row.status !== 'HELD' || row.expiresAt <= checkedAt) return null;
      if (!open(row.inventory, checkedAt)) throw new ConflictException('This departure is no longer available.');
      const names = input.travelerNames?.map(name => name.trim()) ?? [];
      if (names.length !== row.partyMembers.length || names.some(name => !name)) {
        throw new ConflictException('Enter a name for each additional traveler.');
      }
      if ((row.inventory.priceMinor * BigInt(1 + names.length)).toString() !== input.expectedPriceMinor ||
        row.inventory.departure.currency !== input.expectedCurrency) {
        throw new ConflictException('The simulated quote changed. Review the updated amount before confirming.');
      }
      const travelers = [row, ...row.partyMembers];
      for (const [index, traveler] of travelers.entries()) {
        await tx.reservation.update({ where: { id: traveler.id }, data: {
          status: 'CONFIRMED', confirmedAt: checkedAt, amountMinor: row.inventory.priceMinor,
          currency: row.inventory.departure.currency, reference: 'ORV-' + randomBytes(12).toString('hex').toUpperCase(),
          travelerName: index === 0 ? row.user.firstName + ' ' + row.user.lastName : names[index - 1],
          events: { create: { status: 'CONFIRMED', occurredAt: checkedAt } },
        } });
      }
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'reservation-confirmed:' + row.id,
        category: 'RESERVATION',
        title: 'Reservation confirmed',
        body: `${travelers.length} simulated traveler${travelers.length === 1 ? '' : 's'} confirmed. Review the party itinerary in My Journeys.`,
        href: '/dashboard?panel=journeys',
      });
      const confirmed = await tx.reservation.findUniqueOrThrow({ where: { id }, include: reservationInclude });
      return reservation(confirmed, checkedAt);
    });
    if (!result) throw new GoneException('The accommodation hold is no longer active.');
    return result;
  }

  cancel(userId: string, reference: string, input: CancelReservationDto = {}) {
    return this.write(async (tx, now) => {
      const row = await tx.reservation.findUnique({
        where: { reference, userId, partyLeaderId: null, status: 'CONFIRMED' }, include: reservationInclude,
      });
      if (!row) throw new NotFoundException('Reservation not found.');
      const requestId = input.requestId ?? randomUUID();
      const reason = input.reason?.trim() || 'Passenger requested cancellation.';
      const prior = await tx.cancellationRecord.findUnique({
        where: { reservationId: row.id },
      });
      if (prior) {
        if (input.requestId && prior.requestId !== input.requestId) {
          throw new ConflictException('This reservation has already been cancelled.');
        }
        return reservation(row, now);
      }
      if (row.cancelledAt) return reservation(row, now);
      if (row.inventory.departure.departureAt <= now) throw new ConflictException('Cancellation is available before departure.');
      const travelers = [row, ...row.partyMembers];
      const reservationIds = travelers.map((traveler) => traveler.id);
      const passes = await tx.boardingPass.findMany({
        where: { reservationId: { in: reservationIds } },
        select: { reservationId: true, state: true },
      });
      if (passes.some((pass) => pass.state === 'BOARDED')) {
        throw new ConflictException('A boarded traveler cannot be cancelled.');
      }
      await this.transition(tx, row.id, 'CANCELLED', now);
      const invalidated = await tx.boardingPass.updateManyAndReturn({
        where: { reservationId: { in: reservationIds }, state: 'ISSUED' },
        data: { state: 'INVALIDATED', invalidatedAt: now },
        select: { reservationId: true },
      });
      if (invalidated.length) {
        await tx.boardingEvent.createMany({
          data: invalidated.map(({ reservationId }) => ({
            reservationId,
            actorId: userId,
            action: 'INVALIDATED' as const,
            occurredAt: now,
          })),
        });
      }
      const checkIns = await tx.passengerCheckIn.findMany({
        where: { reservationId: { in: reservationIds } },
        select: { reservationId: true },
      });
      if (checkIns.length) {
        await tx.checkInEvent.createMany({
          data: checkIns.map(({ reservationId }) => ({
            reservationId,
            actorId: userId,
            action: 'CANCELLED',
            occurredAt: now,
          })),
        });
      }
      const hospitality = await tx.hospitalityRequest.updateManyAndReturn({
        where: {
          reservationId: { in: reservationIds },
          status: { in: ['REQUESTED', 'ACCEPTED'] },
        },
        data: { status: 'CANCELLED', updatedAt: now },
        select: { id: true },
      });
      if (hospitality.length) {
        await tx.hospitalityEvent.createMany({
          data: hospitality.map(({ id }) => ({
            hospitalityRequestId: id,
            actorId: userId,
            status: 'CANCELLED' as const,
            occurredAt: now,
          })),
        });
      }
      await tx.cancellationRecord.create({
        data: {
          reservationId: row.id,
          userId,
          requestId,
          reason,
          cancelledAt: now,
        },
      });

      const fullDays = Number(process.env.ORVIA_CANCEL_FULL_REFUND_DAYS ?? 7);
      const partialDays = Number(process.env.ORVIA_CANCEL_PARTIAL_REFUND_DAYS ?? 2);
      const partialBps = Number(process.env.ORVIA_CANCEL_PARTIAL_REFUND_BPS ?? 5000);
      let basisPoints: number;
      try {
        basisPoints = cancellationRefundBasisPoints(
          row.inventory.departure.departureAt,
          now,
          fullDays,
          partialDays,
          partialBps,
        );
      } catch {
        throw new ServiceUnavailableException('Cancellation policy is unavailable.');
      }
      const funding = await this.funding(tx, userId, row.id);
      const paidMinor = funding.availableMinor;
      const refundCapMinor = calculateRefund(paidMinor, basisPoints);
      await tx.cancellationRecord.update({
        where: { reservationId: row.id },
        data: { refundCapMinor },
      });
      let refundRemaining = refundCapMinor;
      let refundedMinor = 0n;
      for (const payment of funding.payments) {
        if (refundRemaining <= 0n) break;
        const available = funding.availableByPayment.get(payment.id) ?? 0n;
        const amountMinor = available < refundRemaining ? available : refundRemaining;
        if (amountMinor <= 0n) continue;
        await this.refunds.issue(tx, userId, {
          paymentAttemptId: payment.id,
          reservationId: row.id,
          requestId: randomUUID(),
          amountMinor: amountMinor.toString(),
          reason,
        });
        refundRemaining -= amountMinor;
        refundedMinor += amountMinor;
      }
      await tx.cancellationRecord.update({
        where: { reservationId: row.id },
        data: { refundAmountMinor: refundedMinor },
      });
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'reservation-cancelled:' + row.id,
        category: 'CANCELLATION',
        title: 'Reservation cancelled',
        body: 'The entire travel party reservation was cancelled. Eligible simulated refunds are shown in Billing.',
        href: '/dashboard?panel=cancellation&section=history',
      });
      return reservation(await tx.reservation.findUniqueOrThrow({ where: { id: row.id }, include: reservationInclude }), now);
    });
  }

  private async rescheduleQuoteIn(
    tx: Prisma.TransactionClient,
    userId: string,
    reference: string,
    input: CreateHoldDto extends never ? never : { departureId: string; travelClass: string; positions: number[] },
    now: Date,
  ) {
    const row = await tx.reservation.findUnique({
      where: { reference, userId, partyLeaderId: null, status: 'CONFIRMED' },
      include: reservationInclude,
    });
    if (!row) throw new NotFoundException('Reservation not found.');
    const travelers = [row, ...row.partyMembers];
    if (
      row.cancelledAt ||
      row.inventory.departure.departureAt <= now ||
      row.inventory.departure.id === input.departureId ||
      input.positions.length !== travelers.length
    ) {
      throw new ConflictException('This reservation is not eligible for rescheduling.');
    }
    const passes = await tx.boardingPass.findMany({
      where: { reservationId: { in: travelers.map((person) => person.id) } },
      select: { state: true },
    });
    if (passes.some((pass) => pass.state === 'BOARDED')) {
      throw new ConflictException('A boarded reservation cannot be rescheduled.');
    }
    const target = await tx.departureClassInventory.findFirst({
      where: {
        departureId: input.departureId,
        missionClass: { travelClass: { slug: input.travelClass } },
      },
      include: catalog,
    });
    if (!target || !open(target, now)) {
      throw new ConflictException('The selected alternative departure is unavailable.');
    }
    if (
      target.departure.missionId !== row.inventory.departure.missionId ||
      target.departure.currency !== row.inventory.departure.currency
    ) {
      throw new ConflictException(
        'Rescheduling requires the same mission and currency.',
      );
    }
    if (
      input.positions.some((position) => position > target.capacity) ||
      new Set(input.positions).size !== travelers.length
    ) {
      throw new ConflictException('Choose one available accommodation for each traveler.');
    }
    const sourceIds = travelers.map((person) => person.id);
    const occupied = await tx.reservation.findFirst({
      where: {
        departureId: target.departureId,
        travelClassId: target.travelClassId,
        position: { in: input.positions },
        id: { notIn: sourceIds },
        cancelledAt: null,
        OR: [
          { status: 'CONFIRMED' },
          { status: 'HELD', expiresAt: { gt: now } },
        ],
      },
      select: { id: true },
    });
    const otherBooking = await tx.reservation.findFirst({
      where: {
        userId,
        departureId: target.departureId,
        partyLeaderId: null,
        status: 'CONFIRMED',
        cancelledAt: null,
        id: { not: row.id },
      },
      select: { id: true },
    });
    if (occupied || otherBooking) {
      throw new ConflictException('Alternative accommodation is no longer available.');
    }
    const oldTotalMinor = travelers.reduce(
      (sum, person) => sum + (person.amountMinor ?? 0n),
      0n,
    );
    const newTotalMinor = target.priceMinor * BigInt(travelers.length);
    const funding = await this.funding(tx, userId, row.id);
    const paidMinor = funding.availableMinor;
    const creditAppliedMinor = paidMinor < newTotalMinor ? paidMinor : newTotalMinor;
    const additionalPaymentMinor = newTotalMinor - creditAppliedMinor;
    const refundMinor = paidMinor - creditAppliedMinor;
    return {
      row,
      travelers,
      target,
      oldTotalMinor,
      newTotalMinor,
      priceDifferenceMinor: newTotalMinor - oldTotalMinor,
      paidMinor,
      creditAppliedMinor,
      additionalPaymentMinor,
      refundMinor,
      payments: funding.payments,
      availableByPayment: funding.availableByPayment,
    };
  }

  rescheduleQuote(
    userId: string,
    reference: string,
    input: { departureId: string; travelClass: string; positions: number[] },
  ) {
    return this.write(async (tx, now) => {
      const quote = await this.rescheduleQuoteIn(tx, userId, reference, input, now);
      return {
        quotedAt: now,
        sourceReference: quote.row.reference,
        departureId: quote.target.departureId,
        departureAt: quote.target.departure.departureAt,
        mission: quote.target.departure.mission.name,
        destination: quote.target.departure.mission.destination.name,
        travelClass: quote.target.missionClass.travelClass.name,
        passengerCount: quote.travelers.length,
        currency: quote.target.departure.currency,
        oldTotalMinor: quote.oldTotalMinor.toString(),
        newTotalMinor: quote.newTotalMinor.toString(),
        priceDifferenceMinor: quote.priceDifferenceMinor.toString(),
        paidMinor: quote.paidMinor.toString(),
        creditAppliedMinor: quote.creditAppliedMinor.toString(),
        additionalPaymentMinor: quote.additionalPaymentMinor.toString(),
        refundMinor: quote.refundMinor.toString(),
      };
    });
  }

  reschedule(
    userId: string,
    reference: string,
    input: {
      departureId: string;
      travelClass: string;
      positions: number[];
      requestId: string;
      expectedPriceMinor: string;
    },
  ) {
    return this.write(async (tx, now) => {
      const source = await tx.reservation.findUnique({
        where: { reference, userId, partyLeaderId: null, status: 'CONFIRMED' },
        include: reservationInclude,
      });
      if (!source) throw new NotFoundException('Reservation not found.');
      const prior = await tx.reservationChange.findUnique({
        where: { userId_requestId: { userId, requestId: input.requestId } },
        include: { replacementReservation: { include: reservationInclude } },
      });
      if (prior) {
        const replayTotal = [
          prior.replacementReservation,
          ...prior.replacementReservation.partyMembers,
        ].reduce((sum, member) => sum + (member.amountMinor ?? 0n), 0n);
        if (
          prior.originalReservationId !== source.id ||
          prior.replacementReservation.departureId !== input.departureId ||
          prior.replacementReservation.inventory.missionClass.travelClass.slug !== input.travelClass ||
          !matchesPositions(prior.replacementReservation, input.positions) ||
          replayTotal.toString() !== input.expectedPriceMinor
        ) {
          throw new ConflictException('This rescheduling request key was already used.');
        }
        return reservation(prior.replacementReservation, now);
      }
      const sourceIds = [source.id, ...source.partyMembers.map((person) => person.id)];
      for (const id of [...sourceIds].sort()) {
        await tx.$queryRaw`SELECT id FROM reservations WHERE id=${id}::uuid FOR UPDATE`;
      }
      await tx.$queryRaw`
        SELECT i."departureId" FROM departure_class_inventory i
        WHERE i."departureId"=${input.departureId}::uuid
        FOR UPDATE
      `;
      const quote = await this.rescheduleQuoteIn(tx, userId, reference, input, now);
      if (quote.newTotalMinor.toString() !== input.expectedPriceMinor) {
        throw new ConflictException('The rescheduling quote changed. Review the updated amount.');
      }
      const existingPasses = await tx.boardingPass.findMany({
        where: { reservationId: { in: sourceIds } },
        select: { reservationId: true, state: true },
      });
      if (existingPasses.some((pass) => pass.state === 'BOARDED')) {
        throw new ConflictException('A boarded reservation cannot be rescheduled.');
      }

      const transferableSessions = await tx.enrolment.findMany({
        where: {
          reservationId: { in: sourceIds },
          state: 'SCHEDULED',
          session: {
            cancelled: false,
            starts: { gt: now },
            ends: { lte: quote.target.departure.departureAt },
          },
        },
        include: { session: true },
      });
      const required = await tx.trainingRequirement.findMany({
        where: { missionId: quote.target.departure.missionId },
        select: { code: true, mandatory: true, programme: { select: { prerequisite: true } } },
      });
      const mandatoryRequirements = new Map(
        required.filter((requirement) => requirement.mandatory)
          .map((requirement) => [requirement.code, requirement.programme.prerequisite]),
      );
      const completedBookings = await tx.enrolment.findMany({
        where: {
          reservationId: { in: sourceIds },
          state: 'COMPLETED',
          session: { ends: { lte: now }, cancelled: false },
        },
        select: {
          reservationId: true,
          session: { select: { code: true } },
        },
      });
      const completedCodes = new Map<string, Set<string>>();
      for (const booking of completedBookings) {
        const codes = completedCodes.get(booking.reservationId) ?? new Set<string>();
        codes.add(booking.session.code);
        completedCodes.set(booking.reservationId, codes);
      }
      const eligibleTraining = (booking: (typeof transferableSessions)[number]) => {
        const prerequisite = mandatoryRequirements.get(booking.session.code);
        return prerequisite !== undefined &&
          (!prerequisite ||
            completedCodes.get(booking.reservationId)?.has(prerequisite) === true);
      };

      await this.transition(tx, source.id, 'CANCELLED', now);
      const invalidated = await tx.boardingPass.updateManyAndReturn({
        where: { reservationId: { in: sourceIds }, state: 'ISSUED' },
        data: { state: 'INVALIDATED', invalidatedAt: now },
        select: { reservationId: true },
      });
      if (invalidated.length) {
        await tx.boardingEvent.createMany({
          data: invalidated.map(({ reservationId }) => ({
            reservationId, actorId: userId, action: 'INVALIDATED' as const, occurredAt: now,
          })),
        });
      }
      const checkIns = await tx.passengerCheckIn.findMany({
        where: { reservationId: { in: sourceIds } },
        select: { reservationId: true },
      });
      if (checkIns.length) {
        await tx.checkInEvent.createMany({
          data: checkIns.map(({ reservationId }) => ({
            reservationId, actorId: userId, action: 'RESCHEDULED', occurredAt: now,
          })),
        });
      }
      const hospitality = await tx.hospitalityRequest.updateManyAndReturn({
        where: { reservationId: { in: sourceIds }, status: { in: ['REQUESTED', 'ACCEPTED'] } },
        data: { status: 'CANCELLED', updatedAt: now },
        select: { id: true },
      });
      if (hospitality.length) {
        await tx.hospitalityEvent.createMany({
          data: hospitality.map(({ id }) => ({
            hospitalityRequestId: id, actorId: userId, status: 'CANCELLED' as const, occurredAt: now,
          })),
        });
      }
      await tx.cancellationRecord.create({
        data: {
          reservationId: source.id,
          userId,
          requestId: input.requestId,
          reason: 'Passenger rescheduled reservation.',
          refundAmountMinor: quote.refundMinor,
          refundCapMinor: quote.refundMinor,
          cancelledAt: now,
        },
      });
      let refundRemaining = quote.refundMinor;
      for (const payment of quote.payments) {
        if (refundRemaining <= 0n) break;
        const available = quote.availableByPayment.get(payment.id) ?? 0n;
        const amountMinor = available < refundRemaining ? available : refundRemaining;
        if (amountMinor <= 0n) continue;
        await this.refunds.issue(tx, userId, {
          paymentAttemptId: payment.id,
          reservationId: source.id,
          requestId: randomUUID(),
          amountMinor: amountMinor.toString(),
          reason: 'Rescheduling price adjustment.',
        });
        refundRemaining -= amountMinor;
      }

      const expiresAt = new Date(Math.min(now.getTime() + 60_000, quote.target.departure.departureAt.getTime()));
      const references = quote.travelers.map(() => 'ORV-' + randomBytes(12).toString('hex').toUpperCase());
      const replacementId = randomUUID();
      const shared = {
        userId,
        departureId: quote.target.departureId,
        travelClassId: quote.target.travelClassId,
        classCapacity: quote.target.capacity,
        status: 'CONFIRMED' as const,
        createdAt: now,
        expiresAt,
        confirmedAt: now,
        amountMinor: quote.target.priceMinor,
        currency: quote.target.departure.currency,
      };
      const replacement = await tx.reservation.create({
        data: {
          ...shared,
          id: replacementId,
          requestId: input.requestId,
          position: input.positions[0],
          reference: references[0],
          travelerName: quote.travelers[0].travelerName,
          events: { create: { status: 'CONFIRMED', occurredAt: now } },
        },
        select: { id: true },
      });
      const replacementMembers: { id: string; position: number }[] = [];
      for (let index = 1; index < quote.travelers.length; index += 1) {
        const memberId = randomUUID();
        replacementMembers.push({ id: memberId, position: input.positions[index] });
        await tx.reservation.create({
          data: {
            ...shared,
            id: memberId,
            requestId: randomUUID(),
            position: input.positions[index],
            reference: references[index],
            travelerName: quote.travelers[index].travelerName,
            partyLeaderId: replacement.id,
            events: { create: { status: 'CONFIRMED', occurredAt: now } },
          },
        });
      }
      await tx.reservationChange.create({
        data: {
          userId,
          requestId: input.requestId,
          originalReservationId: source.id,
          replacementReservationId: replacement.id,
          priceDifferenceMinor: quote.priceDifferenceMinor,
          transferredCreditMinor: quote.creditAppliedMinor,
        },
      });
      if (quote.additionalPaymentMinor > 0n) {
        await tx.paymentPlan.create({
          data: {
            reservationId: replacement.id,
            total: quote.additionalPaymentMinor,
            parts: 1,
            currency: quote.target.departure.currency,
            createdAt: now,
            dues: {
              create: {
                sequence: 1,
                amount: quote.additionalPaymentMinor,
                dueAt: quote.target.departure.departureAt,
              },
            },
          },
        });
      }

      const sessionIds = [...new Set(transferableSessions
        .filter(eligibleTraining)
        .map((booking) => booking.sessionId))].sort();
      for (const sessionId of sessionIds) {
        await tx.$queryRaw`SELECT id FROM "TrainingSession" WHERE id=${sessionId}::uuid FOR UPDATE`;
        const session = transferableSessions.find((booking) => booking.sessionId === sessionId)!.session;
        const count = await tx.enrolment.count({ where: { sessionId, state: { not: 'CANCELLED' } } });
        const eligibleBookings = transferableSessions.filter((booking) =>
          booking.sessionId === sessionId && eligibleTraining(booking));
        const available = Math.max(0, session.capacity - count);
        for (const booking of eligibleBookings.slice(0, available)) {
          const memberIndex = sourceIds.indexOf(booking.reservationId);
          const targetId = memberIndex === 0 ? replacement.id : replacementMembers[memberIndex - 1]?.id;
          if (!targetId) continue;
          const bookingId = randomUUID();
          await tx.enrolment.create({
            data: {
              id: bookingId,
              reservationId: targetId,
              sessionId,
              state: 'SCHEDULED',
              events: { create: { actorId: userId, state: 'SCHEDULED' } },
            },
          });
        }
      }
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'reservation-rescheduled:' + replacement.id,
        category: 'RESCHEDULING',
        title: 'Journey rescheduled',
        body: 'Your entire travel party has a replacement reservation. Review its updated itinerary, training, and billing details.',
        href: '/dashboard?panel=journeys',
      });
      const result = await tx.reservation.findUniqueOrThrow({
        where: { id: replacement.id },
        include: reservationInclude,
      });
      return {
        ...reservation(result, now),
        rescheduledFrom: source.reference,
        priceDifferenceMinor: quote.priceDifferenceMinor.toString(),
        transferredCreditMinor: quote.creditAppliedMinor.toString(),
        additionalPaymentMinor: quote.additionalPaymentMinor.toString(),
        refundMinor: quote.refundMinor.toString(),
      };
    });
  }

  async list(userId?: string) {
    this.enabled();
    const now = new Date();
    const rows = await this.prisma.reservation.findMany({
      where: { userId, partyLeaderId: null, status: 'CONFIRMED' }, orderBy: [{ inventory: { departure: { departureAt: 'asc' } } }, { id: 'asc' }],
      take: 100, include: reservationInclude,
    });
    return { items: rows.map(row => reservation(row, now)) };
  }

  async detail(reference: string, userId?: string) {
    this.enabled();
    const row = await this.prisma.reservation.findUnique({
      where: { reference, userId, partyLeaderId: null, status: 'CONFIRMED' }, include: reservationInclude,
    });
    if (!row) throw new NotFoundException('Reservation not found.');
    return reservation(row, new Date());
  }
}
