import { randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException, GoneException, Injectable, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ConfirmReservationDto, CreateHoldDto } from './reservation.dto.js';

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
  partyMembers: { orderBy: { position: 'asc' } },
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
  return {
    ...detail, id: row.id, reference: row.reference, position: row.position,
    accommodation: 'C' + detail.travelClass.rank + '-' + String(row.position).padStart(2, '0'),
    passengerCount: travelers.length, travelers,
    status: row.cancelledAt ? 'CANCELLED' : row.status === 'HELD' && row.expiresAt <= now ? 'EXPIRED' : row.status,
    serverTime: now, expiresAt: row.expiresAt, confirmedAt: row.confirmedAt,
    cancelledAt: row.cancelledAt,
    canCancel: row.status === 'CONFIRMED' && !row.cancelledAt && row.inventory.departure.departureAt > now,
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
  constructor(private readonly prisma: PrismaService) {}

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
      const confirmed = await tx.reservation.findUniqueOrThrow({ where: { id }, include: reservationInclude });
      return reservation(confirmed, checkedAt);
    });
    if (!result) throw new GoneException('The accommodation hold is no longer active.');
    return result;
  }

  cancel(userId: string, reference: string) {
    return this.write(async (tx, now) => {
      const row = await tx.reservation.findUnique({
        where: { reference, userId, partyLeaderId: null, status: 'CONFIRMED' }, include: reservationInclude,
      });
      if (!row) throw new NotFoundException('Reservation not found.');
      if (row.cancelledAt) return reservation(row, now);
      if (process.env.ORVIA_SANDBOX_PAYMENTS === 'true' && await tx.paymentAttempt.findFirst({
        where: { reservationId: row.id, outcome: 'SUCCEEDED' },
      })) throw new ConflictException('This trip has sandbox payments. Cancellation requires refund support, which is not yet available.');
      if (row.inventory.departure.departureAt <= now) throw new ConflictException('Cancellation is available before departure.');
      await this.transition(tx, row.id, 'CANCELLED', now);
      return reservation(await tx.reservation.findUniqueOrThrow({ where: { id: row.id }, include: reservationInclude }), now);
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
