import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogQuery, DeparturesQuery, MissionQuery } from './mission.dto.js';

const spacecraft = {
  slug: true,
  name: true,
  category: true,
  description: true,
  passengerCapacity: true,
  crewCapacity: true,
} as const;

const travelClass = {
  slug: true,
  name: true,
  rank: true,
  accommodation: true,
  privacy: true,
  observation: true,
  hospitality: true,
  concierge: true,
  storage: true,
} as const;

const mission = {
  slug: true,
  name: true,
  description: true,
  status: true,
  destination: { select: { slug: true, name: true, category: true } },
  spacecraft: { select: spacecraft },
} as const;

const requirement = { code: true, detail: true } as const;
const departure = {
  id: true,
  departureAt: true,
  arrivalAt: true,
  durationMinutes: true,
  status: true,
  currency: true,
  requirements: { select: requirement, orderBy: { code: 'asc' } },
  inventory: {
    select: {
      capacity: true,
      priceMinor: true,
      missionClass: {
        select: { accommodation: true, travelClass: { select: travelClass } },
      },
    },
    orderBy: { missionClass: { travelClass: { rank: 'asc' } } },
  },
} satisfies Prisma.MissionDepartureSelect;

function dateRange(from?: string, to?: string) {
  if (from && to && from > to)
    throw new BadRequestException('From date must precede or equal to date.');
  const end = to ? new Date(to) : undefined;
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  return { gte: from ? new Date(from) : undefined, lt: end };
}

function search(query: CatalogQuery) {
  const q = query.q?.trim();
  return q
    ? {
        OR: [
          { name: { contains: q, mode: 'insensitive' as const } },
          { slug: { contains: q, mode: 'insensitive' as const } },
        ],
      }
    : {};
}

function pagination(query: { page: number; limit: number }) {
  return { skip: (query.page - 1) * query.limit, take: query.limit };
}

const direction = (sort: string) =>
  sort.startsWith('-') ? ('desc' as const) : ('asc' as const);
const readSnapshot = { isolationLevel: 'RepeatableRead' } as const;

function occupiedCount(now: Date) {
  return process.env.ORVIA_RESERVATIONS_ENABLED === 'true' ? {
    select: { reservations: { where: { cancelledAt: null, OR: [
      { status: 'CONFIRMED' as const }, { status: 'HELD' as const, expiresAt: { gt: now } },
    ] } } },
  } : undefined;
}

function departureAvailability(now: Date) {
  return { ...departure, inventory: {
    ...departure.inventory,
    select: { ...departure.inventory.select, _count: occupiedCount(now) },
  } } satisfies Prisma.MissionDepartureSelect;
}

