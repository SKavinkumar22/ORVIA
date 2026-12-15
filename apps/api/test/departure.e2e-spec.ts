import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const database = process.env.ORVIA_DEPARTURE_TEST_DB;
const origin = 'http://127.0.0.1:5178';
const root = '/api/departure';
const price = 25000000n;

describe.skipIf(!database)('Phase 10 departure HTTP and PostgreSQL integration', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let owner: { id: string; token: string };
  let stranger: { id: string; token: string };
  let staff: { id: string; token: string };
  let trainer: { id: string; token: string };

  const userIds: string[] = [];
  const departureIds: string[] = [];

  beforeAll(async () => {
    const target = new URL(database!);

    if (
      !['postgres:', 'postgresql:'].includes(target.protocol) ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '55439' ||
      target.pathname !== '/orvia10_sandbox' ||
      target.username !== 'orvia10_test' ||
      target.search ||
      target.hash
    ) {
      throw new Error('Phase 10 sandbox only. Primary database access forbidden.');
    }

    vi.stubEnv('DATABASE_URL', target.href);
    vi.stubEnv('ORVIA_RESERVATIONS_ENABLED', 'true');
    vi.stubEnv('ORVIA_SANDBOX_PAYMENTS', 'true');
    vi.stubEnv('ORVIA_DEPARTURE_ENABLED', 'true');
    vi.stubEnv('ORVIA_FINAL_DAYS', '7');
    vi.stubEnv('CORS_ORIGINS', origin);
    vi.stubEnv('ORVIA_SMTP_MODE', 'mailpit');
    vi.stubEnv('SMTP_HOST', '127.0.0.1');
    vi.stubEnv('SMTP_PORT', '1025');
    vi.stubEnv('SMTP_FROM', 'ORVIA <no-reply@orvia.test>');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASSWORD', '');

    app = (
      await Test.createTestingModule({
        imports: [AppModule],
      }).compile()
    ).createNestApplication();

    app.enableCors({ origin, credentials: true });

    await app.init();

    db = app.get(PrismaService);

    const [identity] = await db.$queryRaw<{
      name: string;
      port: number;
      role: string;
    }[]>`
      SELECT current_database() AS name,
             inet_server_port() AS port,
             current_user AS role
    `;

    if (
      identity?.name !== 'orvia10_sandbox' ||
      identity.port !== 55439 ||
      identity.role !== 'orvia10_test'
    ) {
      throw new Error('Unexpected database identity.');
    }

    const tokens = app.get(TokenService);

    async function account(
      role: 'CUSTOMER' | 'MISSION_MANAGER' | 'TRAINER',
    ) {
      const user = await db.user.create({
        data: {
          firstName: 'Departure',
          lastName: 'QA Fixture',
          email: 'departure-qa-' + randomUUID() + '@example.test',
          passwordHash: 'isolated-non-login-fixture',
          role,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      });

      userIds.push(user.id);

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

    owner = await account('CUSTOMER');
    stranger = await account('CUSTOMER');
    staff = await account('MISSION_MANAGER');
    trainer = await account('TRAINER');
  }, 30000);

  beforeEach(() => {
    for (const storage of app.get<ThrottlerStorageService>(
      getStorageToken(),
      { each: true },
    )) {
      storage.onApplicationShutdown();
    }
  });

  afterAll(async () => {
    try {
      if (db && userIds.length) {
        await db.session.updateMany({
          where: { userId: { in: userIds } },
          data: { revokedAt: new Date() },
        });

        await db.user.updateMany({
          where: { id: { in: userIds } },
          data: { status: 'DEACTIVATED' },
        });
      }

      if (db && departureIds.length) {
        await db.missionDeparture.updateMany({
          where: { id: { in: departureIds } },
          data: { status: 'UNAVAILABLE' },
        });
      }
    } finally {
      await app?.close();
      vi.unstubAllEnvs();
    }
  }, 30000);

  const get = (path: string, token = owner.token) =>
    request(app.getHttpServer())
      .get(path)
      .auth(token, { type: 'bearer' });

  const post = (
    path: string,
    body: object = {},
    token = owner.token,
  ) =>
    request(app.getHttpServer())
      .post(path)
      .auth(token, { type: 'bearer' })
      .set('Origin', origin)
      .send(body);

  const put = (
    path: string,
    body: object,
    token = owner.token,
  ) =>
    request(app.getHttpServer())
      .put(path)
      .auth(token, { type: 'bearer' })
      .set('Origin', origin)
      .send(body);

  const checklist = {
    simulationAcknowledged: true,
    itineraryReviewed: true,
    departureInstructionsReviewed: true,
  };

  const preferences = {
    meal: 'VEGAN',
    beverage: 'WATER',
    lighting: 'SOFT',
    temperature: 'COOL',
    entertainment: 'QUIET',
    quietRest: true,
  };

  const baggage = {
    bags: 1,
    weightGrams: 12000,
    acknowledged: true,
  };

  async function trip(pay = true) {
    const mission = await db.mission.findUniqueOrThrow({
      where: { slug: 'earth-orbit-circuit' },
      include: {
        spacecraft: true,
        classes: {
          where: { travelClass: { slug: 'explorer' } },
        },
      },
    });

    const departureAt = new Date(
      Date.now() + 35 * 86400000 +
      Math.floor(Math.random() * 86400000),
    );

    const departure = await db.missionDeparture.create({
      data: {
        missionId: mission.id,
        spacecraftId: mission.spacecraftId,
        passengerCapacity: mission.spacecraft.passengerCapacity,
        departureAt,
        arrivalAt: new Date(+departureAt + 3600000),
        durationMinutes: 60,
        currency: 'USD',
        status: 'SCHEDULED',
      },
    });

    departureIds.push(departure.id);

    await db.departureClassInventory.create({
      data: {
        departureId: departure.id,
        missionId: mission.id,
        travelClassId: mission.classes[0].travelClassId,
        capacity: 1,
        priceMinor: price,
      },
    });

    const held = await post('/api/reservations/holds', {
      departureId: departure.id,
      position: 1,
      travelClass: 'explorer',
      requestId: randomUUID(),
    }).expect(201);

    const id = held.body.id as string;

    await post('/api/reservations/holds/' + id + '/confirm', {
      passengerReviewed: true,
      expectedPriceMinor: String(price),
      expectedCurrency: 'USD',
    }).expect(200);

    if (pay) {
      const settled = await post('/api/billing', {
        id,
        kind: 'trip',
        amount: String(price),
        currency: 'USD',
        parts: 1,
        sequence: 1,
        method: 'wallet',
        requestId: randomUUID(),
      }).expect(201);

      expect(settled.body).toMatchObject({
        outcome: 'SUCCEEDED',
        balance: '0',
      });
    }

    return {
      id,
      departureId: departure.id,
      missionId: mission.id,
      path: root + '/' + id,
    };
  }

  type Fixture = Awaited<ReturnType<typeof trip>>;

  async function moveDeparture(fixture: Fixture, minutes: number) {
    if (!departureIds.includes(fixture.departureId)) {
      throw new Error('Only newly created QA departures may be adjusted.');
    }

    const departureAt = new Date(
      Date.now() + minutes * 60000 +
      Math.floor(Math.random() * 10000),
    );

    await db.missionDeparture.update({
      where: { id: fixture.departureId },
      data: {
        departureAt,
        arrivalAt: new Date(+departureAt + 3600000),
      },
    });
  }

  async function completeTraining(fixture: Fixture) {
    const requirements = await db.trainingRequirement.findMany({
      where: {
        missionId: fixture.missionId,
        mandatory: true,
      },
    });

    expect(requirements.length).toBeGreaterThan(0);

    const centre = await db.trainingCentre.findFirstOrThrow();
    const instructor = await db.instructor.findFirstOrThrow();

    for (const requirement of requirements) {
      const starts = new Date(
        Date.now() - 86400000 -
        Math.floor(Math.random() * 86400000),
      );

      const session = await db.trainingSession.create({
        data: {
          code: requirement.code,
          centreId: centre.id,
          instructorId: instructor.id,
          starts,
          ends: new Date(+starts + 3600000),
          capacity: 1,
        },
      });

      await db.enrolment.create({
        data: {
          id: randomUUID(),
          reservationId: fixture.id,
          sessionId: session.id,
          state: 'COMPLETED',
        },
      });
    }

    await db.demoAssessment.create({
      data: {
        reservationId: fixture.id,
        state: 'DEMO_ASSESSMENT_COMPLETED',
      },
    });
  }

  async function prepare(fixture: Fixture) {
    await completeTraining(fixture);
    await moveDeparture(fixture, 180);

    await put(
      fixture.path + '/checklist',
      checklist,
    ).expect(200);

    await post(
      fixture.path + '/check-in',
    ).expect(201);

    await put(
      fixture.path + '/baggage',
      baggage,
    ).expect(200);
  }

  async function issue(fixture: Fixture) {
    await post(
      fixture.path + '/boarding-pass',
    ).expect(201);

    const pass = await get(
      fixture.path + '/boarding-pass',
    ).expect(200);

    expect(pass.body.state).toBe('ISSUED');
    expect(pass.body.qrPayload).toBe(pass.body.reference);

    const reference = pass.body.reference as string;

    expect(reference).toMatch(/^ORV-BP-[A-F0-9]{24}$/);

    return reference;
  }

  it('enforces authentication, current roles, ownership and origin restrictions', async () => {
    const fixture = await trip(false);

    await request(app.getHttpServer())
      .get(root).expect(401);

    await get(root, staff.token).expect(403);
    await get(root, trainer.token).expect(403);

    await put(
      fixture.path + '/checklist',
      checklist,
      stranger.token,
    ).expect(404);

    await post(
      fixture.path + '/check-in',
      {},
      stranger.token,
    ).expect(404);

    await request(app.getHttpServer())
      .put(fixture.path + '/checklist')
      .auth(owner.token, { type: 'bearer' })
      .send(checklist)
      .expect(403);

    await put(
      fixture.path + '/checklist',
      { ...checklist, ownerId: owner.id },
    ).expect(400);

    await get(root + '/hospitality/queue').expect(403);

    await get(
      root + '/hospitality/queue',
      trainer.token,
    ).expect(403);

    const other = await get(root, stranger.token).expect(200);

    expect(other.body.items).not.toContainEqual(
      expect.objectContaining({ id: fixture.id }),
    );
  }, 30000);

  it('blocks unpaid, untrained and too-early check-in', async () => {
    const unpaid = await trip(false);

    await completeTraining(unpaid);
    await moveDeparture(unpaid, 180);

    await put(
      unpaid.path + '/checklist',
      checklist,
    ).expect(200);

    await post(
      unpaid.path + '/check-in',
    ).expect(409);

    const untrained = await trip();

    await moveDeparture(untrained, 180);

    await put(
      untrained.path + '/checklist',
      checklist,
    ).expect(200);

    await post(
      untrained.path + '/check-in',
    ).expect(409);

    const early = await trip();

    await completeTraining(early);

    await put(
      early.path + '/checklist',
      checklist,
    ).expect(200);

    await post(
      early.path + '/check-in',
    ).expect(409);

    expect(await db.passengerCheckIn.count({
      where: {
        reservationId: {
          in: [unpaid.id, untrained.id, early.id],
        },
      },
    })).toBe(0);
  }, 30000);

  it('persists preparation and idempotent digital check-in, and validates baggage', async () => {
    const fixture = await trip();

    await completeTraining(fixture);
    await moveDeparture(fixture, 180);

    await post(
      fixture.path + '/check-in',
    ).expect(409);

    await put(
      fixture.path + '/checklist',
      checklist,
    ).expect(200);

    const [first, retry] = await Promise.all([
      post(fixture.path + '/check-in').expect(201),
      post(fixture.path + '/check-in').expect(201),
    ]);

    expect(first.body.reference).toBe(retry.body.reference);

    expect(await db.passengerCheckIn.count({
      where: { reservationId: fixture.id },
    })).toBe(1);

    expect(await db.checkInEvent.count({
      where: { reservationId: fixture.id },
    })).toBe(1);

    await put(
      fixture.path + '/baggage',
      { bags: 6, weightGrams: 60000, acknowledged: true },
    ).expect(409);

    await put(
      fixture.path + '/baggage',
      { ...baggage, bags: -1 },
    ).expect(400);

    await put(
      fixture.path + '/baggage',
      baggage,
    ).expect(200);

    expect(await db.passengerBaggage.findUniqueOrThrow({
      where: { reservationId: fixture.id },
    })).toMatchObject(baggage);

    await put(
      fixture.path + '/checklist',
      checklist,
    ).expect(409);
  }, 30000);

  it('persists cabin preferences and enforces hospitality entitlements and transitions', async () => {
    const fixture = await trip();

    await prepare(fixture);

    await put(
      fixture.path + '/preferences',
      preferences,
    ).expect(200);

    expect(await db.passengerPreference.findUniqueOrThrow({
      where: { reservationId: fixture.id },
    })).toMatchObject(preferences);

    await put(
      fixture.path + '/preferences',
      { ...preferences, meal: 'INVALID' },
    ).expect(400);

    await post(fixture.path + '/hospitality', {
      serviceCode: 'bespoke-hospitality',
      requestId: randomUUID(),
    }).expect(409);

    const input = {
      serviceCode: 'meal-service',
      requestId: randomUUID(),
    };

    const first = await post(
      fixture.path + '/hospitality',
      input,
    ).expect(201);

    const retry = await post(
      fixture.path + '/hospitality',
      input,
    ).expect(201);

    expect(first.body.id).toBe(retry.body.id);

    const id = first.body.id as string;

    await post(fixture.path + '/hospitality', {
      ...input,
      requestId: randomUUID(),
    }).expect(409);

    await post(root + '/hospitality/status', {
      id,
      status: 'ACCEPTED',
    }).expect(403);

    await post(root + '/hospitality/status', {
      id,
      status: 'ACCEPTED',
    }, trainer.token).expect(403);

    await get(
      root + '/hospitality/queue',
      staff.token,
    ).expect(200);

    await post(root + '/hospitality/status', {
      id,
      status: 'COMPLETED',
    }, staff.token).expect(409);

    await post(root + '/hospitality/status', {
      id,
      status: 'ACCEPTED',
    }, staff.token).expect(201);

    await post(root + '/hospitality/status', {
      id,
      status: 'COMPLETED',
    }, staff.token).expect(201);

    expect(await db.hospitalityRequest.findUniqueOrThrow({
      where: { id },
    })).toMatchObject({ status: 'COMPLETED' });

    expect(await db.hospitalityEvent.count({
      where: { hospitalityRequestId: id },
    })).toBe(3);

    const refreshment = await post(
      fixture.path + '/hospitality',
      {
        serviceCode: 'refreshments',
        requestId: randomUUID(),
      },
    ).expect(201);

    await post(
      fixture.path + '/hospitality/cancel',
      { id: refreshment.body.id },
      stranger.token,
    ).expect(404);

    await post(
      fixture.path + '/hospitality/cancel',
      { id: refreshment.body.id },
    ).expect(201);

    expect(await db.hospitalityRequest.findUniqueOrThrow({
      where: { id: refreshment.body.id },
    })).toMatchObject({ status: 'CANCELLED' });
  }, 30000);

  it('issues one credential, rejects early and unauthorized boarding, and records boarding once', async () => {
    const fixture = await trip();

    await prepare(fixture);

    const reference = await issue(fixture);

    await post(
      fixture.path + '/boarding-pass',
    ).expect(201);

    expect(await db.boardingPass.count({
      where: { reservationId: fixture.id },
    })).toBe(1);

    await get(
      fixture.path + '/boarding-pass',
      stranger.token,
    ).expect(404);

    await post(root + '/boarding/verify', {
      reference,
    }).expect(403);

    await post(root + '/boarding/verify', {
      reference,
    }, trainer.token).expect(403);

    await post(root + '/boarding/verify', {
      reference,
    }, staff.token).expect(409);

    await moveDeparture(fixture, 90);

    const results = await Promise.all([
      post(root + '/boarding/verify', { reference }, staff.token),
      post(root + '/boarding/verify', { reference }, staff.token),
    ]);

    expect(
      results.map(result => result.status).sort((a, b) => a - b),
    ).toEqual([201, 409]);

    expect(await db.boardingPass.findUniqueOrThrow({
      where: { reservationId: fixture.id },
    })).toMatchObject({
      state: 'BOARDED',
      boardedAt: expect.any(Date),
    });

    expect(await db.boardingEvent.count({
      where: {
        reservationId: fixture.id,
        action: 'BOARDED',
      },
    })).toBe(1);

    const consumed = await get(
      fixture.path + '/boarding-pass',
    ).expect(200);

    expect(consumed.body.qrPayload).toBeNull();

    await post(root + '/boarding/invalidate', {
      reference,
    }, staff.token).expect(409);

    await put(
      fixture.path + '/preferences',
      preferences,
    ).expect(409);
  }, 30000);

  it('invalidates an unused credential and prevents subsequent boarding', async () => {
    const fixture = await trip();

    await prepare(fixture);

    const reference = await issue(fixture);

    await post(root + '/boarding/invalidate', {
      reference,
    }).expect(403);

    await post(root + '/boarding/invalidate', {
      reference,
    }, staff.token).expect(201);

    await post(root + '/boarding/invalidate', {
      reference,
    }, staff.token).expect(201);

    await moveDeparture(fixture, 90);

    await post(root + '/boarding/verify', {
      reference,
    }, staff.token).expect(409);

    await post(
      fixture.path + '/boarding-pass',
    ).expect(409);

    expect(await db.boardingPass.findUniqueOrThrow({
      where: { reservationId: fixture.id },
    })).toMatchObject({
      state: 'INVALIDATED',
      invalidatedAt: expect.any(Date),
    });

    expect(await db.boardingEvent.count({
      where: {
        reservationId: fixture.id,
        action: 'INVALIDATED',
      },
    })).toBe(1);

    expect((await get(
      fixture.path + '/boarding-pass',
    ).expect(200)).body.qrPayload).toBeNull();
  }, 30000);

  it('rejects malformed and unknown boarding credentials', async () => {
    await post(root + '/boarding/verify', {
      reference: 'INVALID',
    }, staff.token).expect(400);

    await post(root + '/boarding/verify', {
      reference: 'ORV-BP-' + randomBytes(12).toString('hex').toUpperCase(),
    }, staff.token).expect(404);
  });
});
