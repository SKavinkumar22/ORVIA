import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CommunicationsService } from '../src/communications/communications.service.js';
import { OutboxWorker } from '../src/communications/outbox.worker.js';

const database = process.env.ORVIA_PHASE13_TEST_DB;

describe.skipIf(!database)('Phase 13 isolated Mailpit delivery', () => {
  let app: INestApplication;
  let db: PrismaService;
  let communications: CommunicationsService;
  let worker: OutboxWorker;
  let userId: string;
  const run = randomUUID();

  beforeAll(async () => {
    const target = new URL(database!);
    if (
      !['postgres:', 'postgresql:'].includes(target.protocol) ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '55440' ||
      target.pathname !== '/orvia_phase13_verify' ||
      target.username !== 'orvia_verify' ||
      [...target.searchParams].some(
        ([key, value]) => key !== 'schema' || value !== 'public',
      )
    ) throw new Error('Unsafe database target');

    vi.stubEnv('DATABASE_URL', target.href);
    vi.stubEnv('ORVIA_SMTP_MODE', '');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('ORVIA_AI_CHAT_COMPLETIONS_URL', '');
    vi.stubEnv('ORVIA_AI_API_KEY', '');
    vi.stubEnv('ORVIA_AI_MODEL', '');

    app = (await Test.createTestingModule({
      imports: [AppModule],
    }).compile()).createNestApplication();

    await app.init();
    db = app.get(PrismaService);
    communications = app.get(CommunicationsService);
    worker = app.get(OutboxWorker);

    const [identity] = await db.$queryRaw<{
      database: string;
      role: string;
      privileged: boolean;
    }[]>`
      SELECT current_database() AS database,
             current_user AS role,
             (rolsuper OR rolcreatedb OR rolcreaterole) AS privileged
      FROM pg_roles WHERE rolname = current_user
    `;

    expect(identity).toEqual({
      database: 'orvia_phase13_verify',
      role: 'orvia_verify',
      privileged: false,
    });

    const user = await db.user.create({
      data: {
        firstName: 'Mailpit',
        lastName: 'Verification',
        email: 'phase13-mailpit-' + run + '@example.test',
        passwordHash: 'isolated-test-fixture-not-a-real-password-hash',
        role: 'CUSTOMER',
        emailVerifiedAt: new Date(),
      },
    });
    userId = user.id;

    vi.stubEnv('SMTP_FROM', 'orvia-verification@example.test');
    vi.stubEnv('FRONTEND_URL', 'http://localhost:5179');
  }, 60000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  });

  async function enqueue(key: string) {
    const input = {
      userId,
      dedupeKey: run + ':' + key,
      category: 'RESERVATION' as const,
      title: 'G2C-' + run + '-' + key,
      body: 'Isolated ORVIA notification verification.',
      href: '/dashboard?panel=journeys',
    };

    await db.$transaction(tx => communications.notify(tx, input));

    return input;
  }

  async function deliverOne(key: string, attempts = 1) {
    const row = await db.communicationOutbox.findUniqueOrThrow({
      where: { dedupeKey: userId + ':' + run + ':' + key },
    });

    expect(row.userId).toBe(userId);

    await db.communicationOutbox.update({
      where: { id: row.id },
      data: { state: 'PROCESSING', attempts },
    });

    // Invoke actual delivery logic for this synthetic row only.
    await worker['deliver']({
      id: row.id,
      userId,
      category: row.category,
      payload: row.payload as {
        title?: string;
        body?: string;
        href?: string | null;
      },
      attempts,
    });

    return db.communicationOutbox.findUniqueOrThrow({
      where: { id: row.id },
    });
  }

  async function captured(title: string) {
    const response = await fetch(
      'http://127.0.0.1:8025/api/v1/messages',
      { signal: AbortSignal.timeout(5000) },
    );
    expect(response.ok).toBe(true);
    return JSON.stringify(await response.json()).includes(title);
  }

  it('queues and delivers a transactional notification', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true,
      announcementEmail: false,
    });

    const input = await enqueue('delivery');

    const result = await deliverOne('delivery');

    expect(result.state).toBe('SENT');
    expect(result.deliveredAt).not.toBeNull();
    expect(result.lastError).toBeNull();
    expect(await captured(input.title)).toBe(true);
  }, 30000);

  it('deduplicates notification and outbox records', async () => {
    await enqueue('duplicate');
    await enqueue('duplicate');

    expect(await db.notification.count({
      where: { userId, dedupeKey: run + ':duplicate' },
    })).toBe(1);

    expect(await db.communicationOutbox.count({
      where: {
        userId,
        dedupeKey: userId + ':' + run + ':duplicate',
      },
    })).toBe(1);
  });

  it('does not queue email when transactional email is disabled', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: false,
      announcementEmail: false,
    });

    await enqueue('disabled');

    expect(await db.notification.count({
      where: { userId, dedupeKey: run + ':disabled' },
    })).toBe(1);

    expect(await db.communicationOutbox.count({
      where: { userId, dedupeKey: userId + ':' + run + ':disabled' },
    })).toBe(0);
  });

  it('suppresses queued email after a preference change', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true,
      announcementEmail: false,
    });

    const input = await enqueue('suppressed');

    await communications.updatePreferences(userId, {
      transactionalEmail: false,
      announcementEmail: false,
    });

    const result = await deliverOne('suppressed');

    expect(result.state).toBe('SUPPRESSED');
    expect(result.deliveredAt).toBeNull();
    expect(await captured(input.title)).toBe(false);
  });

  it('enforces the expired delivery lease retry limit', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true,
      announcementEmail: false,
    });

    const input = await enqueue('retry-limit');

    const result = await deliverOne('retry-limit', 6);

    expect(result.state).toBe('FAILED');
    expect(result.deliveredAt).toBeNull();
    expect(result.lastError).toBeTruthy();
    expect(await captured(input.title)).toBe(false);
  });

  // G2-C03 WORKER LIFECYCLE

  it('automatically processes a controlled queued message', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true,
      announcementEmail: false,
    });

    const input = await enqueue('automatic');

    const row = await db.communicationOutbox.findUniqueOrThrow({
      where: {
        dedupeKey: userId + ':' + run + ':automatic',
      },
    });

    await db.communicationOutbox.update({
      where: { id: row.id },
      data: { state: 'PROCESSING', attempts: 1 },
    });

    const controlled = new OutboxWorker(db);

    const claim = vi.spyOn(controlled, 'claim' as never)
      .mockResolvedValueOnce({
        id: row.id,
        userId,
        category: row.category,
        payload: row.payload,
        attempts: 1,
      } as never)
      .mockResolvedValue(undefined as never);

    try {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('ORVIA_SMTP_MODE', 'mailpit');
      vi.stubEnv('SMTP_HOST', '127.0.0.1');
      vi.stubEnv('SMTP_PORT', '1025');

      controlled.onModuleInit();

      await vi.waitFor(async () => {
        const result = await db.communicationOutbox.findUniqueOrThrow({
          where: { id: row.id },
        });
        expect(result.state).toBe('SENT');
      }, { timeout: 10000, interval: 250 });

      expect(claim).toHaveBeenCalled();
      expect(await captured(input.title)).toBe(true);
    } finally {
      controlled.onModuleDestroy();
      claim.mockRestore();
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('ORVIA_SMTP_MODE', '');
      vi.stubEnv('SMTP_HOST', '');
    }
  }, 30000);

  it('does not run the worker outside local Mailpit mode', async () => {
    const controlled = new OutboxWorker(db);

    const claim = vi.spyOn(controlled, 'claim' as never)
      .mockResolvedValue(undefined as never);

    try {
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('ORVIA_SMTP_MODE', '');

      controlled.onModuleInit();
      await controlled['drain']();

      expect(claim).not.toHaveBeenCalled();
    } finally {
      controlled.onModuleDestroy();
      claim.mockRestore();
    }
  });

  it('prevents overlapping drains within one worker instance', async () => {
    const controlled = new OutboxWorker(db);

    let release!: () => void;

    const gate = new Promise<void>(resolve => {
      release = resolve;
    });

    const claim = vi.spyOn(controlled, 'claim' as never)
      .mockImplementation(async () => {
        await gate;
        return undefined as never;
      });

    try {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('ORVIA_SMTP_MODE', 'mailpit');
      vi.stubEnv('SMTP_HOST', '127.0.0.1');
      vi.stubEnv('SMTP_PORT', '1025');

      const first = controlled['drain']();

      await controlled['drain']();

      expect(claim).toHaveBeenCalledTimes(1);

      release();
      await first;
    } finally {
      release();
      claim.mockRestore();
      controlled.onModuleDestroy();
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('ORVIA_SMTP_MODE', '');
      vi.stubEnv('SMTP_HOST', '');
    }
  });


  // G2-C04 REAL CLAIM AND RECOVERY
  async function claimOnly(key: string, competing = false) {
    const row = await db.communicationOutbox.findUniqueOrThrow({
      where: { dedupeKey: userId + ':' + run + ':' + key },
    });
    // Keep unrelated rows locked, not modified, while the real worker claims.
    return db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM communication_outbox WHERE id <> ${row.id}::uuid FOR UPDATE`;
      const first = new OutboxWorker(db);
      const second = new OutboxWorker(db);
      const claims = competing
        ? await Promise.all([first['claim'](), second['claim']()])
        : [await first['claim']()];
      for (const message of claims) {
        if (message) expect(message.id).toBe(row.id);
      }
      return claims;
    }, { timeout: 20000 });
  }

  it('uses real PostgreSQL claims to prevent simultaneous claims and recover expired leases', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true, announcementEmail: false,
    });
    await enqueue('real-claim');
    const first = await claimOnly('real-claim', true);
    const claimed = first.filter(Boolean);
    expect(claimed).toHaveLength(1);
    const id = claimed[0]!.id;
    const row = await db.communicationOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.state).toBe('PROCESSING');
    expect(row.attempts).toBe(1);
    expect(row.availableAt.getTime()).toBeGreaterThan(Date.now());
    expect((await claimOnly('real-claim')).filter(Boolean)).toHaveLength(0);
    await db.communicationOutbox.update({ where: { id }, data: {
      availableAt: new Date(Date.now() - 1000),
    } });
    const [recovered] = await claimOnly('real-claim');
    expect(recovered?.id).toBe(id);
    expect(recovered?.attempts).toBe(2);
    if (!recovered) throw new Error('Expired lease was not recovered');
    await worker['deliver'](recovered);
    expect((await db.communicationOutbox.findUniqueOrThrow({ where: { id } })).state).toBe('SENT');
  }, 40000);

  it('schedules a retry after a scoped transport fault and delivers through real Mailpit on recovery', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true, announcementEmail: false,
    });
    const input = await enqueue('transient-fault');
    const [message] = await claimOnly('transient-fault');
    if (!message) throw new Error('Expected a new claim');
    const start = Date.now();
    const fault = vi.spyOn(nodemailer, 'createTransport').mockImplementationOnce(() => {
      throw new Error('Synthetic transport initialization failure');
    });
    try {
      await worker['deliver'](message);
    } finally {
      fault.mockRestore();
    }
    const failed = await db.communicationOutbox.findUniqueOrThrow({ where: { id: message.id } });
    expect(failed.state).toBe('PENDING');
    expect(failed.attempts).toBe(1);
    expect(failed.lastError).toBeTruthy();
    expect(failed.availableAt.getTime()).toBeGreaterThanOrEqual(start + 59000);
    expect(failed.availableAt.getTime()).toBeLessThanOrEqual(Date.now() + 61000);
    expect(await captured(input.title)).toBe(false);
    expect((await claimOnly('transient-fault')).filter(Boolean)).toHaveLength(0);
    // Advance only this synthetic row's due time, not the system clock.
    await db.communicationOutbox.update({ where: { id: message.id }, data: {
      availableAt: new Date(Date.now() - 1000),
    } });
    const [retry] = await claimOnly('transient-fault');
    if (!retry) throw new Error('Retry not claimed');
    expect(retry.attempts).toBe(2);
    await worker['deliver'](retry);
    const sent = await db.communicationOutbox.findUniqueOrThrow({ where: { id: message.id } });
    expect(sent.state).toBe('SENT');
    expect(sent.lastError).toBeNull();
    expect(await captured(input.title)).toBe(true);
  }, 40000);

  it('marks the fifth transport failure terminal and does not claim it again', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: true, announcementEmail: false,
    });
    const input = await enqueue('terminal-fault');
    const row = await db.communicationOutbox.findUniqueOrThrow({
      where: { dedupeKey: userId + ':' + run + ':terminal-fault' },
    });
    await db.communicationOutbox.update({ where: { id: row.id }, data: { attempts: 4 } });
    const [message] = await claimOnly('terminal-fault');
    if (!message) throw new Error('Expected fifth claim');
    expect(message.attempts).toBe(5);
    const fault = vi.spyOn(nodemailer, 'createTransport').mockImplementationOnce(() => {
      throw new Error('Synthetic terminal transport failure');
    });
    try { await worker['deliver'](message); } finally { fault.mockRestore(); }
    const failed = await db.communicationOutbox.findUniqueOrThrow({ where: { id: row.id } });
    expect(failed.state).toBe('FAILED');
    expect(failed.attempts).toBe(5);
    expect(failed.lastError).toBeTruthy();
    await db.communicationOutbox.update({ where: { id: row.id }, data: {
      availableAt: new Date(Date.now() - 1000),
    } });
    expect((await claimOnly('terminal-fault')).filter(Boolean)).toHaveLength(0);
    expect(await captured(input.title)).toBe(false);
  }, 40000);

  it('respects announcement opt-in separately from transactional email', async () => {
    await communications.updatePreferences(userId, {
      transactionalEmail: false, announcementEmail: false,
    });
    const firstId = randomUUID();
    await communications.announce(userId, { requestId: firstId, title: 'G2C disabled announcement', body: 'Synthetic' });
    expect(await db.communicationOutbox.count({ where: { userId, dedupeKey: userId + ':announcement:' + firstId } })).toBe(0);
    await communications.updatePreferences(userId, {
      transactionalEmail: false, announcementEmail: true,
    });
    const secondId = randomUUID();
    await communications.announce(userId, { requestId: secondId, title: 'G2C enabled announcement', body: 'Synthetic' });
    expect(await db.communicationOutbox.count({ where: { userId, dedupeKey: userId + ':announcement:' + secondId } })).toBe(1);
  });
});