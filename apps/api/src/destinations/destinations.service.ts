import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateDestinationDto, DestinationQueryDto, UpdateDestinationDto } from './destination.dto.js';

@Injectable()
export class DestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: DestinationQueryDto, includeHidden = false) {
    const q = query.q?.trim();
    const where: Prisma.DestinationWhereInput = {
      passengerVisible: includeHidden ? undefined : true,
      category: query.category,
      status: query.status,
      featured: query.featured === undefined ? undefined : query.featured === 'true',
      OR: q ? [
        { name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ] : undefined,
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.destination.findMany({
        where,
        orderBy: [{ featured: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.destination.count({ where }),
    ], { isolationLevel: 'RepeatableRead' });

    return { items, total, page: query.page, limit: query.limit };
  }

  async detail(slug: string, includeHidden = false) {
    const destination = await this.prisma.destination.findUnique({
      where: { slug, passengerVisible: includeHidden ? undefined : true },
    });
    if (!destination) throw new NotFoundException('Destination not found.');
    return destination;
  }

  async create(actorId: string, data: CreateDestinationDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const destination = await tx.destination.create({ data });
        await tx.missionCatalogAudit.create({
          data: {
            actorId,
            action: 'DESTINATION_CREATED',
            subject: destination.slug,
            changes: { fields: Object.keys(data).sort() },
          },
        });
        return destination;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Destination slug already exists.');
      }
      throw error;
    }
  }

  async update(actorId: string, slug: string, data: UpdateDestinationDto) {
    if (data.featured === undefined && data.status === undefined) {
      throw new BadRequestException('Provide a destination status or featured flag.');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const destination = await tx.destination.update({ where: { slug }, data });
        await tx.missionCatalogAudit.create({
          data: {
            actorId,
            action: 'DESTINATION_UPDATED',
            subject: slug,
            changes: {
              fields: Object.keys(data).sort(),
              ...(data.status !== undefined
                ? { status: data.status }
                : {}),
              ...(data.featured !== undefined
                ? { featured: data.featured }
                : {}),
            },
          },
        });
        return destination;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Destination not found.');
      }
      throw error;
    }
  }
}