@Injectable()
export class MissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async spacecraftList(query: CatalogQuery) {
    const where = search(query);
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.spacecraft.findMany({
          where,
          select: spacecraft,
          orderBy: [{ name: direction(query.sort) }, { slug: 'asc' }],
          ...pagination(query),
        }),
        this.prisma.spacecraft.count({ where }),
      ],
      readSnapshot,
    );
    return { items, total, page: query.page, limit: query.limit };
  }

  async spacecraftDetail(slug: string) {
    const craft = await this.prisma.spacecraft.findUnique({
      where: { slug },
      select: {
        ...spacecraft,
        specifications: {
          select: { label: true, detail: true },
          orderBy: { label: 'asc' },
        },
        facilities: {
          select: { label: true, detail: true },
          orderBy: { label: 'asc' },
        },
        missions: {
          where: { status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
          select: { slug: true, name: true, destination: mission.destination },
          orderBy: { name: 'asc' },
        },
      },
    });
    if (!craft) throw new NotFoundException('Spacecraft not found.');
    return craft;
  }

  async list(query: MissionQuery, includeHidden = false) {
    const now = new Date();
    const matchingClass = query.travelClass
      ? {
          inventory: {
            some: {
              capacity: { gt: 0 },
              missionClass: { travelClass: { slug: query.travelClass } },
            },
          },
        }
      : {};
    const departureAt = dateRange(query.from, query.to);
    const where: Prisma.MissionWhereInput = {
      ...search(query),
      status: query.status ?? (includeHidden ? undefined : { not: 'ARCHIVED' }),
      destination: { slug: query.destination, passengerVisible: includeHidden ? undefined : true },
      spacecraft: query.spacecraft ? { slug: query.spacecraft } : undefined,
      classes: query.travelClass
        ? { some: { travelClass: { slug: query.travelClass } } }
        : undefined,
      departures:
        query.from || query.to || query.departureStatus
          ? {
              some: {
                departureAt,
                status: query.departureStatus,
                ...matchingClass,
              },
            }
          : undefined,
    };
    const priceOptions = query.travelClass
      ? {
          capacity: { gt: 0 },
          missionClass: { travelClass: { slug: query.travelClass } },
        }
      : { capacity: { gt: 0 } };
    const [records, total] = await this.prisma.$transaction(
      [
        this.prisma.mission.findMany({
          ...pagination(query),
          where,
          orderBy: [{ name: direction(query.sort) }, { slug: 'asc' }],
          select: {
            ...mission,
            departures: {
              where: {
                status: 'SCHEDULED',
                departureAt: {
                  ...departureAt,
                  gte: new Date(
                    Math.max(now.getTime(), departureAt.gte?.getTime() ?? 0),
                  ),
                },
                inventory: { some: priceOptions },
              },
              orderBy: { departureAt: 'asc' },
              select: {
                id: true,
                departureAt: true,
                durationMinutes: true,
                currency: true,
                inventory: {
                  where: priceOptions,
                  orderBy: { priceMinor: 'asc' },
                  select: { priceMinor: true, capacity: true, _count: occupiedCount(now) },
                },
              },
            },
          },
        }),
        this.prisma.mission.count({ where }),
      ],
      readSnapshot,
    );
    const items = records.map(({ departures, ...item }) => {
      const next =
        item.status === 'SIMULATION' &&
        (!query.departureStatus || query.departureStatus === 'SCHEDULED')
          ? departures.flatMap(row => {
              const price = row.inventory.find(entry => entry.capacity > (entry._count?.reservations ?? 0));
              return price ? [{ ...row, price }] : [];
            })[0]
          : undefined;
      return {
        ...item,
        nextDeparture: next
          ? {
              id: next.id,
              departureAt: next.departureAt,
              durationMinutes: next.durationMinutes,
              startingPrice: {
                currency: next.currency,
                priceMinor: next.price.priceMinor.toString(),
              },
            }
          : null,
      };
    });
    return { items, total, page: query.page, limit: query.limit };
  }

  async detail(slug: string) {
    const item = await this.prisma.mission.findUnique({
      where: { slug, status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
      select: {
        ...mission,
        requirements: { select: requirement, orderBy: { code: 'asc' } },
      },
    });
    if (!item) throw new NotFoundException('Mission not found.');
    return item;
  }

  async departures(slug: string, query: DeparturesQuery) {
    const checkedAt = new Date();
    const where: Prisma.MissionDepartureWhereInput = {
      id: query.departureId,
      mission: { slug, status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
      departureAt: dateRange(query.from, query.to),
      status: query.status,
    };
    const [parent, rows, total] = await this.prisma.$transaction(
      [
        this.prisma.mission.findUnique({
          where: { slug, status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
          select: { status: true },
        }),
        this.prisma.missionDeparture.findMany({
          where,
          ...pagination(query),
          orderBy: [{ departureAt: direction(query.sort) }, { id: 'asc' }],
          select: departureAvailability(checkedAt),
        }),
        this.prisma.missionDeparture.count({ where }),
      ],
      readSnapshot,
    );
    if (!parent) throw new NotFoundException('Mission not found.');
    const now = checkedAt.getTime();
    const items = rows.map(({ inventory, ...row }) => {
      const open =
        parent.status === 'SIMULATION' &&
        row.status === 'SCHEDULED' &&
        row.departureAt.getTime() > now;
      const classes = inventory.map(
        ({ missionClass, capacity, priceMinor, _count }) => ({
          ...missionClass.travelClass,
          accommodation: missionClass.accommodation,
          capacity,
          available: open ? capacity - (_count?.reservations ?? 0) : 0,
          priceMinor: priceMinor.toString(),
        }),
      );
      return {
        ...row,
        available: classes.some((item) => item.available > 0),
        classes,
      };
    });
    return { items, total, page: query.page, limit: query.limit };
  }

  async classes(slug: string, departureId?: string) {
    const now = new Date();
    const item = await this.prisma.mission.findUnique({
      where: { slug, status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
      select: {
        status: true,
        classes: {
          orderBy: { travelClass: { rank: 'asc' } },
          select: { accommodation: true, travelClass: { select: travelClass } },
        },
        departures: {
          where: { id: departureId },
          take: departureId ? 1 : 0,
          select: departureAvailability(now),
        },
      },
    });
    if (!item) throw new NotFoundException('Mission not found.');
    if (!departureId)
      return item.classes.map((row) => ({
        ...row.travelClass,
        accommodation: row.accommodation,
      }));
    const row = item.departures[0];
    if (!row)
      throw new NotFoundException('Departure not found for this mission.');
    const open =
      item.status === 'SIMULATION' &&
      row.status === 'SCHEDULED' &&
      row.departureAt > now;
    return row.inventory.map((entry) => ({
      ...entry.missionClass.travelClass,
      accommodation: entry.missionClass.accommodation,
      currency: row.currency,
      priceMinor: entry.priceMinor.toString(),
      capacity: entry.capacity,
      available: open ? entry.capacity - (entry._count?.reservations ?? 0) : 0,
    }));
  }

  async itinerary(slug: string) {
    const item = await this.prisma.mission.findUnique({
      where: { slug, status: { not: 'ARCHIVED' }, destination: { passengerVisible: true } },
      select: {
        itinerary: {
          orderBy: { position: 'asc' },
          select: { position: true, title: true, detail: true },
        },
      },
    });
    if (!item) throw new NotFoundException('Mission not found.');
    return item.itinerary;
  }

  async travelClasses(query: CatalogQuery) {
    const where = search(query);
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.travelClass.findMany({
          where,
          select: travelClass,
          ...pagination(query),
          orderBy: [{ name: direction(query.sort) }, { slug: 'asc' }],
        }),
        this.prisma.travelClass.count({ where }),
      ],
      readSnapshot,
    );
    return { items, total, page: query.page, limit: query.limit };
  }
}
