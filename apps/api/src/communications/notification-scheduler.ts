import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CommunicationsService } from './communications.service.js';

@Injectable()
export class NotificationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly communications: CommunicationsService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.remind(), 15 * 60_000);
    this.timer.unref();
    void this.remind();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async remind() {
    if (this.running || process.env.NODE_ENV === 'test') return;
    this.running = true;
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() + 72 * 60 * 60_000);
      const dues = await this.prisma.paymentDue.findMany({
        where: {
          dueAt: { gt: now, lte: cutoff },
          attempts: { none: { outcome: 'SUCCEEDED' } },
          plan: {
            reservation: {
              status: 'CONFIRMED',
              cancelledAt: null,
              partyLeaderId: null,
            },
          },
        },
        select: {
          reservationId: true,
          sequence: true,
          dueAt: true,
          plan: {
            select: {
              reservation: {
                select: { userId: true, reference: true },
              },
            },
          },
        },
      });
      for (const due of dues) {
        await this.prisma.$transaction((tx) => this.communications.notify(tx, {
          userId: due.plan.reservation.userId,
          dedupeKey: `instalment-reminder:${due.reservationId}:${due.sequence}:${due.dueAt.toISOString()}`,
          category: 'PAYMENT',
          title: 'Upcoming simulated instalment',
          body: `Payment ${due.sequence} for reservation ${due.plan.reservation.reference ?? due.reservationId} is due ${due.dueAt.toISOString()}. Review Billing for the current amount.`,
          href: '/dashboard?panel=billing',
        }));
      }
    } catch {
      this.logger.warn('Instalment reminder scan failed; the next scheduled scan will retry.');
    } finally {
      this.running = false;
    }
  }
}