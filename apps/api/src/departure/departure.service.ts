import {
  hospitalityCatalogue,
  hospitalityIncluded,
  hospitalityRequestAllowed,
  hospitalityTransition,
} from './hospitality.rules.js';
import type {
  PreferenceInput,
  HospitalityInput,
  HospitalityStatusInput,
} from './departure.dto.js';
import {
  experienceEntitlements,
  experienceAccess,
  departureTimeline,
} from './experience.rules.js';
import { randomBytes } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { ChecklistInput, BaggageInput } from './departure.dto.js';
import {
  baggageAllowance,
  validBaggage,
  boardingWindow,
  boardingEligible,
} from './boarding.rules.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CommunicationsService } from '../communications/communications.service.js';
import { checkInWindow, readiness } from './departure.rules.js';

@Injectable()
export class DepartureService {
  constructor(
    private readonly db: PrismaService,
    private readonly communications: CommunicationsService,
  ) {}

  private enabled() {
    if (process.env.ORVIA_DEPARTURE_ENABLED !== 'true') {
      throw new NotFoundException();
    }

  }

  async list(userId: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;
      return this.snapshot(tx, userId);
    });
  }

  private async snapshot(tx: Prisma.TransactionClient, userId: string, leaderId?: string) {
    const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
      SELECT clock_timestamp() AS now
    `;

      const rows = await tx.reservation.findMany({
        where: {
          userId,
          status: 'CONFIRMED',
          partyLeaderId: null,
          id: leaderId,
        },
        orderBy: { inventory: { departure: { departureAt: 'asc' } } },
        take: 100,
        include: {
          user: { select: { firstName: true, lastName: true } },
          paymentAttempts: { where: { outcome: 'SUCCEEDED' } },
          bookings: { include: { session: true } },
          assessment: true,
          departureChecklist: true,
          passengerCheckIn: { include: { boardingPass: true } },
          baggage: true,
          preferences: true,
          hospitalityRequests: { orderBy: { createdAt: 'desc' }, take: 50 },
          partyMembers: {
            orderBy: { position: 'asc' },
            include: {
              bookings: { include: { session: true } },
              assessment: true,
          departureChecklist: true,
          passengerCheckIn: { include: { boardingPass: true } },
          baggage: true,
          preferences: true,
          hospitalityRequests: { orderBy: { createdAt: 'desc' }, take: 50 },
            },
          },
          inventory: {
            include: {
              departure: {
                include: {
                  spacecraft: { include: { facilities: true, cabin: true } },
                  mission: {
                    include: {
                      destination: true,
                      itinerary: { orderBy: { position: 'asc' } },
                      training: { include: { programme: true } },
                    },
                  },
                },
              },
              missionClass: { include: { travelClass: true } },
            },
          },
        },
      });

      return {
        simulation: true,
        serverTime: now,
        items: rows.map(row => {
          const d = row.inventory.departure;
          const mission = d.mission;
          const travelClass = row.inventory.missionClass.travelClass;
          const people = [row, ...row.partyMembers];

          const amount = people.reduce(
            (sum, person) => sum + (person.amountMinor ?? 0n),
            0n,
          );

          const paid = row.paymentAttempts.reduce(
            (sum, attempt) => sum + attempt.amount,
            0n,
          );

          const paymentComplete = amount > 0n &&
            amount === paid &&
            people.every(person =>
              person.currency === 'USD' &&
              person.amountMinor !== null &&
              person.amountMinor > 0n
            ) &&
            row.paymentAttempts.every(attempt => attempt.currency === 'USD');

          const active =
            d.status === 'SCHEDULED' &&
            d.departureAt > now &&
            mission.status === 'SIMULATION' &&
            mission.slug !== 'europa-ice-shell-flyby' &&
            mission.destination.passengerVisible &&
            people.every(person =>
              person.status === 'CONFIRMED' && !person.cancelledAt
            );

          const required = mission.training.filter(item => item.mandatory);
          const window = checkInWindow(now, d.departureAt);
          const boarding = boardingWindow(now, d.departureAt);

          return {
            id: row.id,
            reference: row.reference,
            mission: mission.name,
            destination: mission.destination.name,
            spacecraft: d.spacecraft.name,
            departureAt: d.departureAt,
            arrivalAt: d.arrivalAt,
            travelClass: {
              name: travelClass.name,
              rank: travelClass.rank,
              slug: travelClass.slug,
              hospitality: travelClass.hospitality,
              storage: travelClass.storage,
            },
            cancelled: Boolean(row.cancelledAt),
            active,
            payment: {
              currency: 'USD',
              total: amount.toString(),
              paid: paid.toString(),
              balance: (amount - paid).toString(),
              complete: paymentComplete,
            },
            window,
            boardingWindow: boarding,
            spaceport: {
              simulation: true,
              name: 'ORVIA Departure Spaceport',
              description: 'Conceptual spaceport experience. No real-world terminal or gate assignment.',
              timeline: departureTimeline(d.departureAt),
            },
            itinerary: mission.itinerary.map(stop => ({
              position: stop.position,
              title: stop.title,
              detail: stop.detail,
            })),
            cabin: {
              spacecraft: d.spacecraft.name,
              configuration: d.spacecraft.cabin?.name ?? null,
              travelClass: travelClass.name,
              accommodation: row.inventory.missionClass.accommodation,
              privacy: travelClass.privacy,
              observation: travelClass.observation,
              hospitality: travelClass.hospitality,
              concierge: travelClass.concierge,
              storage: travelClass.storage,
            },
            travellers: people.map((person, index) => {
              const programmes = required.map(item => ({
                code: item.code,
                title: item.programme.title,
                complete: person.bookings.some(booking =>
                  booking.state === 'COMPLETED' &&
                  !booking.session.cancelled &&
                  booking.session.ends <= now &&
                  booking.session.code === item.code
                ),
              }));

              const progress = readiness({
                reservation: active,
                payment: paymentComplete,
                training: mission.training.length > 0 && programmes.every(item => item.complete),
                assessment: person.assessment?.state === 'DEMO_ASSESSMENT_COMPLETED',
              });

              const checklist = {
                simulationAcknowledged: person.departureChecklist?.simulationAcknowledged ?? false,
                itineraryReviewed: person.departureChecklist?.itineraryReviewed ?? false,
                departureInstructionsReviewed: person.departureChecklist?.departureInstructionsReviewed ?? false,
              };

              const preparationComplete = Object.values(checklist).every(Boolean);

              const allowance = baggageAllowance(travelClass.rank);

              const baggageComplete = Boolean(
                person.baggage?.acknowledged &&
                validBaggage(
                  travelClass.rank,
                  person.baggage.bags,
                  person.baggage.weightGrams,
                ),
              );

              const pass = person.passengerCheckIn?.boardingPass;

              const passValid =
                active &&
                progress.ready &&
                preparationComplete &&
                baggageComplete &&
                Boolean(person.passengerCheckIn) &&
                pass?.state === 'ISSUED' &&
                boarding.state !== 'CLOSED';

              return {
                id: person.id,
                checklist,
                preparationComplete,
                preferences: person.preferences ? {
                  meal: person.preferences.meal,
                  beverage: person.preferences.beverage,
                  lighting: person.preferences.lighting,
                  temperature: person.preferences.temperature,
                  entertainment: person.preferences.entertainment,
                  quietRest: person.preferences.quietRest,
                } : {
                  meal: 'NO_PREFERENCE',
                  beverage: 'NO_PREFERENCE',
                  lighting: 'STANDARD',
                  temperature: 'STANDARD',
                  entertainment: 'NO_PREFERENCE',
                  quietRest: false,
                },
                preferencesSaved: Boolean(person.preferences),
                canEditPreferences: active &&
                  person.passengerCheckIn?.boardingPass?.state !== 'BOARDED',
                hospitality: hospitalityCatalogue(travelClass.rank).map(service => ({
                  ...service,
                  canRequest: hospitalityRequestAllowed({
                    active,
                    ready: progress.ready,
                    prepared: preparationComplete,
                    checkedIn: Boolean(person.passengerCheckIn),
                    included: service.included,
                    now,
                    departureAt: d.departureAt,
                  }) && !person.hospitalityRequests.some(request =>
                    request.serviceCode === service.code &&
                    (request.status === 'REQUESTED' || request.status === 'ACCEPTED')
                  ),
                })),
                hospitalityRequests: person.hospitalityRequests.map(request => ({
                  id: request.id,
                  serviceCode: request.serviceCode,
                  status: request.status,
                  createdAt: request.createdAt,
                  updatedAt: request.updatedAt,
                })),
                experience: experienceEntitlements(travelClass.rank).map(service => ({
                  ...service,
                  access: experienceAccess({
                    included: service.included,
                    active,
                    ready: progress.ready && preparationComplete,
                    checkedIn: Boolean(person.passengerCheckIn),
                    now,
                    departureAt: d.departureAt,
                  }),
                })),
                baggage: {
                  bags: person.baggage?.bags ?? 0,
                  weightGrams: person.baggage?.weightGrams ?? 0,
                  acknowledged: person.baggage?.acknowledged ?? false,
                  complete: baggageComplete,
                  allowance,
                },
                boardingPass: pass ? {
                  reference: pass.reference,
                  state: pass.state,
                  issuedAt: pass.issuedAt,
                  boardedAt: pass.boardedAt,
                  invalidatedAt: pass.invalidatedAt,
                  valid: passValid,
                } : null,
                canIssueBoardingPass:
                  active &&
                  progress.ready &&
                  preparationComplete &&
                  baggageComplete &&
                  Boolean(person.passengerCheckIn) &&
                  boarding.state !== 'CLOSED' &&
                  !pass,
                checkIn: person.passengerCheckIn ? {
                  reference: person.passengerCheckIn.reference,
                  checkedInAt: person.passengerCheckIn.checkedInAt,
                  valid: active && progress.ready && preparationComplete,
                } : null,
                canCheckIn: active && progress.ready && preparationComplete &&
                  window.open && !person.passengerCheckIn,
                name: person.travelerName ??
                  (index === 0
                    ? row.user.firstName + ' ' + row.user.lastName
                    : 'Additional traveller'),
                accommodation:
                  'C' + travelClass.rank + '-' +
                  String(person.position).padStart(2, '0'),
                programmes,
                assessment: person.assessment?.state ?? 'NOT_STARTED',
                readiness: progress,
                baseCheckInEligible: active && progress.ready && window.open,
              };
            }),
            facilities: d.spacecraft.facilities.map(item => ({
              label: item.label,
              detail: item.detail,
            })),
          };
        }),
      };
  }

  private async lockTraveller(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;

    const rows = await tx.$queryRaw<{ id: string; leaderId: string }[]>`
      SELECT id, COALESCE("partyLeaderId", id) AS "leaderId"
      FROM reservations
      WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid
      FOR UPDATE
    `;

    if (!rows.length) {
      throw new NotFoundException('Traveller unavailable.');
    }

    const leaderId = rows[0].leaderId;

    await tx.$queryRaw`
      SELECT r.id FROM reservations r
      WHERE r.id = ${leaderId}::uuid OR r."partyLeaderId" = ${leaderId}::uuid
      ORDER BY r.id FOR UPDATE
    `;

    await tx.$queryRaw`
      SELECT d.id FROM reservations r
      JOIN mission_departures d ON d.id = r."departureId"
      JOIN missions m ON m.id = d."missionId"
      JOIN destinations w ON w.id = m."destinationId"
      WHERE r.id = ${id}::uuid
      FOR SHARE OF d, m, w
    `;

    const data = await this.snapshot(tx, userId, leaderId);
    const journey = data.items[0];
    const traveller = journey?.travellers.find(item => item.id === id);

    if (!journey || !traveller) {
      throw new NotFoundException('Traveller unavailable.');
    }

    return { journey, traveller };
  }

  async saveChecklist(userId: string, id: string, input: ChecklistInput) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      if (!journey.active || traveller.checkIn) {
        throw new ConflictException('Preparation can no longer be modified.');
      }

      const acknowledgements = {
        simulationAcknowledged: input.simulationAcknowledged,
        itineraryReviewed: input.itineraryReviewed,
        departureInstructionsReviewed: input.departureInstructionsReviewed,
      };

      const checklist = await tx.departureChecklist.upsert({
        where: { reservationId: id },
        create: { reservationId: id, ...acknowledgements },
        update: acknowledgements,
      });

      return {
        reservationId: id,
        checklist: {
          simulationAcknowledged: checklist.simulationAcknowledged,
          itineraryReviewed: checklist.itineraryReviewed,
          departureInstructionsReviewed: checklist.departureInstructionsReviewed,
        },
        preparationComplete:
          checklist.simulationAcknowledged &&
          checklist.itineraryReviewed &&
          checklist.departureInstructionsReviewed,
      };
    });
  }

  async checkIn(userId: string, id: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      if (!journey.active || !traveller.readiness.ready ||
          !traveller.preparationComplete) {
        throw new ConflictException('Complete all readiness and preparation requirements.');
      }

      const existing = await tx.passengerCheckIn.findUnique({
        where: { reservationId: id },
      });

      if (existing) {
        return {
          reference: existing.reference,
          checkedInAt: existing.checkedInAt,
          simulation: true,
        };
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      if (!checkInWindow(now, journey.departureAt).open) {
        throw new ConflictException('Digital check-in is outside the available time window.');
      }

      const checkedIn = await tx.passengerCheckIn.create({
        data: {
          reservationId: id,
          reference: 'ORV-CI-' + randomBytes(12).toString('hex').toUpperCase(),
          checkedInAt: now,
          events: {
            create: {
              actorId: userId,
              action: 'CHECKED_IN',
              occurredAt: now,
            },
          },
        },
      });
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'check-in:' + id,
        category: 'CHECK_IN',
        title: 'Digital check-in complete',
        body: 'Your simulated passenger check-in is complete. Review boarding details in Departure & hospitality.',
        href: '/dashboard?panel=departure',
      });

      return {
        reference: checkedIn.reference,
        checkedInAt: checkedIn.checkedInAt,
        simulation: true,
      };
    });
  }


  async saveBaggage(userId: string, id: string, input: BaggageInput) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      if (!journey.active ||
          traveller.boardingPass ||
          journey.boardingWindow.state === 'CLOSED') {
        throw new ConflictException('Baggage declaration can no longer be modified.');
      }

      if (!validBaggage(
        journey.travelClass.rank,
        input.bags,
        input.weightGrams,
      )) {
        throw new ConflictException('Baggage exceeds the permitted travel class allowance.');
      }

      const data = {
        bags: input.bags,
        weightGrams: input.weightGrams,
        acknowledged: input.acknowledged,
      };

      const baggage = await tx.passengerBaggage.upsert({
        where: { reservationId: id },
        create: { reservationId: id, ...data },
        update: data,
      });

      return {
        reservationId: id,
        bags: baggage.bags,
        weightGrams: baggage.weightGrams,
        acknowledged: baggage.acknowledged,
        complete: baggage.acknowledged,
        allowance: baggageAllowance(journey.travelClass.rank),
      };
    });
  }

  async issueBoardingPass(userId: string, id: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      if (!journey.active ||
          !traveller.readiness.ready ||
          !traveller.preparationComplete ||
          !traveller.checkIn?.valid ||
          !traveller.baggage.complete) {
        throw new ConflictException('Complete check-in, readiness and baggage requirements.');
      }

      const existing = await tx.boardingPass.findUnique({
        where: { reservationId: id },
      });

      if (existing && existing.state !== 'ISSUED') {
        throw new ConflictException('This boarding pass is no longer issuable.');
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      if (boardingWindow(now, journey.departureAt).state === 'CLOSED') {
        throw new ConflictException('Boarding pass issuance has closed.');
      }

      const pass = existing ?? await tx.boardingPass.create({
        data: {
          reservationId: id,
          reference: 'ORV-BP-' + randomBytes(12).toString('hex').toUpperCase(),
          issuedAt: now,
          events: {
            create: {
              actorId: userId,
              action: 'ISSUED',
              occurredAt: now,
            },
          },
        },
      });
      if (!existing) {
        await this.communications.notify(tx, {
          userId,
          dedupeKey: 'boarding-pass-issued:' + id,
          category: 'BOARDING',
          title: 'Digital boarding pass issued',
          body: 'A simulated boarding pass is available in Departure & hospitality.',
          href: '/dashboard?panel=departure',
        });
      }

      return {
        simulation: true,
        reference: pass.reference,
        qrPayload: pass.reference,
        state: pass.state,
        issuedAt: pass.issuedAt,
      };
    });
  }

  async getBoardingPass(userId: string, id: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      const pass = traveller.boardingPass;

      if (!pass) {
        throw new NotFoundException('Boarding pass unavailable.');
      }

      return {
        simulation: true,
        ...pass,
        qrPayload: pass.valid ? pass.reference : null,
        passenger: traveller.name,
        accommodation: traveller.accommodation,
        referenceNumber: journey.reference,
        mission: journey.mission,
        destination: journey.destination,
        spacecraft: journey.spacecraft,
        travelClass: journey.travelClass.name,
        departureAt: journey.departureAt,
        boardingWindow: journey.boardingWindow,
      };
    });
  }

  private async boardingOwner(
    tx: Prisma.TransactionClient,
    reference: string,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;

    const rows = await tx.$queryRaw<{
      reservationId: string;
      userId: string;
    }[]>`
      SELECT b."reservationId", r."userId"
      FROM "BoardingPass" b
      JOIN reservations r ON r.id = b."reservationId"
      WHERE b.reference = ${reference}
    `;

    if (!rows.length) {
      throw new NotFoundException('Boarding pass unavailable.');
    }

    return rows[0];
  }

  async verifyBoarding(actorId: string, reference: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const owner = await this.boardingOwner(tx, reference);

      const { journey, traveller } = await this.lockTraveller(
        tx,
        owner.userId,
        owner.reservationId,
      );

      const pass = await tx.boardingPass.findUniqueOrThrow({
        where: { reservationId: owner.reservationId },
      });

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      if (!boardingEligible({
        active: journey.active,
        readiness: traveller.readiness.ready,
        preparation: traveller.preparationComplete,
        checkIn: Boolean(traveller.checkIn?.valid),
        baggage: traveller.baggage.complete,
        state: pass.state,
        windowOpen: boardingWindow(now, journey.departureAt).open,
      })) {
        throw new ConflictException('Boarding requirements are not satisfied or the pass has already been used.');
      }

      const updated = await tx.boardingPass.update({
        where: { reservationId: owner.reservationId },
        data: {
          state: 'BOARDED',
          boardedAt: now,
          events: {
            create: {
              actorId,
              action: 'BOARDED',
              occurredAt: now,
            },
          },
        },
      });
      await this.communications.notify(tx, {
        userId: owner.userId,
        dedupeKey: 'boarding-complete:' + owner.reservationId,
        category: 'BOARDING',
        title: 'Passenger boarded',
        body: 'Your simulated boarding event is recorded.',
        href: '/dashboard?panel=departure',
      });

      return {
        simulation: true,
        verified: true,
        reference: updated.reference,
        state: updated.state,
        boardedAt: updated.boardedAt,
        passenger: traveller.name,
        accommodation: traveller.accommodation,
        mission: journey.mission,
      };
    });
  }

  async invalidateBoarding(actorId: string, reference: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const owner = await this.boardingOwner(tx, reference);

      const pass = await tx.boardingPass.findUniqueOrThrow({
        where: { reservationId: owner.reservationId },
      });

      if (pass.state === 'BOARDED') {
        throw new ConflictException('A completed boarding event cannot be invalidated.');
      }

      if (pass.state === 'INVALIDATED') {
        return {
          reference: pass.reference,
          state: pass.state,
          invalidatedAt: pass.invalidatedAt,
        };
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      const updated = await tx.boardingPass.update({
        where: { reservationId: owner.reservationId },
        data: {
          state: 'INVALIDATED',
          invalidatedAt: now,
          events: {
            create: {
              actorId,
              action: 'INVALIDATED',
              occurredAt: now,
            },
          },
        },
      });
      await this.communications.notify(tx, {
        userId: owner.userId,
        dedupeKey: 'boarding-invalidated:' + owner.reservationId,
        category: 'BOARDING',
        title: 'Boarding pass invalidated',
        body: 'Your simulated boarding pass is no longer valid. Review your journey in Departure & hospitality.',
        href: '/dashboard?panel=departure',
      });

      return {
        simulation: true,
        reference: updated.reference,
        state: updated.state,
        invalidatedAt: updated.invalidatedAt,
      };
    });
  }


  async savePreferences(userId: string, id: string, input: PreferenceInput) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      if (!journey.active || traveller.boardingPass?.state === 'BOARDED') {
        throw new ConflictException('Passenger preferences can no longer be modified.');
      }

      const data = {
        meal: input.meal,
        beverage: input.beverage,
        lighting: input.lighting,
        temperature: input.temperature,
        entertainment: input.entertainment,
        quietRest: input.quietRest,
      };

      return tx.passengerPreference.upsert({
        where: { reservationId: id },
        create: { reservationId: id, ...data },
        update: data,
      });
    });
  }

  async requestHospitality(userId: string, id: string, input: HospitalityInput) {
    this.enabled();

    return this.db.$transaction(async tx => {
      const { journey, traveller } = await this.lockTraveller(tx, userId, id);

      const previous = await tx.hospitalityRequest.findUnique({
        where: {
          reservationId_requestId: {
            reservationId: id,
            requestId: input.requestId,
          },
        },
      });

      if (previous) {
        if (previous.serviceCode !== input.serviceCode) {
          throw new ConflictException('This request identifier has already been used.');
        }

        return previous;
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      if (!hospitalityRequestAllowed({
        active: journey.active,
        ready: traveller.readiness.ready,
        prepared: traveller.preparationComplete,
        checkedIn: Boolean(traveller.checkIn?.valid),
        included: hospitalityIncluded(
          journey.travelClass.rank,
          input.serviceCode,
        ),
        now,
        departureAt: journey.departureAt,
      })) {
        throw new ConflictException('This hospitality service is not currently available.');
      }

      const existing = await tx.hospitalityRequest.findFirst({
        where: {
          reservationId: id,
          serviceCode: input.serviceCode,
          status: { in: ['REQUESTED', 'ACCEPTED'] },
        },
      });

      if (existing) {
        throw new ConflictException('An active request already exists for this service.');
      }

      return tx.hospitalityRequest.create({
        data: {
          reservationId: id,
          requestId: input.requestId,
          serviceCode: input.serviceCode,
          status: 'REQUESTED',
          createdAt: now,
          events: {
            create: {
              actorId: userId,
              status: 'REQUESTED',
              occurredAt: now,
            },
          },
        },
      });
    });
  }

  async cancelHospitality(userId: string, id: string, requestId: string) {
    this.enabled();

    return this.db.$transaction(async tx => {
      await this.lockTraveller(tx, userId, id);

      const request = await tx.hospitalityRequest.findFirst({
        where: { id: requestId, reservationId: id },
      });

      if (!request) {
        throw new NotFoundException('Hospitality request unavailable.');
      }

      if (request.status === 'CANCELLED') {
        return request;
      }

      if (!hospitalityTransition(request.status, 'CANCELLED', false)) {
        throw new ConflictException('This request requires staff assistance.');
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      return tx.hospitalityRequest.update({
        where: { id: request.id },
        data: {
          status: 'CANCELLED',
          events: {
            create: {
              actorId: userId,
              status: 'CANCELLED',
              occurredAt: now,
            },
          },
        },
      });
    });
  }

  async hospitalityQueue() {
    this.enabled();

    const requests = await this.db.hospitalityRequest.findMany({
      where: {
        status: { in: ['REQUESTED', 'ACCEPTED'] },
      },
      orderBy: [
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      take: 100,
      select: {
        id: true,
        serviceCode: true,
        status: true,
        createdAt: true,
        reservation: {
          select: {
            id: true,
            travelerName: true,
            reference: true,
            cancelledAt: true,
            status: true,
            inventory: {
              select: {
                departure: {
                  select: {
                    departureAt: true,
                    status: true,
                    mission: { select: { name: true } },
                  },
                },
                missionClass: {
                  select: {
                    travelClass: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    return {
      simulation: true,
      items: requests,
    };
  }

  async updateHospitality(actorId: string, input: HospitalityStatusInput) {
    this.enabled();

    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;

      const request = await tx.hospitalityRequest.findUnique({
        where: { id: input.id },
        include: {
          reservation: {
            select: { id: true, userId: true },
          },
        },
      });

      if (!request) {
        throw new NotFoundException('Hospitality request unavailable.');
      }

      const { journey, traveller } = await this.lockTraveller(
        tx,
        request.reservation.userId,
        request.reservationId,
      );

      if (request.status === input.status) {
        return {
          id: request.id,
          status: request.status,
          updatedAt: request.updatedAt,
        };
      }

      if (!hospitalityTransition(request.status, input.status, true)) {
        throw new ConflictException('Invalid hospitality status transition.');
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now
      `;

      if (input.status !== 'CANCELLED' && !hospitalityRequestAllowed({
        active: journey.active,
        ready: traveller.readiness.ready,
        prepared: traveller.preparationComplete,
        checkedIn: Boolean(traveller.checkIn?.valid),
        included: hospitalityIncluded(
          journey.travelClass.rank,
          request.serviceCode,
        ),
        now,
        departureAt: journey.departureAt,
      })) {
        throw new ConflictException('Passenger eligibility has changed. Cancel the request instead.');
      }

      const updated = await tx.hospitalityRequest.update({
        where: { id: request.id },
        data: {
          status: input.status,
          events: {
            create: {
              actorId,
              status: input.status,
              occurredAt: now,
            },
          },
        },
      });

      return {
        id: updated.id,
        status: updated.status,
        updatedAt: updated.updatedAt,
      };
    });
  }
}
