import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, PaymentAttempt } from '../generated/prisma/client.js';
import { CommerceService, clock } from './commerce.service.js';
import { schedule } from './schedule.js';
import type { Pay, Refund } from './billing.controller.js';
import { RefundService } from './refund.service.js';
import { CommunicationsService } from '../communications/communications.service.js';
import { reservationFinancialBalance } from './financial-reconciliation.js';

type Tx = Prisma.TransactionClient;
function check(valid: unknown): asserts valid {
  if (!valid)
    throw new ConflictException(
      'Payment no longer matches the available balance or deadline. Refresh Billing.',
    );
}
function record(a: PaymentAttempt) {
  return {
    ...a,
    total: String(a.total),
    amount: String(a.amount),
    balance: String(a.balance),
  };
}
async function resources(tx: Tx, userId: string, now: Date, only?: Pay) {
  const trips =
    only?.kind === 'order'
      ? []
      : await tx.reservation.findMany({
          where: {
            userId,
            id: only?.id,
            partyLeaderId: null,
            status: 'CONFIRMED',
          },
          include: {
            partyMembers: true,
            paymentPlan: {
              include: { dues: { orderBy: { sequence: 'asc' } } },
            },
            changesTo: { select: { transferredCreditMinor: true } },
            changesFrom: { select: { transferredCreditMinor: true } },
            inventory: {
              include: {
                departure: { include: { mission: true } },
                missionClass: { include: { travelClass: true } },
              },
            },
          },
        });
  const orders =
    only?.kind === 'trip'
      ? []
      : await tx.storeOrder.findMany({
          where: { userId, reference: only?.id },
          include: { lines: { orderBy: { sku: 'asc' } } },
        });
  const history = await tx.paymentAttempt.findMany({
    where: {
      userId,
      ...(only
        ? only.kind === 'trip'
          ? { reservationId: only.id }
          : { orderId: only.id }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  const refunds = await tx.refundRecord.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      paymentAttempt: { select: { snapshot: true, createdAt: true } },
    },
  });
  const items = [
    ...trips.map((r) => {
      const d = r.inventory.departure,
        people = [r, ...r.partyMembers],
        plan = r.paymentPlan;
      const total = people.reduce((s, p) => s + (p.amountMinor ?? 0n), 0n);
      const deadline =
        plan && plan.parts > 1
          ? plan.dues[plan.parts - 1].dueAt
          : d.departureAt;
      const state = r.cancelledAt
        ? 'CANCELLED'
        : deadline <= now
          ? 'EXPIRED'
          : d.status === 'SCHEDULED' &&
              d.mission.status === 'SIMULATION' &&
              people.every(
                (p) =>
                  p.currency === 'USD' &&
                  p.status === 'CONFIRMED' &&
                  !p.cancelledAt &&
                  p.amountMinor &&
                  p.amountMinor > 0n,
              )
            ? 'OPEN'
            : 'UNAVAILABLE';
      const choices = plan
        ? [plan.dues]
        : [1, 2, 3]
            .map((n) =>
              schedule(
                total,
                n,
                now,
                d.departureAt,
                Number(process.env.ORVIA_FINAL_DAYS ?? 7),
              ),
            )
            .filter((a) => a.length);
      return {
        kind: 'trip',
        id: r.id,
        reference: r.reference ?? r.id,
        title: d.mission.name,
        total,
        deadline,
        state,
        choices,
        locked: !!plan,
        transferredCreditMinor: r.changesTo.reduce(
          (sum, change) => sum + change.transferredCreditMinor,
          0n,
        ),
        transferredOutMinor: r.changesFrom.reduce(
          (sum, change) => sum + change.transferredCreditMinor,
          0n,
        ),
        lines: people.map((p) => ({
          name:
            r.inventory.missionClass.travelClass.name +
            ' / position ' +
            p.position,
          quantity: 1,
          price: String(p.amountMinor ?? 0),
        })),
      };
    }),
    ...orders.map((o) => ({
      kind: 'order',
      transferredCreditMinor: 0n,
      transferredOutMinor: 0n,
      id: o.reference,
      reference: o.reference,
      title: 'Space Store',
      total: BigInt(o.totalMinor),
      deadline: o.expiresAt,
      state:
        o.state === 'PENDING_PAYMENT'
          ? o.expiresAt > now && o.currency === 'USD'
            ? 'OPEN'
            : 'EXPIRED'
          : String(o.state),
      choices: [
        [{ sequence: 1, amount: BigInt(o.totalMinor), dueAt: o.expiresAt }],
      ],
      locked: true,
      lines: o.lines.map((l) => ({
        name: l.name + ' / ' + l.label,
        price: String(l.priceMinor),
        quantity: l.quantity,
      })),
    })),
  ].map((x) => {
    const paid = history.filter(
      (a) =>
        (a.reservationId ?? a.orderId) === x.id && a.outcome === 'SUCCEEDED',
    );
    const refunded = refunds
      .filter((refund) => (refund.reservationId ?? refund.orderId) === x.id)
      .reduce((sum, refund) => sum + refund.amountMinor, 0n);
    const transferredCredit = x.transferredCreditMinor;
    const closed = [
      'CANCELLED', 'EXPIRED', 'PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED',
      'REFUNDED', 'FULFILLED',
    ].includes(x.state);
    const { netFundedMinor: netPaid, balanceMinor: balance } =
      reservationFinancialBalance({
        totalMinor: x.total,
        successfulPaymentsMinor: paid.reduce(
          (sum, attempt) => sum + attempt.amount,
          0n,
        ),
        transferredInMinor: transferredCredit,
        transferredOutMinor: x.transferredOutMinor,
        refundedMinor: refunded,
        closed,
      });
    const state = closed
      ? x.state
      : balance === 0n && netPaid > 0n
        ? 'PAID'
        : x.state;
    return {
      ...x,
      total: String(x.total),
      balance: String(balance),
      paidMinor: String(netPaid),
      refundedMinor: String(refunded),
      transferredCreditMinor: String(transferredCredit),
      transferredOutMinor: String(x.transferredOutMinor),
      next: paid.length + 1,
      state,
      choices: x.choices.map((list) =>
        list.map((d) => ({
          ...d,
          amount: String(d.amount),
          paid: paid.some((a) => a.sequence === d.sequence),
        })),
      ),
    };
  });
  return {
    items,
    history: history.map(record),
    refunds: refunds.map((refund) => ({
      ...refund,
      amountMinor: refund.amountMinor.toString(),
    })),
    now,
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly store: CommerceService,
    private readonly refundService: RefundService,
    private readonly communications: CommunicationsService,
  ) {}
  private run<T>(work: (tx: Tx) => Promise<T>) {
    if (process.env.ORVIA_SANDBOX_PAYMENTS !== 'true')
      throw new NotFoundException();
    return this.store.run(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;
      return work(tx);
    });
  }
  read(userId: string) {
    return this.run(async (tx) => resources(tx, userId, await clock(tx)));
  }
  refunds(userId: string) {
    return this.run(async (tx) => ({
      items: (await this.refundService.history(tx, userId)).map((refund) => ({
        ...refund,
        amountMinor: refund.amountMinor.toString(),
      })),
    }));
  }
  refund(userId: string, input: Refund) {
    return this.run(async (tx) => {
      const refund = await this.refundService.issue(tx, userId, input);
      return { ...refund, amountMinor: refund.amountMinor.toString() };
    });
  }
  pay(userId: string, b: Pay) {
    return this.run(async (tx) => {
      const previous = await tx.paymentAttempt.findUnique({
        where: { userId_requestId: { userId, requestId: b.requestId } },
      });
      const trip = b.kind === 'trip';
      if (previous) {
        check(
          (trip ? previous.reservationId : previous.orderId) === b.id &&
            previous.amount === BigInt(b.amount) &&
            previous.parts === b.parts &&
            previous.sequence === b.sequence &&
            (previous.outcome === 'DECLINED') === (b.method === 'decline'),
        );
        return record(previous);
      }
      const now = await clock(tx);
      const { items } = await resources(tx, userId, now, b);
      const x = items[0];
      if (!x) throw new NotFoundException('Payment unavailable.');
      const dues = x.choices.find((a) => a.length === b.parts),
        due = dues?.[b.sequence - 1];
      check(
        x.state === 'OPEN' &&
          x.next === b.sequence &&
          dues &&
          due &&
          !due.paid &&
          due.amount === b.amount &&
          BigInt(b.amount) <= BigInt(x.balance) &&
          x.lines.reduce(
            (s, l) => s + BigInt(l.price) * BigInt(l.quantity),
            0n,
          ) === BigInt(x.total),
      );
      if (!x.locked)
        await tx.paymentPlan.create({
          data: {
            reservationId: x.id,
            total: BigInt(x.total),
            currency: 'USD',
            parts: b.parts,
            createdAt: now,
            dues: {
              create: dues.map((d) => ({
                amount: BigInt(d.amount),
                sequence: d.sequence,
                dueAt: d.dueAt,
              })),
            },
          },
        });
      const passenger = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });
      const success = b.method === 'wallet';
      check((await clock(tx)) < x.deadline);
      const result = await tx.paymentAttempt.create({
        data: {
          userId,
          requestId: b.requestId,
          reservationId: trip ? x.id : null,
          orderId: trip ? null : x.id,
          parts: b.parts,
          sequence: b.sequence,
          currency: 'USD',
          total: BigInt(x.total),
          amount: BigInt(b.amount),
          balance: BigInt(x.balance) - (success ? BigInt(b.amount) : 0n),
          outcome: success ? 'SUCCEEDED' : 'DECLINED',
          createdAt: now,
          snapshot: {
            title: x.title,
            reference: x.reference,
            lines: x.lines,
            passenger: passenger.firstName + ' ' + passenger.lastName,
            method: b.method,
          },
        },
      });
      if (success && !trip) {
        const lines = await tx.orderLine.findMany({
          where: { reference: x.id },
        });
        for (const { sku, quantity } of lines) {
          check(
            (
              await tx.variant.updateMany({
                where: {
                  sku,
                  reserved: { gte: quantity },
                  onHand: { gte: quantity },
                },
                data: {
                  reserved: { decrement: quantity },
                  onHand: { decrement: quantity },
                },
              })
            ).count === 1,
          );
          await tx.stockMovement.create({
            data: { sku, reference: x.id, action: 'SETTLE', delta: -quantity },
          });
        }
        check(
          (
            await tx.storeOrder.updateMany({
              where: {
                reference: x.id,
                userId,
                state: 'PENDING_PAYMENT',
                expiresAt: { gt: await clock(tx) },
              },
              data: { state: 'PAYMENT_CONFIRMED' },
            })
          ).count === 1,
        );
        await tx.storeEvent.create({
          data: { reference: x.id, state: 'PAYMENT_CONFIRMED' },
        });
      }
      if (success) {
        await this.communications.notify(tx, {
          userId,
          dedupeKey: 'payment-confirmed:' + result.id,
          category: 'PAYMENT',
          title: 'Simulated payment confirmed',
          body: 'A sandbox payment of ' + result.amount.toString() + ' minor units was recorded. No real money was transferred.',
          href: '/dashboard?panel=billing',
        });
      }
      return record(result);
    });
  }
}
