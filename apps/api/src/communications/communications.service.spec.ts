import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../generated/prisma/client.js';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CommunicationsService } from './communications.service.js';

describe('communications service', () => {
  it('deduplicates user notifications and transactionally enqueues opted-in email', async () => {
    const notificationUpsert = vi.fn().mockResolvedValue({ id: 'notice-1' });
    const outboxUpsert = vi.fn().mockResolvedValue({});
    const tx = {
      notification: { upsert: notificationUpsert },
      emailPreference: { findUnique: vi.fn().mockResolvedValue(null) },
      communicationOutbox: { upsert: outboxUpsert },
    } as unknown as Prisma.TransactionClient;
    const service = new CommunicationsService({} as PrismaService);

    const result = await service.notify(tx, {
      userId: 'owner-a',
      dedupeKey: 'payment:attempt-1',
      category: 'PAYMENT',
      title: 'Payment confirmed',
      body: 'Simulation only.',
    });

    expect(result.id).toBe('notice-1');
    expect(notificationUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_dedupeKey: { userId: 'owner-a', dedupeKey: 'payment:attempt-1' } },
    }));
    expect(outboxUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { dedupeKey: 'owner-a:payment:attempt-1' },
    }));
  });

  it('does not enqueue optional announcements when the preference is absent', async () => {
    const outboxUpsert = vi.fn();
    const tx = {
      notification: { upsert: vi.fn().mockResolvedValue({ id: 'notice-2' }) },
      emailPreference: { findUnique: vi.fn().mockResolvedValue(null) },
      communicationOutbox: { upsert: outboxUpsert },
    } as unknown as Prisma.TransactionClient;
    const service = new CommunicationsService({} as PrismaService);

    await service.notify(tx, {
      userId: 'owner-a',
      dedupeKey: 'announcement:launch',
      category: 'ANNOUNCEMENT',
      title: 'Passenger update',
      body: 'Simulation notice.',
    });

    expect(outboxUpsert).not.toHaveBeenCalled();
  });

  it('does not allow marking another passenger notification as read', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const prisma = {
      notification: {
        updateMany,
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;
    const service = new CommunicationsService(prisma);

    await expect(service.markRead('owner-a', 'notice-owned-by-b')).rejects.toBeInstanceOf(NotFoundException);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'notice-owned-by-b', userId: 'owner-a', readAt: null },
      data: expect.objectContaining({ readAt: expect.any(Date) }),
    });
  });
});