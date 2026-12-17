import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DepartureDto,
  MissionDto,
  SpacecraftDto,
  TravelClassDto,
} from './mission.dto.js';

@Injectable()
export class MissionAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async catalogue(slug: string) {
    const mission = await this.prisma.mission.findUnique({
      where: { slug },
      select: {
        slug: true,
        name: true,
        description: true,
        status: true,
        destination: { select: { slug: true } },
        spacecraft: { select: { slug: true } },
        itinerary: { select: { title: true, detail: true }, orderBy: { position: 'asc' } },
        requirements: { select: { code: true, detail: true }, orderBy: { code: 'asc' } },
        classes: {
          select: { accommodation: true, travelClass: { select: { slug: true } } },
          orderBy: { travelClass: { rank: 'asc' } },
        },
      },
    });
    if (!mission) throw new NotFoundException('Mission not found.');
    return mission;
  }

  async departures(slug: string) {
    const mission = await this.prisma.mission.findUnique({
      where: { slug },
      select: {
        id: true,
        departures: {
          orderBy: [{ departureAt: 'asc' }, { id: 'asc' }],
          take: 100,
          select: {
            id: true,
            departureAt: true,
            durationMinutes: true,
            status: true,
            currency: true,
            requirements: { select: { code: true, detail: true }, orderBy: { code: 'asc' } },
            inventory: {
              select: {
                capacity: true,
                priceMinor: true,
                missionClass: { select: { travelClass: { select: { slug: true } } } },
              },
              orderBy: { missionClass: { travelClass: { rank: 'asc' } } },
            },
          },
        },
      },
    });
    if (!mission) throw new NotFoundException('Mission not found.');
    return mission.departures.map(({ inventory, ...departure }) => ({
      ...departure,
      inventory: inventory.map((row) => ({
        travelClass: row.missionClass.travelClass.slug,
        capacity: row.capacity,
        priceMinor: row.priceMinor.toString(),
      })),
    }));
  }

  private async audit<T>(
    actorId: string,
    action: string,
    subject: string,
    changes: Prisma.InputJsonValue,
    mutate: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const result = await mutate(tx);
          await tx.missionCatalogAudit.create({
            data: { actorId, action, subject, changes },
          });
          return result;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2003', 'P2004', 'P2034'].includes(error.code)
      ) {
        throw new ConflictException(
          'Catalog change conflicts with current records. Review the related records before retrying.',
        );
      }
      throw error;
    }
  }

  spacecraft(actor: string, slug: string, dto: SpacecraftDto) {
    const { specifications, facilities, ...fields } = dto;
    return this.audit(
      actor,
      'SPACECRAFT_SAVED',
      slug,
      {
        ...fields,
        specifications: [...specifications],
        facilities: [...facilities],
      } as unknown as Prisma.InputJsonValue,
      (tx) =>
        tx.spacecraft.upsert({
          where: { slug },
          create: {
            slug,
            ...fields,
            facilities: { create: facilities },
            specifications: { create: specifications },
          },
          update: {
            ...fields,
            facilities: { deleteMany: {}, create: facilities },
            specifications: { deleteMany: {}, create: specifications },
          },
          select: { slug: true },
        }),
    );
  }

  travelClass(actor: string, slug: string, dto: TravelClassDto) {
    const { name, rank, accommodation, privacy, observation, hospitality, concierge, storage } = dto;
    const fields = { name, rank, accommodation, privacy, observation, hospitality, concierge, storage };
    return this.audit(actor, 'TRAVEL_CLASS_SAVED', slug, fields, (tx) =>
      tx.travelClass.upsert({
        where: { slug },
        create: { slug, ...fields },
        update: fields,
        select: { slug: true },
      }),
    );
  }

  mission(actor: string, slug: string, dto: MissionDto) {
    return this.audit(
      actor,
      'MISSION_SAVED',
      slug,
      dto as unknown as Prisma.InputJsonValue,
      async (tx) => {
        const destination = await tx.destination.findUnique({
          where: { slug: dto.destination },
          select: { id: true },
        });
        const spacecraft = await tx.spacecraft.findUnique({
          where: { slug: dto.spacecraft },
          select: { id: true },
        });
        if (!destination || !spacecraft)
          throw new BadRequestException(
            'Select an existing destination and spacecraft.',
          );
        const classRows = await tx.travelClass.findMany({
          where: { slug: { in: dto.classes.map((row) => row.travelClass) } },
          select: { id: true, slug: true },
        });
        const classIds = new Map(classRows.map((item) => [item.slug, item.id]));
        if (classRows.length !== dto.classes.length)
          throw new BadRequestException('Select existing travel classes.');

        const fields = {
          name: dto.name,
          description: dto.description,
          status: dto.status,
          destinationId: destination.id,
          spacecraftId: spacecraft.id,
        };
        const itinerary = dto.itinerary.map(({ title, detail }, index) => ({
          title,
          detail,
          position: index + 1,
        }));
        const saved = await tx.mission.upsert({
          where: { slug },
          create: {
            slug,
            ...fields,
            itinerary: { create: itinerary },
            requirements: { create: dto.requirements },
          },
          update: {
            ...fields,
            itinerary: { deleteMany: {}, create: itinerary },
            requirements: { deleteMany: {}, create: dto.requirements },
          },
          select: { id: true, slug: true },
        });

        await tx.missionClass.deleteMany({
          where: {
            missionId: saved.id,
            travelClassId: { notIn: classRows.map((row) => row.id) },
          },
        });
        for (const row of dto.classes) {
          const travelClassId = classIds.get(row.travelClass)!;
          const key = { missionId: saved.id, travelClassId };
          await tx.missionClass.upsert({
            where: { missionId_travelClassId: key },
            create: { ...key, accommodation: row.accommodation },
            update: { accommodation: row.accommodation },
          });
        }
        return { slug: saved.slug };
      },
    );
  }

  departure(
    actor: string,
    slug: string,
    dto: DepartureDto,
    departureId?: string,
  ) {
    return this.audit(
      actor,
      departureId ? 'DEPARTURE_UPDATED' : 'DEPARTURE_CREATED',
      departureId ? `${slug}/${departureId}` : `${slug}/${dto.departureAt}`,
      dto as unknown as Prisma.InputJsonValue,
      async (tx) => {
        const mission = await tx.mission.findUnique({
          where: { slug },
          select: {
            id: true,
            status: true,
            spacecraft: { select: { id: true, passengerCapacity: true } },
          },
        });
        if (!mission) throw new NotFoundException('Mission not found.');
        const departureAt = new Date(dto.departureAt);
        if (
          dto.status === 'SCHEDULED' &&
          (mission.status !== 'SIMULATION' ||
            departureAt.getTime() <= Date.now())
        ) {
          throw new BadRequestException(
            'Scheduled departures require a simulation mission and a future date.',
          );
        }
        const requestedCapacity = dto.inventory.reduce(
          (sum, item) => sum + item.capacity,
          0,
        );
        if (requestedCapacity > mission.spacecraft.passengerCapacity) {
          throw new BadRequestException(
            'Class capacity exceeds spacecraft capacity.',
          );
        }
        const classes = await tx.missionClass.findMany({
          where: {
            missionId: mission.id,
            travelClass: {
              slug: { in: dto.inventory.map((item) => item.travelClass) },
            },
          },
          select: {
            travelClassId: true,
            travelClass: { select: { slug: true } },
          },
        });
        if (classes.length !== dto.inventory.length)
          throw new BadRequestException(
            'A selected class is incompatible with the mission.',
          );
        const classIds = new Map(
          classes.map((item) => [item.travelClass.slug, item.travelClassId]),
        );

        const dateFields = {
          departureAt,
          arrivalAt: new Date(
            departureAt.getTime() + dto.durationMinutes * 60_000,
          ),
          durationMinutes: dto.durationMinutes,
          status: dto.status,
          currency: dto.currency,
        };
        let id: string;
        const existingCapacity = new Map<string, number>();
        if (departureId) {
          const parent = await tx.missionDeparture.findUnique({
            where: { id: departureId, missionId: mission.id },
            select: {
              inventory: { select: { travelClassId: true, capacity: true } },
            },
          });
          if (!parent)
            throw new NotFoundException(
              'Departure not found for this mission.',
            );
          const updated = await tx.missionDeparture.update({
            where: { id: departureId },
            data: {
              ...dateFields,
              requirements: { deleteMany: {}, create: dto.requirements },
            },
            select: { id: true },
          });
          id = updated.id;
          for (const item of parent.inventory)
            existingCapacity.set(item.travelClassId, item.capacity);
        } else {
          const created = await tx.missionDeparture.create({
            data: {
              ...dateFields,
              missionId: mission.id,
              spacecraftId: mission.spacecraft.id,
              passengerCapacity: mission.spacecraft.passengerCapacity,
              requirements: { create: dto.requirements },
            },
            select: { id: true },
          });
          id = created.id;
        }
        const allocations = dto.inventory.map((item) => ({
          travelClassId: classIds.get(item.travelClass)!,
          capacity: item.capacity,
          priceMinor: BigInt(item.priceMinor),
        }));
        if (!departureId) {
          await tx.departureClassInventory.createMany({
            data: allocations.map((item) => ({
              departureId: id,
              missionId: mission.id,
              ...item,
            })),
          });
          return { id };
        }
        await tx.departureClassInventory.deleteMany({
          where: {
            departureId: id,
            travelClassId: {
              notIn: allocations.map((item) => item.travelClassId),
            },
          },
        });
        const capacityDelta = (item: {
          travelClassId: string;
          capacity: number;
        }) => item.capacity - (existingCapacity.get(item.travelClassId) ?? 0);
        // Apply decreases first so a valid capacity redistribution never fails mid-update.
        allocations.sort(
          (first, second) => capacityDelta(first) - capacityDelta(second),
        );
        for (const { travelClassId, ...values } of allocations) {
          const key = { departureId: id, travelClassId };
          await tx.departureClassInventory.upsert({
            where: { departureId_travelClassId: key },
            create: { ...key, missionId: mission.id, ...values },
            update: values,
          });
        }
        return { id };
      },
    );
  }
}
