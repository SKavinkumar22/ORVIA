import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  Adjustment,
  CartEdit,
  CreateProduct,
  CreateVariant,
  Purchase,
  Saved,
  UpdateProduct,
  UpdateVariant,
} from './commerce.dto.js';
import { RefundService } from './refund.service.js';
import { CommunicationsService } from '../communications/communications.service.js';

type Tx = Prisma.TransactionClient;
const pending = 'PENDING_PAYMENT';
const snapshot = { lines: { orderBy: { sku: 'asc' } } } as const;
function requireValid(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ConflictException(message);
}
export async function clock(tx: Tx) {
  const [row] = await tx.$queryRaw<
    { at: Date }[]
  >`SELECT clock_timestamp()::timestamptz(3) AS at`;
  return row.at;
}

// A pending order line is a hold. Only the winning state change releases it.
async function release(
  tx: Tx,
  reference: string,
  state: 'EXPIRED' | 'CANCELLED',
) {
  const changed = await tx.storeOrder.updateMany({
    where: { reference, state: pending },
    data: { state },
  });
  if (!changed.count) return;
  const lines = await tx.orderLine.findMany({ where: { reference } });
  for (const { sku, quantity } of lines) {
    await tx.variant.update({
      where: { sku },
      data: { reserved: { decrement: quantity } },
    });
    await tx.stockMovement.create({
      data: { sku, reference, action: 'RELEASE', delta: -quantity },
    });
  }
  await tx.storeEvent.create({ data: { reference, state } });
}

