import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { CommunicationsService } from '../communications/communications.service.js';

type RefundInput = {
  paymentAttemptId: string;
  reservationId?: string;
  requestId: string;
  amountMinor: string;
  reason: string;
};

@Injectable()
export class RefundService {
  constructor(private readonly communications: CommunicationsService) {}

  async issue(tx: Prisma.TransactionClient, userId: string, input: RefundInput) {
    const amountMinor = BigInt(input.amountMinor);
    const reason = input.reason.trim();
    const previous = await tx.refundRecord.findUnique({
      where: { userId_requestId: { userId, requestId: input.requestId } },
    });
    if (previous) {
      if (
        previous.paymentAttemptId !== input.paymentAttemptId ||
        (input.reservationId !== undefined && previous.reservationId !== input.reservationId) ||
        previous.amountMinor !== amountMinor ||
        previous.reason !== reason
      ) {
        throw new ConflictException('This refund request key was already used.');
      }
      return previous;
    }

    const payment = await tx.paymentAttempt.findFirst({
      where: { id: input.paymentAttemptId, userId, outcome: 'SUCCEEDED' },
      include: {
        reservation: { select: { id: true } },
        order: { select: { reference: true, state: true, fulfilledAt: true } },
      },
    });
    if (!payment) throw new NotFoundException('Successful payment unavailable.');
    let refundReservationId: string | null = null;
    if (payment.reservationId) {
      refundReservationId = input.reservationId ?? payment.reservationId;
      const [provenance] = await tx.$queryRaw<{ eligible: boolean }[]>`
        WITH RECURSIVE descendants(id) AS (
          SELECT ${payment.reservationId}::uuid
          UNION
          SELECT change."replacementReservationId"
          FROM reservation_changes change
          JOIN descendants ON change."originalReservationId" = descendants.id
        )
        SELECT EXISTS (
          SELECT 1 FROM descendants
          JOIN reservations target ON target.id = descendants.id
          WHERE descendants.id = ${refundReservationId}::uuid
            AND target."userId" = ${userId}::uuid
        ) AS eligible
      `;
      if (!provenance?.eligible) {
        throw new ConflictException('This payment did not fund the cancelled reservation.');
      }
      const cancellation = await tx.cancellationRecord.findUnique({
        where: { reservationId: refundReservationId },
      });
      const pass = await tx.boardingPass.findUnique({
        where: { reservationId: refundReservationId },
        select: { state: true },
      });
      if (!cancellation || pass?.state === 'BOARDED') {
        throw new ConflictException('This reservation payment is not eligible for refund.');
      }
      const totalRefunds = await tx.refundRecord.aggregate({
        where: { reservationId: refundReservationId },
        _sum: { amountMinor: true },
      });
      if (
        (totalRefunds._sum.amountMinor ?? 0n) + amountMinor >
        cancellation.refundCapMinor
      ) {
        throw new ConflictException('Refund exceeds the cancellation policy entitlement.');
      }
    }
    if (
      payment.order &&
      (payment.order.fulfilledAt || payment.order.state === 'FULFILLED')
    ) {
      throw new ConflictException('Fulfilled orders are not eligible for refund.');
    }
    if (
      payment.order &&
      !['PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED'].includes(payment.order.state)
    ) {
      throw new ConflictException('This order is not eligible for refund.');
    }

    const aggregate = await tx.refundRecord.aggregate({
      where: { paymentAttemptId: payment.id },
      _sum: { amountMinor: true },
    });
    const refunded = aggregate._sum.amountMinor ?? 0n;
    if (amountMinor <= 0n || amountMinor > payment.amount - refunded) {
      throw new ConflictException('Refund exceeds the remaining successful payment amount.');
    }

    const refund = await tx.refundRecord.create({
      data: {
        userId,
        requestId: input.requestId,
        paymentAttemptId: payment.id,
        reservationId: refundReservationId,
        orderId: payment.orderId,
        amountMinor,
        currency: payment.currency,
        reason,
      },
    });
    if (refundReservationId) {
      const reservationRefunds = await tx.refundRecord.aggregate({
        where: { reservationId: refundReservationId },
        _sum: { amountMinor: true },
      });
      await tx.cancellationRecord.update({
        where: { reservationId: refundReservationId },
        data: { refundAmountMinor: reservationRefunds._sum.amountMinor ?? 0n },
      });
    }
    await this.communications.notify(tx, {
      userId,
      dedupeKey: 'refund:' + refund.id,
      category: 'REFUND',
      title: 'Simulated refund recorded',
      body: 'A simulated refund of ' + amountMinor.toString() + ' minor units was recorded. No real money was transferred.',
      href: '/dashboard?panel=billing',
    });

    if (payment.orderId && payment.order) {
      const paidTotal = await tx.paymentAttempt.aggregate({
        where: { orderId: payment.orderId, outcome: 'SUCCEEDED' },
        _sum: { amount: true },
      });

      const refundedTotal = await tx.refundRecord.aggregate({
        where: { orderId: payment.orderId },
        _sum: { amountMinor: true },
      });
      const complete =
        (refundedTotal._sum.amountMinor ?? 0n) >=
        (paidTotal._sum.amount ?? 0n);
      const state = complete ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      const updated = await tx.storeOrder.updateMany({
        where: {
          reference: payment.orderId,
          state: { in: ['PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED'] },
          fulfilledAt: null,
        },
        data: { state },
      });
      if (updated.count) {
        await tx.storeEvent.createMany({
          data: [{ reference: payment.orderId, state }],
          skipDuplicates: true,
        });
        if (complete) {
          const lines = await tx.orderLine.findMany({
            where: { reference: payment.orderId },
          });
          for (const line of lines) {
            const existingRestock = await tx.stockMovement.findUnique({
              where: {
                reference_sku_action: {
                  reference: payment.orderId,
                  sku: line.sku,
                  action: 'RESTOCK',
                },
              },
            });
            if (existingRestock) continue;
            await tx.variant.update({
              where: { sku: line.sku },
              data: { onHand: { increment: line.quantity } },
            });
            await tx.stockMovement.create({
              data: {
                reference: payment.orderId,
                sku: line.sku,
                action: 'RESTOCK',
                delta: line.quantity,
              },
            });
          }
          await this.communications.notify(tx, {
            userId,
            dedupeKey: 'order-refunded:' + payment.orderId,
            category: 'COMMERCE',
            title: 'Order cancelled',
            body: 'The eligible unfulfilled order was refunded in the simulation.',
            href: '/dashboard?panel=commerce',
          });
        }
      }
    }
    return refund;
  }

  history(tx: Prisma.TransactionClient, userId: string) {
    return tx.refundRecord.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        paymentAttempt: { select: { snapshot: true, createdAt: true } },
      },
      take: 100,
    });
  }
}