import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PasswordService } from '../src/auth/services/password.service.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const database = process.env.ORVIA_TRAINING_TEST_DB;
const origin = 'http://localhost:5175';

describe.skipIf(!database)('Training HTTP and PostgreSQL integration', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let passenger: string;
  let second: string;
  let admin: string;
  let trainer: string;
  let medical: string;
  let departureId: string;

  let aircraftId: string;
  let slotClassId: string;
  let userId: string;
  const path = '/api/reservations';

  beforeAll(async () => {
    const target = new URL(database!);
    if (
      target.hostname !== '127.0.0.1' ||
      target.port !== '55437' ||
      target.pathname !== '/orvia_browser_qa'
    ) {
      throw Error(
        'This suite requires the isolated reservation test database.',
      );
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
      role: 'ADMIN' | 'CUSTOMER' | 'TRAINER' | 'MEDICAL_OFFICER',
      verified: boolean,
    ) {
      const user = await db.user.create({
        data: {
          firstName: 'Reservation',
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
    trainer = (await account('TRAINER', true)).token;
    medical = (await account('MEDICAL_OFFICER', true)).token;
    const mission = await db.mission.findUniqueOrThrow({
      where: { slug: 'earth-orbit-circuit' },
      include: {
        spacecraft: true,
        classes: { where: { travelClass: { slug: 'explorer' } } },
      },
    });
    const concept = await db.missionDeparture.findFirstOrThrow({
      where: { mission: { slug: 'europa-ice-shell-flyby' } },
    });
    expect(
      await db.trainingRequirement.count({
        where: { missionId: concept.missionId },
      }),
    ).toBe(0);
    aircraftId = mission.spacecraftId;
    slotClassId = mission.classes[0].travelClassId;
    const start = new Date(
      Date.now() + 28 * 86400000 + Math.floor(Math.random() * 86400000),
    );
    const departure = await db.missionDeparture.create({
      data: {
        missionId: mission.id,
        spacecraftId: aircraftId,
        passengerCapacity: mission.spacecraft.passengerCapacity,
        departureAt: start,
        arrivalAt: new Date(start.getTime() + 3600000),
        durationMinutes: 60,
        status: 'SCHEDULED',
        currency: 'USD',
      },
    });
    departureId = departure.id;
    await db.departureClassInventory.create({
      data: {
        departureId,
        missionId: mission.id,
        travelClassId: slotClassId,
        capacity: 6,
        priceMinor: 25000000n,
      },
    });
  }, 30000);

  beforeEach(() => {
    // Each fixture case starts its own request window while exercising the real guards.
    for (const storage of app.get<ThrottlerStorageService>(getStorageToken(), {
      each: true,
    })) {
      storage.onApplicationShutdown();
    }
  });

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

  async function confirm(positions: number[], token = passenger) {
    const hold = await post(
      path + '/holds',
      {
        departureId,
        travelClass: 'explorer',
        position: positions[0],
        positions,
        requestId: randomUUID(),
      },
      token,
    ).expect(201);
    const response = await post(
      path + '/holds/' + hold.body.id + '/confirm',
      {
        passengerReviewed: true,
        expectedPriceMinor: String(25000000 * positions.length),
        expectedCurrency: 'USD',
        travelerNames: positions.slice(1).map((i) => 'Guest ' + i),
      },
      token,
    ).expect(200);
    return {
      id: hold.body.id as string,
      reference: response.body.reference as string,
    };
  }
  const root = '/api/training/';
  it.skipIf(!process.env.ORVIA_TRAINING_BROWSER)(
    'runs the isolated passenger browser workflow',
    async () => {
      const trip = await confirm([1, 2, 3]);
      const password = randomUUID() + 'Aa1!';
      const { email } = await db.user.update({
        where: { id: userId },
        data: { passwordHash: await new PasswordService().hash(password) },
      });
      await app.listen(5002, 'localhost');
      try {
        await promisify(execFile)(
          process.execPath,
          ['tests/training-browser.mjs'],
          {
            cwd: '../web',
            env: {
              ...process.env,
              TRAINING_EMAIL: email,
              TRAINING_PASSWORD: password,
            },
            timeout: 180000,
          },
        );
      } finally {
        await post(path + '/' + trip.reference + '/cancel', {}).expect(200);
      }
    },
    195000,
  );
  it('checks mission plans, staff boundaries and independent family progress', async () => {
    const family = await confirm([1, 2, 3, 4, 5, 6]);
    const list = await get(root).expect(200);
    expect(list.body[0].travellers).toHaveLength(6);
    const url = root + family.id;
    await get(url, second).expect(404);
    expect((await get(url)).body).toMatchObject({
      total: 3,
      done: 0,
      medical: 'NOT_STARTED',
    });
    expect(await db.programme.count()).toBe(9);
    for (const [slug, count] of Object.entries({
      'lunar-far-side-flyby': 5,
      'mars-orbital-expedition': 6,
      'saturn-rings-observatory': 7,
    }))
      expect(
        await db.trainingRequirement.count({
          where: { mission: { slug }, mandatory: true },
        }),
      ).toBe(count);
    await get(url + '/sessions?code=eva').expect(409);
    const review = { state: 'PENDING_REVIEW' };
    await post(url + '/assessment', review, trainer).expect(403);
    await post(url + '/assessment', review).expect(403);
    await post(
      url + '/assessment',
      { ...review, notes: 'invalid' },
      medical,
    ).expect(400);
    await post(url + '/assessment', review, medical).expect(201);
    await post(
      url + '/assessment',
      { state: 'DEMO_FOLLOW_UP_REQUIRED' },
      medical,
    ).expect(201);
    await post(url + '/assessment', review, medical).expect(201);
    await post(
      url + '/assessment',
      { state: 'DEMO_ASSESSMENT_COMPLETED' },
      admin,
    ).expect(201);
    const member = root + list.body[0].travellers[1].id;
    expect((await get(member)).body.medical).toBe('NOT_STARTED');
    const create = async (code: string, offset: number) => {
      const starts = new Date(Date.now() + offset * 60000);
      return db.trainingSession.create({
        data: {
          code,
          starts,
          ends: new Date(+starts + 45 * 60000),
          capacity: 1,
          centreId: 'arc',
          instructorId: 'a',
        },
      });
    };
    const slot = await create('orientation', 90);
    const book = (sessionId: string) => ({
      sessionId,
      requestId: randomUUID(),
    });
    const attempts = [book(slot.id), book(slot.id)];
    const results = await Promise.all(
      [url, member].map((u, i) => post(u + '/register', attempts[i])),
    );
    expect(results.map((r) => r.status).sort((a,b)=>a-b)).toEqual([201, 409]);
    const i = results.findIndex((r) => r.status === 201);
    const winner = [url, member][i];
    const action = winner + '/register';
    await post(action, attempts[i]).expect(201);
    await post(action, book((await create('orientation', 240)).id)).expect(409);
    await post(action, book((await create('safety', 92)).id)).expect(409);
    await post(action, book((await create('evacuation', 320)).id)).expect(409);
    const alternate = await create('orientation', 180);
    const update = { ...book(alternate.id), replace: attempts[i].requestId };
    await post(action, update).expect(201);
    const bookingId = update.requestId;
    const status = (state: string, token = trainer) =>
      post(winner + '/attendance', { bookingId, state }, token);
    await status('COMPLETED').expect(409);
    await status('IN_PROGRESS', medical).expect(403);
    await status('IN_PROGRESS', passenger).expect(403);
    await db.trainingSession.update({
      where: { id: alternate.id },
      data: { starts: new Date(Date.now() - 60000) },
    });
    await status('IN_PROGRESS').expect(201);
    await db.trainingSession.update({
      where: { id: alternate.id },
      data: { ends: new Date(Date.now() - 100) },
    });
    await status('COMPLETED').expect(201);
    expect((await get(winner)).body.percent).toBe(33);
    const next = book((await create('safety', 440)).id);
    await post(action, next).expect(201);
    await post(path + '/' + family.reference + '/cancel', {}).expect(200);
    await post(action, book(slot.id)).expect(409);
    expect((await get(winner)).body.eligible).toBe(false);
    expect(
      await db.enrolment.findUnique({ where: { id: next.requestId } }),
    ).toMatchObject({ state: 'CANCELLED' });
    expect(
      await db.progressEvent.count({ where: { enrolmentId: next.requestId } }),
    ).toBe(2);
  }, 30000);
  it('supports individual cancellation and missed attendance', async () => {
    const trip = await confirm([1], second);
    const url = root + trip.id;
    const slots = await get(url + '/sessions?code=medical', second).expect(200);
    const requestId = randomUUID();
    const sessionId = slots.body[0].id as string;
    await post(url + '/register', { requestId, sessionId }, second).expect(201);
    await post(url + '/cancel', { bookingId: requestId }, second).expect(201);
    await post(url + '/cancel', { bookingId: requestId }, second).expect(201);
    const starts = new Date(Date.now() + 60000);
    const s = await db.trainingSession.create({
      data: {
        code: 'medical',
        centreId: 'arc',
        instructorId: 'a',
        capacity: 1,
        starts,
        ends: new Date(+starts + 1800000),
      },
    });
    const bookingId = randomUUID();
    await post(
      url + '/register',
      { requestId: bookingId, sessionId: s.id },
      second,
    ).expect(201);
    await db.trainingSession.update({
      where: { id: s.id },
      data: {
        starts: new Date(Date.now() - 1801000),
        ends: new Date(Date.now() - 500),
      },
    });
    await post(
      url + '/attendance',
      { bookingId, state: 'MISSED' },
      trainer,
    ).expect(201);
    await post(path + '/' + trip.reference + '/cancel', {}, second).expect(200);
  });
});
