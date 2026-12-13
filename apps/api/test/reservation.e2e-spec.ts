import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const database = process.env.ORVIA_RESERVATION_TEST_DB;
const origin = 'http://localhost:5175';

describe.skipIf(!database)('Reservation HTTP and PostgreSQL integration', () => {
  let app: INestApplication<App>;
  let db: PrismaService;
  let passenger: string;
  let second: string;
  let admin: string;
  let unverified: string;
  let departureId: string;
  let conceptId: string;
  let aircraftId: string;
  let slotClassId: string;
  let userId: string;
  const path = '/api/reservations';

  beforeAll(async () => {
    const target = new URL(database!);
    if (target.hostname !== '127.0.0.1' || target.port !== '55437' || !/^\/orvia_(browser_qa|phase6_preservation|phase6_deploy)$/.test(target.pathname)) {
      throw Error('This suite requires the isolated reservation test database.');
    }
    vi.stubEnv('DATABASE_URL', target.href);
    vi.stubEnv('ORVIA_RESERVATIONS_ENABLED', 'true');
    vi.stubEnv('CORS_ORIGINS', origin);
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    await app.init();
    db = app.get(PrismaService);
    const tokens = app.get(TokenService);
    async function account(role: 'ADMIN' | 'CUSTOMER', verified: boolean) {
      const user = await db.user.create({ data: {
        firstName: 'Reservation', lastName: 'Fixture', email: randomUUID() + '@example.test',
        passwordHash: 'isolated-fixture', role, status: 'ACTIVE', emailVerifiedAt: verified ? new Date() : null,
      } });
      const session = await db.session.create({ data: {
        userId: user.id, familyId: randomUUID(), refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000),
      } });
      return { id: user.id, token: await tokens.generateAccessToken(user.id, session.id) };
    }
    const firstAccount = await account('CUSTOMER', true);
    passenger = firstAccount.token;
    userId = firstAccount.id;
    second = (await account('CUSTOMER', true)).token;
    admin = (await account('ADMIN', true)).token;
    unverified = (await account('CUSTOMER', false)).token;
    const mission = await db.mission.findUniqueOrThrow({
      where: { slug: 'earth-orbit-circuit' },
      include: { spacecraft: true, classes: { where: { travelClass: { slug: 'explorer' } } } },
    });
    const concept = await db.missionDeparture.findFirstOrThrow({ where: { mission: { slug: 'europa-ice-shell-flyby' } } });
    conceptId = concept.id;
    aircraftId = mission.spacecraftId;
    slotClassId = mission.classes[0].travelClassId;
    const start = new Date(Date.now() + 28 * 86400000 + Math.floor(Math.random() * 86400000));
    const departure = await db.missionDeparture.create({ data: {
      missionId: mission.id, spacecraftId: aircraftId, passengerCapacity: mission.spacecraft.passengerCapacity,
      departureAt: start, arrivalAt: new Date(start.getTime() + 3600000), durationMinutes: 60,
      status: 'SCHEDULED', currency: 'USD',
    } });
    departureId = departure.id;
    await db.departureClassInventory.create({ data: {
      departureId, missionId: mission.id, travelClassId: slotClassId, capacity: 1, priceMinor: 25000000n,
    } });
  }, 30000);

  beforeEach(() => {
    // Each fixture case starts its own request window while exercising the real guards.
    for (const storage of app.get<ThrottlerStorageService>(getStorageToken(), { each: true })) {
      storage.onApplicationShutdown();
    }
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const get = (url: string, token = passenger) => request(app.getHttpServer()).get(url).auth(token, { type: 'bearer' });
  const post = (url: string, body: object, token = passenger) => request(app.getHttpServer()).post(url)
    .auth(token, { type: 'bearer' }).set('Origin', origin).send(body);
  const release = (id: string, token = passenger) => request(app.getHttpServer()).delete(path + '/holds/' + id)
    .auth(token, { type: 'bearer' }).set('Origin', origin);
  const hold = () => ({ departureId, travelClass: 'explorer', position: 1, requestId: randomUUID() });
  const quote = { passengerReviewed: true, expectedPriceMinor: '25000000', expectedCurrency: 'USD' };

  it('requires an authenticated verified owner and restricts administration', async () => {
    await request(app.getHttpServer()).get(path).expect(401);
    await get(path, unverified).expect(401);
    await get('/api/admin/reservations', passenger).expect(403);
    await get('/api/admin/reservations', admin).expect(200);
    await request(app.getHttpServer()).post(path + '/holds').auth(passenger, { type: 'bearer' }).send(hold()).expect(403);
  });

  it('rejects unknown classes, out-of-range units, concept missions and mass assignment', async () => {
    await post(path + '/holds', { ...hold(), travelClass: 'elite-suite' }).expect(404);
    await post(path + '/holds', { ...hold(), position: 2 }).expect(409);
    await post(path + '/holds', { ...hold(), departureId: conceptId }).expect(409);
    await post(path + '/holds', { ...hold(), priceMinor: 1, userId }).expect(400);
    const other = await db.spacecraft.findFirstOrThrow({ where: { id: { not: aircraftId } } });
    await expect(db.missionDeparture.update({
      where: { id: departureId }, data: { spacecraftId: other.id, passengerCapacity: other.passengerCapacity },
    })).rejects.toThrow();
  });

  it('serializes competing holds, reconciles aggregate availability, and enforces ownership', async () => {
    const input = hold();
    const results = await Promise.all([
      post(path + '/holds', input), post(path + '/holds', hold(), second),
    ]);
    expect(results.map(result => result.status).sort((a, b) => a - b)).toEqual([201, 409]);
    const winnerIndex = results.findIndex(result => result.status === 201);
    const winner = winnerIndex === 0 ? passenger : second;
    const loser = winnerIndex === 0 ? second : passenger;
    const id = results[winnerIndex].body.id as string;
    const allocation = await get('/api/missions/earth-orbit-circuit/departures?departureId=' + departureId).expect(200);
    expect(allocation.body.items[0].classes[0].available).toBe(0);
    const map = await get(path + '/departures/' + departureId + '/accommodation', loser).expect(200);
    expect(map.body.classes[0].units).toEqual([{ position: 1, label: 'C1-01', state: 'HELD' }]);
    await get(path + '/holds/' + id, loser).expect(404);
    await release(id, loser).expect(404);
    await post(path + '/holds/' + id + '/confirm', quote, loser).expect(404);
    await release(id, winner).expect(200);
    const restored = await get('/api/missions/earth-orbit-circuit/classes?departureId=' + departureId).expect(200);
    expect(restored.body[0].available).toBe(1);
  });

  it('does not extend retry holds, rejects expiry, and reopens the slot', async () => {
    const input = hold();
    const first = await post(path + '/holds', input).expect(201);
    const restored = await get(path + '/holds/' + first.body.id).expect(200);
    expect(restored.body.expiresAt).toBe(first.body.expiresAt);
    expect(Date.parse(restored.body.expiresAt) - Date.parse(restored.body.serverTime)).toBeLessThanOrEqual(600000);
    const retry = await post(path + '/holds', input).expect(201);
    expect(retry.body.id).toBe(first.body.id);
    expect(retry.body.expiresAt).toBe(first.body.expiresAt);
    await post(path + '/holds', hold()).expect(409);
    await db.reservation.update({ where: { id: first.body.id }, data: {
      createdAt: new Date(Date.now() - 20000), expiresAt: new Date(Date.now() - 10000),
    } });
    await post(path + '/holds/' + first.body.id + '/confirm', quote).expect(410);
    expect(await db.reservationEvent.count({ where: { reservationId: first.body.id, status: 'EXPIRED' } })).toBe(1);
    const next = await post(path + '/holds', hold(), second).expect(201);
    await release(next.body.id, second).expect(200);
  });

  it('orders competing release and confirmation, preserves quotes and returns idempotent references', async () => {
    const first = await post(path + '/holds', hold()).expect(201);
    await post(path + '/holds/' + first.body.id + '/confirm', { ...quote, expectedPriceMinor: '1' }).expect(409);
    const competing = await Promise.all([release(first.body.id), post(path + '/holds/' + first.body.id + '/confirm', quote)]);
    expect(competing[0].status).toBe(200);
    expect([200, 410]).toContain(competing[1].status);
    const id = competing[1].status === 200
      ? first.body.id
      : (await post(path + '/holds', hold()).expect(201)).body.id;
    const duplicates = await Promise.all([
      post(path + '/holds/' + id + '/confirm', quote),
      post(path + '/holds/' + id + '/confirm', quote),
    ]);
    for (const result of duplicates) {
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ status: 'CONFIRMED', amountMinor: quote.expectedPriceMinor, currency: 'USD' });
    }
    const reference = duplicates[0].body.reference;
    expect(reference).toMatch(/^ORV-[A-F0-9]{24}$/);
    expect(duplicates[1].body.reference).toBe(reference);
    expect(await db.reservationEvent.count({ where: { reservationId: id, status: 'CONFIRMED' } })).toBe(1);
    await expect(db.reservation.update({ where: { id }, data: { amountMinor: 2n } })).rejects.toThrow();
    await expect(db.reservation.create({ data: {
      userId, departureId, travelClassId: slotClassId, classCapacity: 1, position: 2,
      requestId: randomUUID(), expiresAt: new Date(Date.now() + 60000),
    } })).rejects.toThrow();
    await get(path + '/' + reference, second).expect(404);
    await get('/api/admin/reservations/' + reference, admin).expect(200);
    const list = await get(path).expect(200);
    expect(list.body.items.map((item: { reference: string }) => item.reference)).toContain(reference);
    await post(path + '/holds', hold(), second).expect(409);
    const map = await get(path + '/departures/' + departureId + '/accommodation', second).expect(200);
    expect(map.body.classes[0].units[0].state).toBe('RESERVED');
  });

  it('reconciles allocation changes and snapshots the price accepted during a concurrent update', async () => {
    const key = { departureId_travelClassId: { departureId, travelClassId: slotClassId } };
    await db.departureClassInventory.update({ where: key, data: { capacity: 2 } });
    expect((await db.missionDeparture.findUniqueOrThrow({ where: { id: departureId } })).allocatedCapacity).toBe(2);
    const held = await post(path + '/holds', { ...hold(), position: 2 }, second).expect(201);
    const confirmPath = path + '/holds/' + held.body.id + '/confirm';
    const [confirmation] = await Promise.all([
      post(confirmPath, quote, second),
      db.departureClassInventory.update({ where: key, data: { priceMinor: 26000000n } }),
    ]);
    expect([200, 409]).toContain(confirmation.status);
    if (confirmation.status === 200) {
      expect(confirmation.body.amountMinor).toBe('25000000');
    } else {
      const revised = await post(confirmPath, { ...quote, expectedPriceMinor: '26000000' }, second).expect(200);
      expect(revised.body.amountMinor).toBe('26000000');
    }
    await expect(db.departureClassInventory.update({ where: key, data: { capacity: 1 } })).rejects.toThrow();
    const map = await get(path + '/departures/' + departureId + '/accommodation').expect(200);
    expect(map.body.classes[0].units.map((item: { state: string }) => item.state)).toEqual(['RESERVED', 'RESERVED']);
    const aggregate = await get('/api/missions/earth-orbit-circuit/classes?departureId=' + departureId).expect(200);
    expect(aggregate.body[0]).toMatchObject({ capacity: 2, available: 0, priceMinor: '26000000' });
  });

  it('serializes overlapping parties, expires every unit and confirms six exactly once', async () => {
    const { missionId, passengerCapacity } = await db.missionDeparture.findUniqueOrThrow({ where: { id: departureId } });
    const departureAt = new Date(Date.now() + 45 * 86400000 + Math.floor(Math.random() * 86400000));
    const trip = await db.missionDeparture.create({ data: {
      missionId, spacecraftId: aircraftId, passengerCapacity, departureAt, durationMinutes: 60,
      arrivalAt: new Date(+departureAt + 3600000), currency: 'USD', status: 'SCHEDULED',
    } });
    await db.departureClassInventory.create({ data: {
      missionId, departureId: trip.id, travelClassId: slotClassId, capacity: 6, priceMinor: 25000000,
    } });
    const endpoint = path + '/holds';
    const group = (positions: number[]) => ({ ...hold(), departureId: trip.id, position: positions[0], positions });
    const results = await Promise.all([post(endpoint, group([1, 2])), post(endpoint, group([2, 3]), second)]);
    expect(results.map(r => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    const winner = results[0].status === 201 ? 0 : 1;
    expect(results[winner].body.amountMinor).toBe('50000000');
    const expired = await db.reservation.updateMany({
      where: { departureId: trip.id, status: 'HELD' },
      data: { createdAt: new Date(Date.now() - 20000), expiresAt: new Date(Date.now() - 10000) },
    });
    expect(expired.count).toBe(2);
    await post(endpoint + '/' + results[winner].body.id + '/confirm', {
      ...quote, expectedPriceMinor: '50000000', travelerNames: ['Sam Fixture'],
    }, winner ? second : passenger).expect(410);
    expect(await db.reservationEvent.count({ where: { reservation: { departureId: trip.id }, status: 'EXPIRED' } })).toBe(2);
    const full = await post(endpoint, group([1, 2, 3, 4, 5, 6])).expect(201);
    const confirm = () => post(endpoint + '/' + full.body.id + '/confirm', {
      ...quote, expectedPriceMinor: '150000000', travelerNames: ['Sam', 'Lee', 'Ray', 'Jo', 'Lou'],
    }).expect(200);
    const [first, retry] = await Promise.all([confirm(), confirm()]);
    expect(first.body).toMatchObject({ passengerCount: 6, amountMinor: '150000000', reference: retry.body.reference });
    expect(await db.reservationEvent.count({ where: { reservation: { departureId: trip.id }, status: 'CONFIRMED' } })).toBe(6);
  }, 30000);

  it('requires and assigns a separate private cabin to each of two travelers', async () => {
    const { missionId, passengerCapacity } = await db.missionDeparture.findUniqueOrThrow({ where: { id: departureId } });
    const departureAt = new Date(Date.now() + 46 * 86400000 + Math.floor(Math.random() * 86400000));
    const trip = await db.missionDeparture.create({ data: {
      missionId, spacecraftId: aircraftId, passengerCapacity, departureAt, durationMinutes: 60,
      arrivalAt: new Date(+departureAt + 3600000), currency: 'USD', status: 'SCHEDULED',
    } });
    const suite = await db.travelClass.findUniqueOrThrow({ where: { slug: 'elite-suite' } });
    await db.departureClassInventory.create({ data: {
      missionId, departureId: trip.id, travelClassId: suite.id, capacity: 2, priceMinor: 50000000,
    } });
    const input = { ...hold(), departureId: trip.id, travelClass: suite.slug };
    const endpoint = path + '/holds';
    const one = await post(endpoint, input).expect(201);
    const pair = { ...quote, travelerNames: ['Lee Fixture'], expectedPriceMinor: '100000000' };
    await post(endpoint + '/' + one.body.id + '/confirm', pair).expect(409);
    await release(one.body.id).expect(200);
    const two = await post(endpoint, { ...input, requestId: randomUUID(), positions: [1, 2] }).expect(201);
    const receipt = await post(endpoint + '/' + two.body.id + '/confirm', pair).expect(200);
    expect(receipt.body).toMatchObject({ kind: 'PRIVATE CABIN', amountMinor: '100000000',
      travelers: [{ accommodation: 'C4-01' }, { accommodation: 'C4-02' }] });
  });

  it('holds a whole party atomically, issues one reference, and releases all seats on cancellation', async () => {
    const { missionId, spacecraftId, passengerCapacity } = await db.missionDeparture.findUniqueOrThrow({
      where: { id: departureId },
    });
    const departureAt = new Date(Date.now() + 50 * 86400000 + Math.floor(Math.random() * 86400000));
    const trip = await db.missionDeparture.create({
      data: { missionId, spacecraftId, passengerCapacity, departureAt,
        arrivalAt: new Date(departureAt.getTime() + 3600000), durationMinutes: 60, currency: 'USD', status: 'SCHEDULED' },
    });
    await db.departureClassInventory.create({
      data: { departureId: trip.id, missionId, travelClassId: slotClassId, capacity: 3, priceMinor: 25000000 },
    });
    const endpoint = path + '/holds';
    const groupHold = { ...hold(), departureId: trip.id, positions: [1, 2, 3] };
    await post(endpoint, { ...groupHold, positions: [1, 2, 3, 4, 5, 6, 7] }).expect(400);
    await post(endpoint, { ...groupHold, positions: [1, 1, 2] }).expect(400);
    await post(endpoint, { ...groupHold, positions: [1, 2, 4] }).expect(409);
    const other = await post(endpoint, { ...hold(), departureId: trip.id, position: 2 }, second).expect(201);
    await post(endpoint, groupHold).expect(409);
    expect(await db.reservation.count({ where: { departureId: trip.id, status: 'HELD' } })).toBe(1);
    await release(other.body.id, second).expect(200);
    const created = await post(endpoint, groupHold).expect(201);
    expect(created.body).toMatchObject({ passengerCount: 3, amountMinor: '75000000' });
    const same = await post(endpoint, groupHold).expect(201);
    expect(same.body.id).toBe(created.body.id);
    expect(same.body.expiresAt).toBe(created.body.expiresAt);
    const confirmPath = endpoint + '/' + created.body.id + '/confirm';
    await post(confirmPath, { ...quote, expectedPriceMinor: '75000000' }).expect(409);
    await post(confirmPath, { ...quote, travelerNames: ['Sam Fixture', 'Lee Fixture'] }).expect(409);
    const confirmed = await post(confirmPath, { ...quote, expectedPriceMinor: '75000000',
      travelerNames: ['Sam Fixture', 'Lee Fixture'],
    }).expect(200);
    expect(confirmed.body.travelers).toMatchObject([
      { primary: true, name: 'Reservation Fixture', position: 1 },
      { primary: false, name: 'Sam Fixture', position: 2 },
      { primary: false, name: 'Lee Fixture', position: 3 },
    ]);
    const ticket = path + '/' + confirmed.body.reference;
    await get(ticket, second).expect(404);
    await post(ticket + '/cancel', {}, second).expect(404);
    const map = await get(path + '/departures/' + trip.id + '/accommodation').expect(200);
    expect(map.body.classes[0].units.map((unit: { state: string }) => unit.state)).toEqual(['RESERVED', 'RESERVED', 'RESERVED']);
    const cancelled = await post(ticket + '/cancel', {}).expect(200);
    expect(cancelled.body).toMatchObject({ status: 'CANCELLED', amountMinor: '75000000', canCancel: false });
    await get(ticket, second).expect(404);
    await post(ticket + '/cancel', {}, second).expect(404);
    const history = await get(path, second).expect(200);
    expect(history.body.items).not.toContainEqual(expect.objectContaining({ reference: confirmed.body.reference }));
    const record = await get(ticket).expect(200);
    expect(record.body).toMatchObject({
      status: 'CANCELLED', cancelledAt: expect.any(String), travelers: confirmed.body.travelers,
    });
    await post(ticket + '/cancel', {}).expect(200);
    expect(await db.reservationEvent.count({ where: { reservation: { departureId: trip.id }, status: 'CANCELLED' } })).toBe(3);
    const supply = await get('/api/missions/earth-orbit-circuit/classes?departureId=' + trip.id).expect(200);
    expect(supply.body[0].available).toBe(3);
    const rebooked = await post(endpoint, { ...groupHold, requestId: randomUUID() }, second).expect(201);
    await release(rebooked.body.id, second).expect(200);
    const released = await get(path + '/departures/' + trip.id + '/accommodation').expect(200);
    expect(released.body.classes[0].units.map((unit: { state: string }) => unit.state)).toEqual(['AVAILABLE', 'AVAILABLE', 'AVAILABLE']);
  });
});
