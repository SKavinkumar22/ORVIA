import { ThrottlerGuard } from '@nestjs/throttler';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import type { UserRole } from '../src/generated/prisma/client.js';

const database = process.env.ORVIA_PHASE14_TEST_DB;
const origin = 'http://127.0.0.1:5179';

const roles: UserRole[] = [
  'ADMIN',
  'CUSTOMER',
  'MISSION_MANAGER',
  'TRAINER',
  'MEDICAL_OFFICER',
  'SUPPORT_AGENT',
  'INVENTORY_MANAGER',
  'FINANCE_MANAGER',
];

type Fixture = {
  id: string;
  sessionId: string;
  token: string;
};

describe.skipIf(!database)('Phase 14 isolated administration', () => {
  let app: INestApplication;
  let db: PrismaService;
  const accounts = new Map<UserRole, Fixture>();
  const suffix = randomBytes(6).toString('hex');
  const slug = 'phase14-qa-' + suffix;
  const sku = 'QA-' + suffix.toUpperCase();
  let adjustmentId: string;

  function account(role: UserRole): Fixture {
    const value = accounts.get(role);
    if (!value) throw new Error('Missing synthetic account.');
    return value;
  }

  function get(role: UserRole, path: string) {
    return request(app.getHttpServer())
      .get(path)
      .auth(account(role).token, { type: 'bearer' })
      .set('Origin', origin);
  }

  function post(role: UserRole, path: string, body: object) {
    return request(app.getHttpServer())
      .post(path)
      .auth(account(role).token, { type: 'bearer' })
      .set('Origin', origin)
      .send(body);
  }

  function patch(role: UserRole, path: string, body: object) {
    return request(app.getHttpServer())
      .patch(path)
      .auth(account(role).token, { type: 'bearer' })
      .set('Origin', origin)
      .send(body);
  }

  beforeAll(async () => {
    const target = new URL(database!);

    if (
      !['postgres:', 'postgresql:'].includes(target.protocol) ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '55440' ||
      target.pathname !== '/orvia_phase13_verify' ||
      target.username !== 'orvia_verify' ||
      [...target.searchParams].some(([key, value]) =>
        key !== 'schema' || value !== 'public',
      )
    ) throw new Error('Unsafe database target.');

    for (const [key, value] of Object.entries({
      DATABASE_URL: target.href,
      NODE_ENV: 'test',
      CORS_ORIGINS: origin,
      ORVIA_RESERVATIONS_ENABLED: 'true',
      ORVIA_SANDBOX_PAYMENTS: 'true',
      ORVIA_DEPARTURE_ENABLED: 'true',
      ORVIA_SMTP_MODE: '',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: '1',
      ORVIA_AI_CHAT_COMPLETIONS_URL: '',
      ORVIA_AI_API_KEY: '',
      ORVIA_AI_MODEL: '',
    })) vi.stubEnv(key, value);

    app = (await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile()).createNestApplication();

    await app.init();
    db = app.get(PrismaService);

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

    for (const role of roles) {
      const user = await db.user.create({
        data: {
          email: `phase14-${role.toLowerCase()}-${suffix}@example.test`,
          firstName: 'Phase14',
          lastName: role,
          passwordHash: await argon2.hash(randomUUID() + randomUUID()),
          role,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      });

      const session = await db.session.create({
        data: {
          userId: user.id,
          familyId: randomUUID(),
          refreshTokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 3600000),
        },
      });

      const token = await app.get(TokenService)
        .generateAccessToken(user.id, session.id);

      accounts.set(role, {
        id: user.id,
        sessionId: session.id,
        token,
      });
    }
  }, 120000);

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const endpoints: [string, UserRole[]][] = [
    ['/api/admin/overview', ['ADMIN']],
    ['/api/admin/passengers', ['ADMIN', 'SUPPORT_AGENT']],
    ['/api/admin/finance', ['ADMIN', 'FINANCE_MANAGER']],
    ['/api/admin/operations', ['ADMIN', 'MISSION_MANAGER']],
    ['/api/admin/commerce', ['ADMIN', 'INVENTORY_MANAGER']],
    ['/api/admin/training', ['ADMIN', 'TRAINER']],
    ['/api/admin/communications', ['ADMIN']],
    ['/api/admin/audit', ['ADMIN']],
    ['/api/admin/registers/reservations', ['ADMIN', 'MISSION_MANAGER', 'SUPPORT_AGENT']],
    ['/api/admin/registers/missions', ['ADMIN', 'MISSION_MANAGER']],
    ['/api/admin/registers/payments', ['ADMIN', 'FINANCE_MANAGER']],
    ['/api/admin/registers/refunds', ['ADMIN', 'FINANCE_MANAGER']],
    ['/api/admin/registers/products', ['ADMIN', 'INVENTORY_MANAGER']],
    ['/api/admin/registers/inventory', ['ADMIN', 'INVENTORY_MANAGER']],
    ['/api/admin/registers/stock-movements', ['ADMIN', 'INVENTORY_MANAGER']],
    ['/api/admin/registers/orders', ['ADMIN', 'INVENTORY_MANAGER']],
    ['/api/admin/registers/readiness', ['ADMIN', 'MEDICAL_OFFICER']],
    ['/api/admin/registers/enrolments', ['ADMIN', 'TRAINER']],
    ['/api/admin/registers/outbox', ['ADMIN']],
    ['/api/admin/registers/payments/export', ['ADMIN', 'FINANCE_MANAGER']],
    ['/api/admin/registers/refunds/export', ['ADMIN', 'FINANCE_MANAGER']],
  ];

  // Respect the application's real rate limits.
  // Check every role's permitted register access first;
  // negative checks are distributed across roles below.

  for (const [path, allowed] of endpoints) {
    for (const role of allowed) {
      it(`${role} can read ${path}`, async () => {
        const response = await get(role, path);
        expect(response.status, path).toBe(200);
        expect(response.headers['cache-control']).toContain('no-store');
      });
    }
  }

  for (const [path, allowed] of endpoints) {
    for (const role of roles.filter((item) => !allowed.includes(item))) {
      it(`${role} is denied ${path}`, async () => {
        await get(role, path).expect(403);
      });
    }
  }

  it('rejects unauthenticated administration access', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/overview')
      .expect(401);
  });

  it('rejects invalid register pagination', async () => {
    await get('ADMIN', '/api/admin/passengers?page=0').expect(400);
  });

  it('denies passenger account mutation to support staff', async () => {
    await patch(
      'SUPPORT_AGENT',
      `/api/admin/passengers/${account('CUSTOMER').id}/status`,
      { status: 'SUSPENDED', reason: 'Synthetic permission check' },
    ).expect(403);
  });

  it('suspends only the selected synthetic passenger and revokes its session', async () => {
    const customer = account('CUSTOMER');

    await patch(
      'ADMIN',
      `/api/admin/passengers/${customer.id}/status`,
      { status: 'SUSPENDED', reason: 'Synthetic suspension test' },
    ).expect(200);

    expect((await db.user.findUniqueOrThrow({
      where: { id: customer.id },
    })).status).toBe('SUSPENDED');

    expect((await db.session.findUniqueOrThrow({
      where: { id: customer.sessionId },
    })).revokedAt).not.toBeNull();

    await get('CUSTOMER', '/api/auth/me').expect(401);

    expect(await db.authAuditLog.count({
      where: { userId: customer.id, event: 'ACCOUNT_SUSPENDED', success: true },
    })).toBeGreaterThan(0);
  });

  it('reactivates the synthetic passenger without restoring old sessions', async () => {
    const customer = account('CUSTOMER');

    await patch(
      'ADMIN',
      `/api/admin/passengers/${customer.id}/status`,
      { status: 'ACTIVE', reason: 'Synthetic reactivation test' },
    ).expect(200);

    expect((await db.user.findUniqueOrThrow({
      where: { id: customer.id },
    })).status).toBe('ACTIVE');

    await get('CUSTOMER', '/api/auth/me').expect(401);
  });

  it('creates a synthetic commerce product', async () => {
    await post('INVENTORY_MANAGER', '/api/commerce/admin/products', {
      slug,
      name: 'Synthetic QA equipment',
      category: 'EQUIPMENT',
      summary: 'Isolated verification fixture',
      description: 'Synthetic product for administration integration testing.',
      priceMinor: 1000,
      images: [],
      featured: false,
      essential: false,
      active: false,
    }).expect(201);

    expect(await db.product.count({ where: { slug } })).toBe(1);
  });

  it('updates the synthetic product without modifying other fields', async () => {
    await patch('INVENTORY_MANAGER', `/api/commerce/admin/products/${slug}`, {
      priceMinor: 1200,
    }).expect(200);

    const product = await db.product.findUniqueOrThrow({ where: { slug } });

    expect(product.priceMinor).toBe(1200);
    expect(product.active).toBe(false);
    expect(product.name).toBe('Synthetic QA equipment');
  });

  it('creates opening stock and records its movement', async () => {
    await post(
      'INVENTORY_MANAGER',
      `/api/commerce/admin/products/${slug}/variants`,
      { sku, label: 'QA variant', openingStock: 10 },
    ).expect(201);

    expect((await db.variant.findUniqueOrThrow({
      where: { sku },
    })).onHand).toBe(10);

    expect(await db.stockMovement.count({
      where: { sku, action: 'OPENING', delta: 10 },
    })).toBe(1);
  });

  it('rejects duplicate variant creation', async () => {
    await post(
      'INVENTORY_MANAGER',
      `/api/commerce/admin/products/${slug}/variants`,
      { sku, label: 'QA variant', openingStock: 10 },
    ).expect(409);
  });

  it('updates the synthetic variant label', async () => {
    await patch(
      'INVENTORY_MANAGER',
      `/api/commerce/admin/products/${slug}/variants/${sku}`,
      { label: 'Updated QA variant' },
    ).expect(200);

    expect((await db.variant.findUniqueOrThrow({
      where: { sku },
    })).label).toBe('Updated QA variant');
  });

  it('applies an idempotent inventory adjustment', async () => {
    adjustmentId = randomUUID();

    const body = { sku, requestId: adjustmentId, delta: 5 };

    await post('INVENTORY_MANAGER', '/api/commerce/inventory', body).expect(201);
    await post('INVENTORY_MANAGER', '/api/commerce/inventory', body).expect(201);

    expect((await db.variant.findUniqueOrThrow({
      where: { sku },
    })).onHand).toBe(15);

    expect(await db.stockMovement.count({
      where: { sku, requestId: adjustmentId },
    })).toBe(1);
  });

  it('rejects an inventory adjustment below zero', async () => {
    await post('INVENTORY_MANAGER', '/api/commerce/inventory', {
      sku,
      requestId: randomUUID(),
      delta: -16,
    }).expect(409);
  });

  it('denies finance staff permission to mutate products', async () => {
    await patch('FINANCE_MANAGER', `/api/commerce/admin/products/${slug}`, {
      active: true,
    }).expect(403);

    expect((await db.product.findUniqueOrThrow({
      where: { slug },
    })).active).toBe(false);
  });

  it('returns a bounded stock movement register', async () => {
    const response = await get(
      'INVENTORY_MANAGER',
      `/api/admin/registers/stock-movements?sku=${sku}&limit=10`,
    ).expect(200);

    expect(response.body.items).toHaveLength(2);
  });

  it('returns authenticated payment and refund CSV attachments', async () => {
    for (const kind of ['payments', 'refunds']) {
      const response = await get(
        'FINANCE_MANAGER',
        `/api/admin/registers/${kind}/export`,
      ).expect(200);

      expect(response.headers['content-type']).toContain('text/csv');
      expect(response.headers['content-disposition'])
        .toContain(`orvia-simulated-${kind}.csv`);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
    }
  });

  it('retains the synthetic fixtures exclusively in the verification database', async () => {
    expect(await db.user.count({
      where: { email: { endsWith: `${suffix}@example.test` } },
    })).toBe(8);

    expect(await db.product.count({ where: { slug } })).toBe(1);
  });
});
