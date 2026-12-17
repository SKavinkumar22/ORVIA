import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';

type OutboxMessage = {
  id: string;
  userId: string;
  category: string;
  payload: { title?: string; body?: string; href?: string | null };
  attempts: number;
};

function localMailpitConfig() {
  const port = Number(process.env.SMTP_PORT);
  return process.env.NODE_ENV === 'development' &&
    process.env.ORVIA_SMTP_MODE === 'mailpit' &&
    process.env.SMTP_HOST === '127.0.0.1' &&
    port === 1025 &&
    Boolean(process.env.SMTP_FROM);
}

@Injectable()
export class OutboxWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxWorker.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (!localMailpitConfig()) return;
    this.timer = setInterval(() => void this.drain(), 5_000);
    this.timer.unref();
    void this.drain();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async claim() {
    return this.prisma.$transaction(async (tx) => {
      const [message] = await tx.$queryRaw<OutboxMessage[]>`
        WITH candidate AS (
          SELECT id FROM communication_outbox
          WHERE state IN ('PENDING', 'FAILED', 'PROCESSING')
            AND "availableAt" <= clock_timestamp()
            AND (attempts < 5 OR state = 'PROCESSING')
          ORDER BY "createdAt", id
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        UPDATE communication_outbox o
        SET state = 'PROCESSING', attempts = attempts + 1,
            "availableAt" = clock_timestamp() + interval '60 seconds'
        FROM candidate c
        WHERE o.id = c.id
        RETURNING o.id, o."userId", o.category, o.payload, o.attempts
      `;
      return message;
    });
  }

  private async mark(
    id: string,
    state: 'SENT' | 'PENDING' | 'FAILED' | 'SUPPRESSED',
    details: { deliveredAt?: Date; availableAt?: Date; lastError?: string | null },
  ) {
    await this.prisma.communicationOutbox.updateMany({
      where: { id, state: 'PROCESSING' },
      data: { state, ...details },
    });
  }

  private async deliver(message: OutboxMessage) {
    if (message.attempts > 5) {
      await this.mark(message.id, 'FAILED', {
        lastError: 'Delivery lease expired after the retry limit.',
      });
      return;
    }
    try {
      const destination = await this.prisma.user.findUnique({
        where: { id: message.userId },
        select: {
          email: true,
          emailPreference: {
            select: { transactionalEmail: true, announcementEmail: true },
          },
        },
      });
      const enabled = message.category === 'ANNOUNCEMENT'
        ? destination?.emailPreference?.announcementEmail ?? false
        : destination?.emailPreference?.transactionalEmail ?? true;
      if (!destination?.email || !enabled) {
        await this.mark(message.id, 'SUPPRESSED', {
          lastError: 'Suppressed by current account communication preference.',
        });
        return;
      }

      const transport = nodemailer.createTransport({
        host: '127.0.0.1',
        port: 1025,
        secure: false,
        connectionTimeout: 3000,
        greetingTimeout: 3000,
        socketTimeout: 5000,
      });
      try {
        const title = message.payload.title ?? 'ORVIA passenger update';
        const body = message.payload.body ?? 'There is a new update in your passenger workspace.';
        const href = message.payload.href
          ? new URL(message.payload.href, process.env.FRONTEND_URL ?? 'http://localhost:5173').toString()
          : undefined;
        await transport.sendMail({
          from: process.env.SMTP_FROM,
          to: destination.email,
          messageId: '<' + message.id + '@orvia.local>',
          subject: 'ORVIA | ' + title,
          text: [
            'ORVIA — passenger simulation update',
            '',
            body,
            ...(href ? ['', 'Open your passenger workspace: ' + href] : []),
            '',
            'This is a fictional travel simulation. No real payment or service has been performed.',
          ].join('\n'),
        });
      } finally {
        transport.close();
      }
      await this.mark(message.id, 'SENT', { deliveredAt: new Date(), lastError: null });
    } catch {
      const terminal = message.attempts >= 5;
      const delay = Math.min(60_000 * 2 ** Math.max(0, message.attempts - 1), 3_600_000);
      await this.mark(message.id, terminal ? 'FAILED' : 'PENDING', {
        availableAt: new Date(Date.now() + delay),
        lastError: 'Mailpit delivery failed; retry scheduled when permitted.',
      });
      this.logger.warn('Outbox delivery failed; no credentials or message contents were logged.');
    }
  }

  private async drain() {
    if (this.running || !localMailpitConfig()) return;
    this.running = true;
    try {
      for (let count = 0; count < 10; count += 1) {
        const message = await this.claim();
        if (!message) break;
        await this.deliver(message);
      }
    } catch {
      this.logger.warn('Outbox polling failed; the next scheduled poll will retry.');
    } finally {
      this.running = false;
    }
  }
}