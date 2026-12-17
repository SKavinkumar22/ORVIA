import { Injectable, NotFoundException } from '@nestjs/common';
import type { NotificationCategory, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type NotificationInput = {
  userId: string;
  dedupeKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string;
};

@Injectable()
export class CommunicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(tx: Prisma.TransactionClient, input: NotificationInput) {
    const notification = await tx.notification.upsert({
      where: {
        userId_dedupeKey: {
          userId: input.userId,
          dedupeKey: input.dedupeKey,
        },
      },
      create: input,
      update: {},
    });
    const preference = await tx.emailPreference.findUnique({
      where: { userId: input.userId },
    });
    const emailEnabled =
      input.category === 'ANNOUNCEMENT'
        ? (preference?.announcementEmail ?? false)
        : (preference?.transactionalEmail ?? true);

    if (emailEnabled) {
      await tx.communicationOutbox.upsert({
        where: { dedupeKey: input.userId + ':' + input.dedupeKey },
        create: {
          userId: input.userId,
          dedupeKey: input.userId + ':' + input.dedupeKey,
          category: input.category,
          payload: {
            title: input.title,
            body: input.body,
            href: input.href ?? null,
          },
        },
        update: {},
      });
    }

    return notification;
  }

  async list(userId: string, page: number, limit: number) {
    const where = { userId };
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items, total, page, limit, unreadCount };
  }

  async unreadCount(userId: string) {
    return {
      count: await this.prisma.notification.count({
        where: { userId, readAt: null },
      }),
    };
  }

  async markRead(userId: string, id: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count) {
      const existing = await this.prisma.notification.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!existing) throw new NotFoundException('Notification unavailable.');
    }
    return { read: true };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async preferences(userId: string) {
    const preference = await this.prisma.emailPreference.findUnique({
      where: { userId },
    });
    return {
      transactionalEmail: preference?.transactionalEmail ?? true,
      announcementEmail: preference?.announcementEmail ?? false,
    };
  }

  async updatePreferences(
    userId: string,
    input: { transactionalEmail: boolean; announcementEmail: boolean },
  ) {
    const preference = await this.prisma.emailPreference.upsert({
      where: { userId },
      create: { userId, ...input },
      update: { ...input, updatedAt: new Date() },
    });
    return {
      transactionalEmail: preference.transactionalEmail,
      announcementEmail: preference.announcementEmail,
    };
  }

  async announce(
    userId: string,
    input: { requestId: string; title: string; body: string },
  ) {
    const passenger = await this.prisma.user.findFirst({
      where: { id: userId, role: 'CUSTOMER' },
      select: { id: true },
    });
    if (!passenger) throw new NotFoundException('Passenger unavailable.');
    return this.prisma.$transaction((tx) => this.notify(tx, {
      userId,
      dedupeKey: 'announcement:' + input.requestId,
      category: 'ANNOUNCEMENT',
      title: input.title.trim(),
      body: input.body.trim(),
    }));
  }
}