import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CommunicationsService } from '../communications/communications.service.js';
import type {
  Assessment,
  Attendance,
  Booking,
  Registration,
} from './training.dto.js';

type Tx = Prisma.TransactionClient;
const details = { centre: true, instructor: true } as const;
const active = { state: { not: 'CANCELLED' } } as const;
function check(
  valid: unknown,
  message = 'This action is no longer available. Refresh your schedule.',
): asserts valid {
  if (!valid) throw new ConflictException(message);
}

async function traveller(tx: Tx, id: string, userId?: string, write = false) {
  if (write)
    await tx.$queryRaw`SELECT id FROM reservations WHERE id=${id}::uuid FOR UPDATE`;
  const row = await tx.reservation.findFirst({
    where: { id, userId, status: 'CONFIRMED' },
    include: {
      inventory: {
        include: {
          departure: {
            include: {
              mission: {
                include: {
                  destination: true,
                  training: {
                    include: { programme: true },
                    orderBy: { code: 'asc' },
                  },
                },
              },
            },
          },
        },
      },
      bookings: {
        include: {
          session: { include: details },
          events: { select: { state: true, at: true }, orderBy: { id: 'asc' } },
        },
        orderBy: { session: { starts: 'asc' } },
      },
      assessment: true,
    },
  });
  if (!row) throw new NotFoundException('Traveller unavailable.');
  const departure = row.inventory.departure;
  const mission = departure.mission;
  const eligible =
    !row.cancelledAt &&
    departure.status === 'SCHEDULED' &&
    departure.departureAt > new Date() &&
    mission.status === 'SIMULATION' &&
    mission.slug !== 'europa-ice-shell-flyby' &&
    mission.destination.passengerVisible &&
    mission.training.length > 0;
  if (write) check(eligible, 'A confirmed upcoming simulation is required.');
  return { row, departure, eligible, requirements: mission.training };
}

@Injectable()
export class TrainingService {
  constructor(
    private readonly db: PrismaService,
    private readonly communications: CommunicationsService,
  ) {}
  async list(userId: string) {
    const rows = await this.db.reservation.findMany({
      where: { userId, status: 'CONFIRMED', partyLeaderId: null },
      orderBy: [
        { cancelledAt: { sort: 'asc', nulls: 'first' } },
        { createdAt: 'desc' },
      ],
      select: {
        id: true,
        reference: true,
        cancelledAt: true,
        travelerName: true,
        user: { select: { firstName: true, lastName: true } },
        inventory: {
          select: {
            departure: { select: { mission: { select: { name: true } } } },
          },
        },
        partyMembers: {
          select: { id: true, travelerName: true },
          orderBy: { position: 'asc' },
        },
      },
    });
    return rows.map((r) => ({
      reference: r.reference,
      mission: r.inventory.departure.mission.name,
      cancelled: !!r.cancelledAt,
      travellers: [
        {
          id: r.id,
          name: r.travelerName || r.user.firstName + ' ' + r.user.lastName,
        },
        ...r.partyMembers.map((t) => ({ id: t.id, name: t.travelerName })),
      ],
    }));
  }

  async dashboard(id: string, userId: string) {
    const { row, requirements, eligible } = await traveller(
      this.db,
      id,
      userId,
    );
    const programmes = requirements.map(({ programme, mandatory }) => ({
      ...programme,
      mandatory,
      completed: row.bookings.some(
        (b) => b.session.code === programme.code && b.state === 'COMPLETED',
      ),
    }));
    const required = programmes.filter((p) => p.mandatory);
    const done = required.filter((p) => p.completed).length;
    return {
      eligible,
      programmes,
      done,
      total: required.length,
      percent: required.length ? Math.round((100 * done) / required.length) : 0,
      medical: row.assessment?.state ?? 'NOT_STARTED',
      bookings: row.bookings.map(({ id, session, state, events }) => ({
        id,
        session,
        state,
        events,
        editable:
          eligible &&
          state === 'SCHEDULED' &&
          !session.cancelled &&
          session.starts > new Date(),
      })),
    };
  }

  async sessions(id: string, userId: string, code: string) {
    const { eligible, requirements, departure } = await traveller(
      this.db,
      id,
      userId,
    );
    check(
      eligible && requirements.some((r) => r.code === code),
      'Programme unavailable for this journey.',
    );
    const rows = await this.db.trainingSession.findMany({
      where: {
        code,
        cancelled: false,
        starts: { gt: new Date() },
        ends: { lte: departure.departureAt },
      },
      include: {
        ...details,
        _count: { select: { bookings: { where: active } } },
      },
      orderBy: { starts: 'asc' },
      take: 50,
    });
    return rows.map(({ _count, ...s }) => ({
      ...s,
      remaining: s.capacity - _count.bookings,
      status: s.capacity > _count.bookings ? 'AVAILABLE' : 'FULL',
    }));
  }

