import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PasswordService } from '../src/auth/services/password.service.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const database = process.env.ORVIA_COMMERCE_TEST_DB;
const origin = 'http://localhost:5176';

describe.skipIf(!database)('Commerce HTTP and PostgreSQL integration', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let passenger: string;
  let second: string;
  let admin: string;
  let manager: string;
  let userId: string;
  const path = '/api/commerce';

  beforeAll(async () => {
    const target = new URL(database!);
    if (
      target.hostname !== '127.0.0.1' ||
      target.port !== '55437' ||
      target.pathname !== '/orvia8_store'
    ) {
      throw Error('This suite requires the isolated commerce test database.');
    }
    vi.stubEnv('DATABASE_URL', target.href);
    vi.stubEnv('ORVIA_RESERVATIONS_ENABLED', 'true');
    vi.stubEnv('CORS_ORIGINS', origin);
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    app.enableCors({ origin, credentials: true });
    await app.init();
    db = app.get(PrismaService);
    const tokens = app.get(TokenService);
    async function account(
      role: 'ADMIN' | 'CUSTOMER' | 'INVENTORY_MANAGER',
      verified: boolean,
    ) {
      const user = await db.user.create({
        data: {
          firstName: 'Commerce',
          lastName: 'Fixture',
          email: randomUUID() + '@example.test',
          passwordHash: 'isolated-fixture',
          role,
          status: 'ACTIVE',
          emailVerifiedAt: verified ? new Date() : null,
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
      return {
        id: user.id,
        token: await tokens.generateAccessToken(user.id, session.id),
      };
    }
    const firstAccount = await account('CUSTOMER', true);
    passenger = firstAccount.token;
    userId = firstAccount.id;
    second = (await account('CUSTOMER', true)).token;
    admin = (await account('ADMIN', true)).token;
    manager = (await account('INVENTORY_MANAGER', true)).token;
  }, 30000);
  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const get = (url: string, token = passenger) =>
    request(app.getHttpServer()).get(url).auth(token, { type: 'bearer' });
  const post = (url: string, body: object, token = passenger) =>
    request(app.getHttpServer())
      .post(url)
      .auth(token, { type: 'bearer' })
      .set('Origin', origin)
      .send(body);

  const sku = 'ORB-HELMET-1';
  const cart = path + '/cart',
    checkout = path + '/checkout',
    stock = path + '/inventory';
  const buy = (cartHash: string) => ({
    cartHash,
    requestId: randomUUID(),
    preference: 'SPACEPORT',
  });
  const set = (quantity: number, token = passenger) =>
    post(cart, { sku, quantity }, token);
  const reserve = async () =>
    (await db.variant.findUniqueOrThrow({ where: { sku } })).reserved;
  it('personalizes only for confirmed upcoming journeys', async () => {
    const slot = await db.departureClassInventory.findFirstOrThrow({
      where: {
        departure: {
          mission: { slug: 'earth-orbit-circuit' },
          status: 'SCHEDULED',
          departureAt: { gt: new Date() },
        },
        missionClass: { travelClass: { slug: 'explorer' } },
      },
    });
    const endpoint = '/api/reservations';
    const hold = await post(endpoint + '/holds', {
      departureId: slot.departureId,
      position: 1,
      requestId: randomUUID(),
      travelClass: 'explorer',
    }).expect(201);
    const trip = await post(endpoint + '/holds/' + hold.body.id + '/confirm', {
      passengerReviewed: true,
      expectedPriceMinor: slot.priceMinor.toString(),
      expectedCurrency: 'USD',
    }).expect(200);
    const picks = async (token: string) =>
      (await get(path, token)).body.products.filter(
        (p: { recommended: boolean }) => p.recommended,
      );
    expect(await picks(passenger)).toContainEqual(
      expect.objectContaining({ slug: 'flight-suit' }),
    );
    expect(await picks(second)).toHaveLength(0);
    await post(endpoint + '/' + trip.body.reference + '/cancel', {}).expect(
      200,
    );
    expect(await picks(passenger)).toHaveLength(0);
  });
  it('checks catalogue, authentication, wishlist ownership and move', async () => {
    await request(app.getHttpServer()).get(path).expect(401);
    const store = await get(path).expect(200);
    expect(store.body.products).toHaveLength(15);
    const save = { slug: 'helmet', saved: true };
    for (let i = 0; i < 2; i++)
      await post(path + '/wishlist', save).expect(201);
    const saved = async (token: string) =>
      (await get(path, token)).body.products.filter(
        (p: { saved: boolean }) => p.saved,
      );
    expect(await saved(passenger)).toHaveLength(1);
    expect(await saved(second)).toHaveLength(0);
    await post(cart, { sku, quantity: 2, move: true }).expect(201);
    expect(await saved(passenger)).toHaveLength(0);
    expect((await get(path, second)).body.cart.lines).toHaveLength(0);
    await set(0).expect(201);
  });
  it('rejects invalid variants, quantities, unavailable items and tampered prices', async () => {
    for (const quantity of [-1, 11, 1.2]) await set(quantity).expect(400);
    await post(cart, { sku: 'BAD', quantity: 1 }).expect(404);
    await post(cart, { sku: 'ORB-MODEL-1', quantity: 1 }).expect(409);
    await post(cart, { sku, quantity: 1, priceMinor: 1 }).expect(400);
    const line = await set(1).expect(201);
    const body = buy(line.body.cartHash);
    await post(checkout, { ...body, totalMinor: 1 }).expect(400);
    await db.product.update({
      where: { slug: 'helmet' },
      data: { priceMinor: { increment: 1 } },
    });
    try {
      await post(checkout, body).expect(409);
      expect((await get(path)).body.cart.lines[0].changed).toBe(true);
    } finally {
      await db.product.update({
        where: { slug: 'helmet' },
        data: { priceMinor: { decrement: 1 } },
      });
    }
    await set(0);
  });
  it('requires inventory staff and applies an adjustment once', async () => {
    const item = await db.variant.findUniqueOrThrow({ where: { sku } });
    const body = { sku, requestId: randomUUID(), delta: 1 - item.onHand };
    await post(stock, body).expect(403);
    await get(stock).expect(403);
    await get(stock, admin).expect(200);
    if (body.delta) {
      await post(stock, body, manager).expect(201);
      await post(stock, body, manager).expect(201);
      await post(stock, { ...body, delta: 4 }, manager).expect(409);
    }
    expect(
      (await db.variant.findUniqueOrThrow({ where: { sku } })).onHand,
    ).toBe(1);
    await post(
      stock,
      { sku, requestId: randomUUID(), delta: -2 },
      admin,
    ).expect(409);
  });
  it('serializes competing checkouts and releases a cancelled hold once', async () => {
    const tokens = [passenger, second];
    const input = await Promise.all(
      tokens.map(async (t) => buy((await set(1, t).expect(201)).body.cartHash)),
    );
    const results = await Promise.all(
      tokens.map((t, i) => post(checkout, input[i], t)),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    const i = results.findIndex((r) => r.status === 201);
    const winner = tokens[i],
      loser = tokens[1 - i];
    const { reference } = results[i].body as { reference: string };
    const url = path + '/orders/' + reference;
    expect(await reserve()).toBe(1);
    expect((await get(path, winner)).body.cart.lines).toHaveLength(0);
    expect((await get(path, loser)).body.cart.lines).toHaveLength(1);
    await get(url, loser).expect(404);
    await post(url + '/cancel', {}, loser).expect(404);
    await post(
      stock,
      { sku, requestId: randomUUID(), delta: -1 },
      manager,
    ).expect(409);
    expect((await get(url, winner)).body).toMatchObject({
      state: 'PENDING_PAYMENT',
      totalMinor: 23900,
      currency: 'USD',
    });
    await Promise.all(
      [1, 2].map(() => post(url + '/cancel', {}, winner).expect(201)),
    );
    expect(await reserve()).toBe(0);
    expect(
      await db.stockMovement.count({ where: { reference, action: 'RELEASE' } }),
    ).toBe(1);
    await set(0, loser);
  });
  it('replays concurrent checkout without duplicate orders and protects snapshots', async () => {
    const input = buy((await set(1)).body.cartHash);
    const results = await Promise.all(
      [1, 2].map(() => post(checkout, input).expect(201)),
    );
    const reference = results[0].body.reference as string;
    expect(results[1].body.reference).toBe(reference);
    expect(await reserve()).toBe(1);
    await expect(
      db.orderLine.updateMany({
        where: { reference },
        data: { priceMinor: 1 },
      }),
    ).rejects.toThrow();
    await expect(
      db.storeOrder.update({
        where: { reference },
        data: { state: 'PAYMENT_CONFIRMED' },
      }),
    ).rejects.toThrow();
    await post(path + '/orders/' + reference + '/cancel', {}).expect(201);
    await post(
      stock,
      { sku, requestId: randomUUID(), delta: 11 },
      manager,
    ).expect(201);
  });
  it('expires without a worker and releases only once', async () => {
    const order = await db.storeOrder.create({
      data: {
        userId,
        requestId: randomUUID(),
        preference: 'SPACEPORT',
        totalMinor: 23900,
        cartHash: 'fixture',
        createdAt: new Date(Date.now() - 901000),
        expiresAt: new Date(Date.now() - 1000),
        lines: {
          create: {
            sku,
            quantity: 1,
            priceMinor: 23900,
            name: 'Helmet',
            label: 'Platinum',
          },
        },
      },
    });
    await db.variant.update({
      where: { sku },
      data: { reserved: { increment: 1 } },
    });
    await db.stockMovement.create({
      data: { reference: order.reference, sku, action: 'HOLD', delta: 1 },
    });
    const url = path + '/orders/' + order.reference;
    const both = await Promise.all([get(url), post(url + '/cancel', {})]);
    expect(both.map((r) => r.body.state)).toEqual(['EXPIRED', 'EXPIRED']);
    expect(await reserve()).toBe(0);
    expect(
      await db.stockMovement.count({
        where: { reference: order.reference, action: 'RELEASE' },
      }),
    ).toBe(1);
  });
  it.skipIf(!process.env.ORVIA_COMMERCE_BROWSER)(
    'runs Chromium commerce and accessibility checks',
    async () => {
      const password = randomUUID() + 'Aa1!';
      const { email } = await db.user.update({
        where: { id: userId },
        data: { passwordHash: await new PasswordService().hash(password) },
      });
      await app.listen(5003, 'localhost');
      await promisify(execFile)(
        process.execPath,
        ['tests/commerce-browser.mjs'],
        {
          cwd: '../web',
          env: {
            ...process.env,
            COMMERCE_EMAIL: email,
            COMMERCE_PASSWORD: password,
          },
          timeout: 450000,
        },
      );
    },
    465000,
  );
});
