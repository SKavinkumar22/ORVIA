import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const database = process.env.ORVIA_BILLING_TEST_DB;
const origin = 'http://localhost:5177';
const billing = '/api/billing';
const reservations = '/api/reservations';
const commerce = '/api/commerce';
const price = 25000001n;

describe.skipIf(!database)('Phase 9 sandbox billing HTTP and PostgreSQL', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let passenger: string;
  let second: string;
  let admin: string;
  let userId: string;
  let fixtureSlug: string | undefined;
  const sku = 'BILL-QA-' + randomUUID().slice(0, 12).toUpperCase();

  beforeAll(async () => {
    const target = new URL(database!);
    if (
      !['postgres:', 'postgresql:'].includes(target.protocol) ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '55439' ||
      target.pathname !== '/orvia9_sandbox' ||
      [...target.searchParams].some(([key, value]) =>
        !(key === 'schema' && value === 'public') &&
        !(key === 'sslmode' && ['disable', 'prefer', 'require'].includes(value)),
      )
    ) throw new Error('Phase 9 isolated database only. No primary database access.');
    vi.stubEnv('DATABASE_URL', target.href);
    vi.stubEnv('ORVIA_RESERVATIONS_ENABLED', 'true');
    vi.stubEnv('ORVIA_SANDBOX_PAYMENTS', 'true');
    vi.stubEnv('ORVIA_FINAL_DAYS', '7');
    vi.stubEnv('CORS_ORIGINS', origin);
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile())
      .createNestApplication();
    app.enableCors({ origin, credentials: true });
    await app.init();
    db = app.get(PrismaService);
    const [identity] = await db.$queryRaw<{ name: string; port: number }[]>`
      SELECT current_database() AS name, inet_server_port() AS port`;
    if (identity?.name !== 'orvia9_sandbox' || identity.port !== 55439) {
      throw new Error('Unexpected database identity. Stopping before fixture writes.');
    }
    const tokens = app.get(TokenService);
    async function account(role: 'CUSTOMER' | 'ADMIN') {
      const user = await db.user.create({ data: {
        firstName: 'Billing', lastName: 'QA Fixture',
        email: 'billing-qa-' + randomUUID() + '@example.test',
        passwordHash: 'isolated-fixture', role,
        status: 'ACTIVE', emailVerifiedAt: new Date(),
      } });
      const session = await db.session.create({ data: {
        userId: user.id, familyId: randomUUID(), refreshTokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      } });
      return { id: user.id, token: await tokens.generateAccessToken(user.id, session.id) };
    }
    const owner = await account('CUSTOMER');
    userId = owner.id;
    passenger = owner.token;
    second = (await account('CUSTOMER')).token;
    admin = (await account('ADMIN')).token;
    const slug = 'billing-qa-' + randomUUID();
    await db.$transaction(async (tx) => {
      await tx.product.create({ data: {
        slug, name: 'Billing QA fixture', category: 'EQUIPMENT',
        summary: 'Isolated test fixture', description: 'Synthetic inventory for sandbox testing.',
        priceMinor: 23900, images: [], active: true,
        variants: { create: { sku, label: 'QA', onHand: 5 } },
      } });
      await tx.stockMovement.create({ data: { sku, action: 'OPENING', delta: 5 } });
    });
    fixtureSlug = slug;
  }, 30000);

  beforeEach(() => {
    for (const storage of app.get<ThrottlerStorageService>(getStorageToken(), { each: true })) {
      storage.onApplicationShutdown();
    }
  });

  afterAll(async () => {
    try {
      if (fixtureSlug) await db.product.update({ where: { slug: fixtureSlug }, data: { active: false } });
    } finally {
      await app?.close();
      vi.unstubAllEnvs();
    }
  }, 30000);

  const get = (path: string, token = passenger) => request(app.getHttpServer()).get(path)
    .auth(token, { type: 'bearer' });
  const post = (path: string, body: object, token = passenger) => request(app.getHttpServer()).post(path)
    .auth(token, { type: 'bearer' }).set('Origin', origin).send(body);
  const payment = (id: string, amount: bigint, parts = 1, sequence = 1, kind = 'trip') => ({
    id, kind, amount: String(amount), parts, sequence, currency: 'USD', method: 'wallet', requestId: randomUUID(),
  });
  async function trip() {
    const mission = await db.mission.findUniqueOrThrow({ where: { slug: 'earth-orbit-circuit' }, include: {
      spacecraft: true, classes: { where: { travelClass: { slug: 'explorer' } } },
    } });
    const departureAt = new Date(Date.now() + 35 * 86400000 + randomInt(86400000));
    const departure = await db.missionDeparture.create({ data: {
      missionId: mission.id, spacecraftId: mission.spacecraftId,
      passengerCapacity: mission.spacecraft.passengerCapacity, departureAt,
      arrivalAt: new Date(+departureAt + 3600000), durationMinutes: 60, status: 'SCHEDULED', currency: 'USD',
    } });
    await db.departureClassInventory.create({ data: {
      departureId: departure.id, missionId: mission.id, travelClassId: mission.classes[0].travelClassId,
      capacity: 1, priceMinor: price,
    } });
    const held = await post(reservations + '/holds', {
      departureId: departure.id, position: 1, requestId: randomUUID(), travelClass: 'explorer',
    }).expect(201);
    const id = held.body.id as string;
    const confirmed = await post(reservations + '/holds/' + id + '/confirm', {
      passengerReviewed: true, expectedPriceMinor: String(price), expectedCurrency: 'USD',
    }).expect(200);
    return { id, reference: confirmed.body.reference as string };
  }
  async function item(id: string, token = passenger) {
    const { body } = await get(billing, token).expect(200);
    const found = body.items.find((x: { id: string }) => x.id === id);
    expect(found).toBeDefined();
    return found;
  }
  const stock = () => db.variant.findUniqueOrThrow({ where: { sku } });
  async function order() {
    const cart = await post(commerce + '/cart', { sku, quantity: 1 }).expect(201);
    const placed = await post(commerce + '/checkout', {
      cartHash: cart.body.cartHash, requestId: randomUUID(), preference: 'SPACEPORT',
    }).expect(201);
    return placed.body.reference as string;
  }

  it('enforces authentication, roles, origin, ownership and server-authoritative amounts', async () => {
    const { id } = await trip();
    const body = payment(id, price);
    await request(app.getHttpServer()).get(billing).expect(401);
    await get(billing, admin).expect(403);
    await request(app.getHttpServer()).post(billing).auth(passenger, { type: 'bearer' }).send(body).expect(403);
    await post(billing, body, second).expect(404);
    await post(billing, { ...body, currency: 'EUR' }).expect(400);
    await post(billing, { ...body, amount: '0' }).expect(400);
    await post(billing, { ...body, amount: '1' }).expect(409);
    await post(billing, { ...body, userId }).expect(400);
    expect(await db.paymentAttempt.count({ where: { reservationId: id } })).toBe(0);
    expect(await db.paymentPlan.findUnique({ where: { reservationId: id } })).toBeNull();
  });

  it('settles a full trip payment once, replays the same key, rejects changed replay and locks paid cancellation', async () => {
    const { id, reference } = await trip();
    expect((await item(id)).choices.map((x: unknown[]) => x.length)).toEqual([1, 2, 3]);
    const body = payment(id, price);
    const first = await post(billing, body).expect(201);
    const replay = await post(billing, body).expect(201);
    expect(first.body).toMatchObject({ outcome: 'SUCCEEDED', amount: String(price), balance: '0', reservationId: id });
    expect(replay.body.id).toBe(first.body.id);
    await post(billing, { ...body, amount: '1' }).expect(409);
    await post(billing, { ...body, requestId: randomUUID() }).expect(409);
    expect(await item(id)).toMatchObject({ state: 'PAID', balance: '0' });
    expect(await db.paymentAttempt.count({ where: { reservationId: id, outcome: 'SUCCEEDED' } })).toBe(1);
    await post(reservations + '/' + reference + '/cancel', {}).expect(409);
    await expect(db.paymentAttempt.update({ where: { id: first.body.id }, data: { balance: 1n } })).rejects.toThrow();
    const other = await get(billing, second).expect(200);
    expect(other.body.history).not.toContainEqual(expect.objectContaining({ reservationId: id }));
    expect(other.body.items).not.toContainEqual(expect.objectContaining({ id }));
  });

  it('persists two instalments and reconciles both payments exactly', async () => {
    const { id } = await trip();
    const firstAmount = price / 2n;
    const first = await post(billing, payment(id, firstAmount, 2)).expect(201);
    expect(first.body.balance).toBe(String(price - firstAmount));
    const plan = await db.paymentPlan.findUniqueOrThrow({ where: { reservationId: id }, include: { dues: { orderBy: { sequence: 'asc' } } } });
    expect(plan.parts).toBe(2);
    expect(plan.dues.map((x) => x.amount)).toEqual([firstAmount, price - firstAmount]);
    expect(await item(id)).toMatchObject({ locked: true, next: 2, balance: String(price - firstAmount) });
    await post(billing, payment(id, firstAmount, 2)).expect(409);
    await post(billing, payment(id, price - firstAmount, 2, 2)).expect(201);
    expect(await item(id)).toMatchObject({ state: 'PAID', balance: '0' });
  });

  it('persists three instalments, rejects out-of-order settlement and handles rounding', async () => {
    const { id } = await trip();
    const part = price / 3n;
    await post(billing, payment(id, part, 3, 2)).expect(409);
    await post(billing, payment(id, part, 3)).expect(201);
    const plan = await db.paymentPlan.findUniqueOrThrow({ where: { reservationId: id }, include: { dues: { orderBy: { sequence: 'asc' } } } });
    expect(plan.dues.map((x) => x.amount)).toEqual([part, part, price - 2n * part]);
    const r = await db.reservation.findUniqueOrThrow({ where: { id }, include: { inventory: { include: { departure: true } } } });
    expect(+plan.dues[2].dueAt).toBe(+r.inventory.departure.departureAt - 7 * 86400000);
    await post(billing, payment(id, part, 3, 2)).expect(201);
    await post(billing, payment(id, price - 2n * part, 3, 3)).expect(201);
    expect(await item(id)).toMatchObject({ state: 'PAID', balance: '0' });
  });

  it('records a declined payment without deducting the balance and supports retry', async () => {
    const { id } = await trip();
    const body = { ...payment(id, price), method: 'decline' };
    const failed = await post(billing, body).expect(201);
    expect(failed.body).toMatchObject({ outcome: 'DECLINED', balance: String(price) });
    const replay = await post(billing, body).expect(201);
    expect(replay.body.id).toBe(failed.body.id);
    expect(await item(id)).toMatchObject({ state: 'OPEN', next: 1, balance: String(price) });
    await post(billing, payment(id, price)).expect(201);
    expect(await db.paymentAttempt.count({ where: { reservationId: id, outcome: 'SUCCEEDED' } })).toBe(1);
  });

  it('allows only one of two distinct concurrent full payments to settle', async () => {
    const { id } = await trip();
    const responses = await Promise.all([post(billing, payment(id, price)), post(billing, payment(id, price))]);
    expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await db.paymentAttempt.count({ where: { reservationId: id, outcome: 'SUCCEEDED' } })).toBe(1);
    expect(await item(id)).toMatchObject({ state: 'PAID', balance: '0' });
  });

  it('serializes trip cancellation against payment without leaving a paid cancelled trip', async () => {
    const { id, reference } = await trip();
    const [paid, cancelled] = await Promise.all([
      post(billing, payment(id, price)), post(reservations + '/' + reference + '/cancel', {}),
    ]);
    const row = await db.reservation.findUniqueOrThrow({ where: { id } });
    const successes = await db.paymentAttempt.count({ where: { reservationId: id, outcome: 'SUCCEEDED' } });
    if (paid.status === 201) {
      expect(cancelled.status).toBe(409);
      expect(successes).toBe(1);
      expect(row.cancelledAt).toBeNull();
    } else {
      expect(paid.status).toBe(409);
      expect(cancelled.status).toBe(200);
      expect(successes).toBe(0);
      expect(row.cancelledAt).not.toBeNull();
    }
  });

  it('settles commerce inventory exactly once and rejects instalments and paid cancellation', async () => {
    const before = await stock();
    const id = await order();
    const held = await stock();
    expect(held.onHand).toBe(before.onHand);
    expect(held.reserved).toBe(before.reserved + 1);
    const body = payment(id, 23900n, 1, 1, 'order');
    await post(billing, { ...body, parts: 2 }).expect(409);
    await post(billing, { ...body, method: 'decline' }).expect(201);
    expect(await stock()).toMatchObject({ onHand: held.onHand, reserved: held.reserved });
    const paid = { ...body, requestId: randomUUID() };
    const results = await Promise.all([post(billing, paid).expect(201), post(billing, paid).expect(201)]);
    expect(results[0].body.id).toBe(results[1].body.id);
    expect(await stock()).toMatchObject({ onHand: before.onHand - 1, reserved: before.reserved });
    expect(await db.storeOrder.findUniqueOrThrow({ where: { reference: id } })).toMatchObject({ state: 'PAYMENT_CONFIRMED' });
    expect(await db.stockMovement.count({ where: { reference: id, sku, action: 'SETTLE' } })).toBe(1);
    expect(await db.paymentAttempt.count({ where: { orderId: id, outcome: 'SUCCEEDED' } })).toBe(1);
    await post(commerce + '/orders/' + id + '/cancel', {}).expect(409);
  });

  it('rejects an expired order and releases its synthetic hold exactly once', async () => {
    const before = await stock();
    const createdAt = new Date(Date.now() - 901000);
    const row = await db.$transaction(async (tx) => {
      const o = await tx.storeOrder.create({ data: {
        userId, requestId: randomUUID(), preference: 'SPACEPORT', totalMinor: 23900, cartHash: 'fixture',
        createdAt, expiresAt: new Date(+createdAt + 900000),
        lines: { create: { sku, quantity: 1, priceMinor: 23900, name: 'Billing QA fixture', label: 'QA' } },
      } });
      await tx.variant.update({ where: { sku }, data: { reserved: { increment: 1 } } });
      await tx.stockMovement.create({ data: { reference: o.reference, sku, action: 'HOLD', delta: 1 } });
      return o;
    });
    await post(billing, payment(row.reference, 23900n, 1, 1, 'order')).expect(409);
    // A successful read commits expiration cleanup even if the rejected payment rolled it back.
    expect(await item(row.reference)).toMatchObject({ state: 'EXPIRED' });
    await get(billing).expect(200);
    expect(await db.paymentAttempt.count({ where: { orderId: row.reference } })).toBe(0);
    expect(await stock()).toMatchObject({ onHand: before.onHand, reserved: before.reserved });
    expect(await db.stockMovement.count({ where: { reference: row.reference, sku, action: 'RELEASE' } })).toBe(1);
  });
});