  register(id: string, userId: string, input: Registration) {
    return this.db.$transaction(async (tx) => {
      const { row, departure, requirements } = await traveller(
        tx,
        id,
        userId,
        true,
      );
      const { sessionId, requestId, replace } = input;
      const prior = row.bookings.find((b) => b.id === requestId);
      if (prior) {
        check(prior.sessionId === sessionId);
        return { bookingId: prior.id };
      }
      await tx.$queryRaw`SELECT id FROM "TrainingSession" WHERE id=${sessionId}::uuid FOR UPDATE`;
      const s = await tx.trainingSession.findUnique({
        where: { id: sessionId },
      });
      const now = new Date();
      check(
        s && !s.cancelled && s.starts > now && s.ends <= departure.departureAt,
      );
      const requirement = requirements.find((r) => r.code === s.code);
      check(requirement, 'Incompatible programme.');
      const prerequisite = requirement.programme.prerequisite;
      check(
        !prerequisite ||
          row.bookings.some(
            (b) => b.session.code === prerequisite && b.state === 'COMPLETED',
          ),
        'Complete the prerequisite first.',
      );
      if (replace) {
        const old = row.bookings.find((b) => b.id === replace);
        check(
          old &&
            old.state === 'SCHEDULED' &&
            old.session.starts > now &&
            old.session.code === s.code &&
            old.sessionId !== s.id,
        );
        await this.record(tx, replace, userId, 'CANCELLED');
      }
      for (const b of row.bookings) {
        if (b.id === replace || b.state === 'CANCELLED' || b.state === 'MISSED')
          continue;
        check(b.session.code !== s.code, 'Already registered or completed.');
        check(
          b.session.ends <= s.starts || b.session.starts >= s.ends,
          'Sessions overlap.',
        );
      }
      check(
        (await tx.enrolment.count({ where: { sessionId, ...active } })) <
          s.capacity,
        'Session is full.',
      );
      await tx.enrolment.create({
        data: {
          id: requestId,
          reservationId: id,
          sessionId,
          events: { create: { actorId: userId, state: 'SCHEDULED' } },
        },
      });
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'training-booking:' + requestId,
        category: 'TRAINING',
        title: 'Training session booked',
        body: 'Your simulated training session is scheduled. Review its time and location in Training.',
        href: '/dashboard?panel=training',
      });
      return { bookingId: requestId };
    });
  }

  private async record(
    tx: Tx,
    id: string,
    actorId: string,
    state: Attendance['state'] | 'CANCELLED',
  ) {
    await tx.enrolment.update({
      where: { id },
      data: { state, events: { create: { actorId, state } } },
    });
  }
  change(
    id: string,
    actor: string,
    input: Booking,
    state: Attendance['state'] | 'CANCELLED',
  ) {
    return this.db.$transaction(async (tx) => {
      const { row } = await traveller(
        tx,
        id,
        state === 'CANCELLED' ? actor : undefined,
        true,
      );
      const b = row.bookings.find((b) => b.id === input.bookingId);
      if (!b) throw new NotFoundException();
      if (b.state === state) return { state };
      const now = new Date();
      const scheduled = b.state === 'SCHEDULED';
      const { starts, ends, cancelled } = b.session;
      check(
        !cancelled &&
          ((state === 'CANCELLED' && scheduled && now < starts) ||
            (state === 'IN_PROGRESS' &&
              scheduled &&
              now >= starts &&
              now < ends) ||
            (state === 'MISSED' && scheduled && now >= ends) ||
            (state === 'COMPLETED' &&
              b.state === 'IN_PROGRESS' &&
              now >= ends)),
      );
      await this.record(tx, b.id, actor, state);
      await this.communications.notify(tx, {
        userId: row.userId,
        dedupeKey: 'training-state:' + b.id + ':' + state,
        category: 'TRAINING',
        title: 'Training status updated',
        body: 'A simulated training session status changed to ' + state.toLowerCase().replaceAll('_', ' ') + '.',
        href: '/dashboard?panel=training',
      });
      return { state };
    });
  }

  assess(id: string, actorId: string, state: Assessment['state']) {
    return this.db.$transaction(async (tx) => {
      const { row } = await traveller(tx, id, undefined, true);
      const current = row.assessment?.state ?? 'NOT_STARTED';
      if (current === state) return { state };
      check(
        state === 'PENDING_REVIEW'
          ? current === 'NOT_STARTED' || current === 'DEMO_FOLLOW_UP_REQUIRED'
          : current === 'PENDING_REVIEW',
      );
      const data = { state, events: { create: { actorId, state } } };
      await tx.demoAssessment.upsert({
        where: { reservationId: id },
        create: { reservationId: id, ...data },
        update: data,
      });
      await this.communications.notify(tx, {
        userId: row.userId,
        dedupeKey: 'training-assessment:' + id + ':' + state,
        category: 'TRAINING',
        title: 'Readiness review updated',
        body: 'Your simulated readiness review is now ' + state.toLowerCase().replaceAll('_', ' ') + '.',
        href: '/dashboard?panel=training',
      });
      return { state };
    });
  }
}