async function cart(tx: Tx, userId: string) {
  const rows = await tx.cartLine.findMany({
    where: { userId },
    orderBy: { sku: 'asc' },
    include: { variant: { include: { product: true } } },
  });
  const lines = rows.map(({ sku, quantity, quotedMinor, variant: v }) => {
    const { priceMinor, name, active, slug } = v.product;
    return {
      sku,
      slug,
      name,
      label: v.label,
      priceMinor,
      quantity,
      available: active ? v.onHand - v.reserved : 0,
      changed: priceMinor !== quotedMinor,
      lineMinor: priceMinor * quantity,
    };
  });
  const totalMinor = lines.reduce((sum, l) => sum + l.lineMinor, 0);
  const cartHash = createHash('sha256')
    .update(
      JSON.stringify(
        lines.map((l) => [l.sku, l.quantity, l.priceMinor, l.name, l.label]),
      ),
    )
    .digest('hex');
  return {
    lines,
    totalMinor,
    subtotalMinor: totalMinor,
    currency: 'USD',
    cartHash,
  };
}
async function owned(tx: Tx, userId: string, reference: string) {
  const order = await tx.storeOrder.findFirst({
    where: { userId, reference },
    include: snapshot,
  });
  if (!order) throw new NotFoundException('Order unavailable.');
  return order;
}
@Injectable()
export class CommerceService {
  constructor(
    private readonly db: PrismaService,
    private readonly refunds: RefundService,
    private readonly communications: CommunicationsService,
  ) {}
  // One transaction-scoped lock across API workers for this small demonstration store.
  run<T>(work: (tx: Tx) => Promise<T>) {
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(80713100)`;
        // Expire in one set-based operation even after a long idle period.
        await tx.$executeRaw`
          WITH expired AS (
            UPDATE "StoreOrder" SET state='EXPIRED'
            WHERE state='PENDING_PAYMENT' AND "expiresAt" <= statement_timestamp()
            RETURNING reference
          ), events AS (
            INSERT INTO "StoreEvent" (reference,state)
            SELECT reference,'EXPIRED' FROM expired
          ), releases AS (
            INSERT INTO "StockMovement" (id,reference,sku,action,delta)
            SELECT gen_random_uuid(),l.reference,l.sku,'RELEASE',-l.quantity
            FROM "OrderLine" l JOIN expired e USING (reference)
            RETURNING sku,delta
          )
          UPDATE "Variant" v SET reserved=v.reserved+r.delta
          FROM (SELECT sku,sum(delta)::integer AS delta FROM releases GROUP BY sku) r
          WHERE v.sku=r.sku
        `;
        return work(tx);
      },
      { timeout: 15000 },
    );
  }

  shop(userId: string) {
    return this.run(async (tx) => {
      const trips = await tx.reservation.findMany({
        where: {
          userId,
          status: 'CONFIRMED',
          cancelledAt: null,
          partyLeaderId: null,
          inventory: {
            departure: {
              status: 'SCHEDULED',
              departureAt: { gt: await clock(tx) },
              mission: { status: 'SIMULATION' },
            },
          },
        },
        select: { inventory: { select: { missionId: true } } },
      });
      const products = await tx.product.findMany({
        orderBy: [{ featured: 'desc' }, { name: 'asc' }],
        include: {
          variants: { orderBy: { sku: 'asc' } },
          missions: {
            include: { mission: { select: { name: true, status: true } } },
          },
          saved: { where: { userId }, select: { slug: true } },
        },
      });
      const owner = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });
      return {
        contact: owner.firstName + ' ' + owner.lastName,
        cart: await cart(tx, userId),
        products: products
          .filter((p) => p.active || p.saved.length)
          .map(({ variants, saved, missions, ...p }) => {
            const compatible = missions.filter(
              (m) => m.mission.status === 'SIMULATION',
            );
            return {
              ...p,
              saved: !!saved.length,
              missions: compatible.map((m) => m.mission.name),
              recommended: compatible.some((m) =>
                trips.some((t) => t.inventory.missionId === m.missionId),
              ),
              variants: variants.map((v) => ({
                sku: v.sku,
                label: v.label,
                available: p.active ? v.onHand - v.reserved : 0,
              })),
            };
          }),
      };
    });
  }
  save(userId: string, { slug, saved }: Saved) {
    return this.run(async (tx) => {
      if (saved) {
        if (!(await tx.product.findFirst({ where: { slug, active: true } })))
          throw new NotFoundException();
        await tx.savedProduct.upsert({
          where: { userId_slug: { userId, slug } },
          create: { userId, slug },
          update: {},
        });
      } else await tx.savedProduct.deleteMany({ where: { userId, slug } });
      return { saved };
    });
  }
  edit(userId: string, { sku, quantity, move }: CartEdit) {
    return this.run(async (tx) => {
      if (!quantity) {
        await tx.cartLine.deleteMany({ where: { userId, sku } });
      } else {
        const v = await tx.variant.findUnique({
          where: { sku },
          include: { product: true },
        });
        if (!v) throw new NotFoundException('Unknown variant.');
        requireValid(
          v.product.active && v.onHand - v.reserved >= quantity,
          'This quantity is unavailable.',
        );
        const values = { quantity, quotedMinor: v.product.priceMinor };
        await tx.cartLine.upsert({
          where: { userId_sku: { userId, sku } },
          create: { userId, sku, ...values },
          update: values,
        });
        if (move)
          await tx.savedProduct.deleteMany({ where: { userId, slug: v.slug } });
      }
      return cart(tx, userId);
    });
  }
  checkout(userId: string, b: Purchase) {
    return this.run(async (tx) => {
      const prior = await tx.storeOrder.findUnique({
        where: { userId_requestId: { userId, requestId: b.requestId } },
        include: snapshot,
      });
      if (prior) {
        requireValid(
          prior.cartHash === b.cartHash && prior.preference === b.preference,
          'This checkout key was already used.',
        );
        return prior;
      }
      const { lines, totalMinor, cartHash } = await cart(tx, userId);
      requireValid(
        lines.length && lines.length <= 100 && cartHash === b.cartHash,
        'Review your updated cart.',
      );
      requireValid(
        lines.every((l) => !l.changed && l.available >= l.quantity),
        'Review changed prices or unavailable items.',
      );
      const createdAt = await clock(tx);
      const order = await tx.storeOrder.create({
        data: {
          userId,
          requestId: b.requestId,
          preference: b.preference,
          cartHash,
          totalMinor,
          createdAt,
          expiresAt: new Date(+createdAt + 15 * 60000),
          lines: {
            create: lines.map(({ sku, name, label, priceMinor, quantity }) => ({
              sku,
              name,
              label,
              priceMinor,
              quantity,
            })),
          },
          events: { create: { state: pending, at: createdAt } },
        },
        include: snapshot,
      });
      for (const { sku, quantity } of lines) {
        await tx.variant.update({
          where: { sku },
          data: { reserved: { increment: quantity } },
        });
        await tx.stockMovement.create({
          data: {
            reference: order.reference,
            sku,
            action: 'HOLD',
            delta: quantity,
          },
        });
      }
      await tx.cartLine.deleteMany({ where: { userId } });
      await this.communications.notify(tx, {
        userId,
        dedupeKey: 'order-created:' + order.reference,
        category: 'COMMERCE',
        title: 'Order created',
        body: 'Your simulated store order is awaiting payment. Review its payment deadline in Billing.',
        href: '/dashboard?panel=commerce',
      });
      return order;
    });
  }
  orders(userId: string, page: number) {
    return this.run(async (tx) => ({
      items: await tx.storeOrder.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { reference: 'asc' }],
        include: snapshot,
        take: 6,
        skip: (page - 1) * 6,
      }),
      count: await tx.storeOrder.count({ where: { userId } }),
    }));
  }
  detail(userId: string, id: string) {
    return this.run((tx) => owned(tx, userId, id));
  }
  cancel(userId: string, id: string) {
    return this.run(async (tx) => {
      const order = await owned(tx, userId, id);
      if (order.state === pending)
        await release(
          tx,
          id,
          order.expiresAt <= (await clock(tx)) ? 'EXPIRED' : 'CANCELLED',
        );
      else
        requireValid(
          order.state === 'CANCELLED' || order.state === 'EXPIRED',
          'Only pending orders can be cancelled.',
        );
      const updated = await owned(tx, userId, id);
      if (updated.state === 'CANCELLED') {
        await this.communications.notify(tx, {
          userId,
          dedupeKey: 'order-cancelled:' + id,
          category: 'COMMERCE',
          title: 'Order cancelled',
          body: 'Your unpaid simulated order was cancelled and its reserved stock was released.',
          href: '/dashboard?panel=commerce',
        });
      }
      return updated;
    });
  }
  cancelPaid(
    userId: string,
    id: string,
    input: { requestId: string; reason: string },
  ) {
    return this.run(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(717516)`;
      const order = await owned(tx, userId, id);
      if (order.state === 'REFUNDED') return order;
      requireValid(
        !order.fulfilledAt && order.state === 'PAYMENT_CONFIRMED' ||
          (!order.fulfilledAt && order.state === 'PARTIALLY_REFUNDED'),
        'Only paid, unfulfilled orders can be cancelled for a refund.',
      );
      const payments = await tx.paymentAttempt.findMany({
        where: { orderId: id, userId, outcome: 'SUCCEEDED' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (!payments.length) throw new NotFoundException('Successful order payment unavailable.');
      for (const [index, payment] of payments.entries()) {
        const existing = await tx.refundRecord.aggregate({
          where: { paymentAttemptId: payment.id },
          _sum: { amountMinor: true },
        });
        const remaining = payment.amount - (existing._sum.amountMinor ?? 0n);
        if (remaining <= 0n) continue;
        await this.refunds.issue(tx, userId, {
          paymentAttemptId: payment.id,
          requestId: index === 0 ? input.requestId : randomUUID(),
          amountMinor: remaining.toString(),
          reason: input.reason,
        });
      }
      return owned(tx, userId, id);
    });
  }
  fulfill(id: string) {
    return this.run(async (tx) => {
      const order = await tx.storeOrder.findUnique({
        where: { reference: id },
        include: snapshot,
      });
      if (!order) throw new NotFoundException('Order unavailable.');
      if (order.state === 'FULFILLED') return order;
        requireValid(
          ['PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED'].includes(order.state) && !order.fulfilledAt,
          'Only paid, unfulfilled orders can be fulfilled.',
        );
      const fulfilledAt = await clock(tx);
      const updated = await tx.storeOrder.update({
        where: { reference: id },
        data: { state: 'FULFILLED', fulfilledAt },
        include: snapshot,
      });
      await tx.storeEvent.create({ data: { reference: id, state: 'FULFILLED', at: fulfilledAt } });
      await this.communications.notify(tx, {
        userId: order.userId,
        dedupeKey: 'order-fulfilled:' + id,
        category: 'COMMERCE',
        title: 'Order fulfilled',
        body: 'Your simulated store order has been marked fulfilled.',
        href: '/dashboard?panel=commerce',
      });
      return updated;
    });
  }
  inventory() {
    return this.run((tx) => tx.variant.findMany({ orderBy: { sku: 'asc' } }));
  }
  createProduct(input: CreateProduct) {
    return this.run(async (tx) => {
      try {
        return await tx.product.create({
          data: input,
          select: { slug: true, name: true, category: true, active: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException('Product slug already exists.');
        }
        throw error;
      }
    });
  }
  updateProduct(slug: string, input: UpdateProduct) {
    return this.run(async (tx) => {
      if (!Object.keys(input).length) {
        throw new ConflictException('Provide at least one product field to update.');
      }
      try {
        return await tx.product.update({
          where: { slug },
          data: input,
          select: { slug: true, name: true, category: true, active: true, featured: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new NotFoundException('Product not found.');
        }
        throw error;
      }
    });
  }
  addVariant(slug: string, input: CreateVariant) {
    return this.run(async (tx) => {
      if (!(await tx.product.findUnique({ where: { slug }, select: { slug: true } }))) {
        throw new NotFoundException('Product not found.');
      }
      try {
        const variant = await tx.variant.create({
          data: { sku: input.sku, slug, label: input.label, onHand: input.openingStock },
          select: { sku: true, slug: true, label: true, onHand: true, reserved: true },
        });
        await tx.stockMovement.create({
          data: { sku: input.sku, action: 'OPENING', delta: input.openingStock },
        });
        return variant;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException('Variant SKU or label already exists.');
        }
        throw error;
      }
    });
  }
  updateVariant(slug: string, sku: string, input: UpdateVariant) {
    return this.run(async (tx) => {
      const variant = await tx.variant.findFirst({ where: { slug, sku }, select: { sku: true } });
      if (!variant) throw new NotFoundException('Product variant not found.');
      try {
        return await tx.variant.update({
          where: { sku },
          data: { label: input.label },
          select: { sku: true, slug: true, label: true, onHand: true, reserved: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException('Variant label already exists for this product.');
        }
        throw error;
      }
    });
  }
  adjust(actorId: string, { sku, delta, requestId }: Adjustment) {
    return this.run(async (tx) => {
      const prior = await tx.stockMovement.findUnique({
        where: { actorId_requestId: { actorId, requestId } },
      });
      if (prior) {
        requireValid(
          prior.sku === sku && prior.delta === delta,
          'Adjustment key already used.',
        );
        return prior;
      }
      const v = await tx.variant.findUnique({ where: { sku } });
      if (!v) throw new NotFoundException();
      requireValid(
        v.onHand + delta >= v.reserved && v.onHand + delta <= 1000000,
        'Adjustment outside available stock limits.',
      );
      await tx.variant.update({
        where: { sku },
        data: { onHand: { increment: delta } },
      });
      return tx.stockMovement.create({
        data: { sku, delta, actorId, requestId, action: 'ADJUST' },
      });
    });
  }
}
