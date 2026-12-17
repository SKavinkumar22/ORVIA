import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { describe, expect, it, vi } from 'vitest';
import type { CommunicationsService } from '../communications/communications.service.js';
import { RefundService } from './refund.service.js';

function fixture(options: {
  previous?: object | null;
  refunded?: bigint[];
  reservation?: { id: string } | null;
  cancellation?: { refundCapMinor: bigint } | null;
  boardingState?: 'ISSUED' | 'BOARDED' | 'INVALIDATED';
  order?: { reference: string; state: string; fulfilledAt: Date | null } | null;
} = {}) {
  const payment = {
    id: 'payment-1',
    userId: 'passenger-1',
    reservationId: options.reservation?.id ?? null,
    orderId: options.order?.reference ?? null,
    amount: 1000n,
    currency: 'USD',
    outcome: 'SUCCEEDED',
    reservation: options.reservation ?? null,
    order: options.order ?? null,
  };
  const refund = {
    id: 'refund-1',
    paymentAttemptId: payment.id,
    amountMinor: 250n,
    reason: 'Passenger request',
  };
  const aggregates = (options.refunded ?? [0n]).map(amountMinor => ({
    _sum: { amountMinor },
  }));
  const refundFindUnique = vi.fn().mockResolvedValue(options.previous ?? null);
  const refundAggregate = vi.fn().mockImplementation(async () => aggregates.shift() ?? { _sum: { amountMinor: 0n } });
  const refundCreate = vi.fn().mockResolvedValue(refund);
  const paymentFindFirst = vi.fn().mockResolvedValue(payment);
  const cancellationFindUnique = vi.fn().mockResolvedValue(options.cancellation ?? null);
  const boardingFindUnique = vi.fn().mockResolvedValue(
    options.boardingState ? { state: options.boardingState } : null,
  );
  const queryRaw = vi.fn().mockResolvedValue([{ eligible: true }]);
  const notify = vi.fn().mockResolvedValue({});
  const tx = {
    $queryRaw: queryRaw,
    refundRecord: {
      findUnique: refundFindUnique,
      aggregate: refundAggregate,
      create: refundCreate,
    },
    paymentAttempt: { findFirst: paymentFindFirst },
    cancellationRecord: { findUnique: cancellationFindUnique },
    boardingPass: { findUnique: boardingFindUnique },
    storeOrder: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
  } as unknown as Prisma.TransactionClient;
  const communications = { notify } as unknown as CommunicationsService;
  return {
    tx,
    refund,
    refundCreate,
    paymentFindFirst,
    queryRaw,
    notify,
    service: new RefundService(communications),
  };
}

const input = { paymentAttemptId: 'payment-1', requestId: '00000000-0000-4000-8000-000000000001', amountMinor: '250', reason: 'Passenger request' };

describe('refund service', () => {
  it('creates an owned partial refund and queues its receipt notification', async () => {
    const { tx, refund, refundCreate, notify, service } = fixture();
    const result = await service.issue(tx, 'passenger-1', input);
    expect(result).toBe(refund);
    expect(refundCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'passenger-1', amountMinor: 250n, currency: 'USD' }),
    }));
    expect(notify).toHaveBeenCalledWith(tx, expect.objectContaining({
      category: 'REFUND',
      dedupeKey: 'refund:refund-1',
    }));
  });

  it('returns a matching idempotent refund without creating a duplicate', async () => {
    const previous = {
      paymentAttemptId: 'payment-1',
      amountMinor: 250n,
      reason: 'Passenger request',
    };
    const { tx, refundCreate, paymentFindFirst, service } = fixture({ previous });
    await expect(service.issue(tx, 'passenger-1', input)).resolves.toBe(previous);
    expect(paymentFindFirst).not.toHaveBeenCalled();
    expect(refundCreate).not.toHaveBeenCalled();
  });

  it('rejects a refund that exceeds the remaining successful payment', async () => {
    const { tx, refundCreate, service } = fixture({ refunded: [950n] });
    await expect(service.issue(tx, 'passenger-1', { ...input, amountMinor: '51' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(refundCreate).not.toHaveBeenCalled();
  });

  it('rejects refunds for fulfilled orders', async () => {
    const { tx, refundCreate, service } = fixture({
      order: { reference: 'order-1', state: 'FULFILLED', fulfilledAt: new Date() },
    });
    await expect(service.issue(tx, 'passenger-1', input)).rejects.toBeInstanceOf(ConflictException);
    expect(refundCreate).not.toHaveBeenCalled();
  });

  it('enforces a reservation cancellation refund cap', async () => {
    const { tx, refundCreate, service } = fixture({
      reservation: { id: 'reservation-1' },
      cancellation: { refundCapMinor: 1000n },
      boardingState: 'ISSUED',
      refunded: [0n, 950n],
    });
    await expect(service.issue(tx, 'passenger-1', { ...input, amountMinor: '51' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(refundCreate).not.toHaveBeenCalled();
  });

  it('rejects a reservation refund without payment provenance to that cancellation', async () => {
    const { tx, queryRaw, refundCreate, service } = fixture({
      reservation: { id: 'reservation-1' },
      cancellation: { refundCapMinor: 1000n },
    });
    queryRaw.mockResolvedValue([{ eligible: false }]);
    await expect(service.issue(tx, 'passenger-1', input)).rejects.toBeInstanceOf(ConflictException);
    expect(refundCreate).not.toHaveBeenCalled();
  });
});