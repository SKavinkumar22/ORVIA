BEGIN;

CREATE TYPE "RefundStatus" AS ENUM ('SUCCEEDED');
CREATE TYPE "NotificationCategory" AS ENUM (
  'RESERVATION', 'PAYMENT', 'TRAINING', 'CANCELLATION', 'REFUND',
  'RESCHEDULING', 'CHECK_IN', 'BOARDING', 'COMMERCE', 'ANNOUNCEMENT'
);
CREATE TYPE "CommunicationState" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SUPPRESSED');

CREATE TABLE "refund_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "requestId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "paymentAttemptId" UUID NOT NULL,
  "reservationId" UUID,
  "orderId" UUID,
  "amountMinor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'SUCCEEDED',
  "reason" VARCHAR(240) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refund_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refund_records_amount_positive" CHECK ("amountMinor" > 0),
  CONSTRAINT "refund_records_target" CHECK (num_nonnulls("reservationId", "orderId") = 1),
  CONSTRAINT "refund_records_currency" CHECK ("currency" = 'USD')
);

CREATE TABLE "cancellation_records" (
  "reservationId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "requestId" UUID NOT NULL,
  "reason" VARCHAR(240) NOT NULL,
  "refundAmountMinor" BIGINT NOT NULL DEFAULT 0,
  "refundCapMinor" BIGINT NOT NULL DEFAULT 0,
  "cancelledAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cancellation_records_pkey" PRIMARY KEY ("reservationId"),
  CONSTRAINT "cancellation_records_refund_nonnegative" CHECK ("refundAmountMinor" >= 0 AND "refundCapMinor" >= "refundAmountMinor")
);

CREATE FUNCTION preserve_cancellation_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(OLD)-'refundAmountMinor'-'refundCapMinor') IS DISTINCT FROM
     (to_jsonb(NEW)-'refundAmountMinor'-'refundCapMinor') OR
     NEW."refundAmountMinor" < OLD."refundAmountMinor" OR
     NEW."refundCapMinor" < OLD."refundCapMinor" OR
     NEW."refundAmountMinor" > NEW."refundCapMinor" THEN
    RAISE EXCEPTION 'Cancellation history is immutable except for monotonic refund reconciliation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cancellation_record_preserve BEFORE UPDATE ON "cancellation_records"
  FOR EACH ROW EXECUTE FUNCTION preserve_cancellation_record();

CREATE TABLE "reservation_changes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "requestId" UUID NOT NULL,
  "originalReservationId" UUID NOT NULL,
  "replacementReservationId" UUID NOT NULL,
  "priceDifferenceMinor" BIGINT NOT NULL,
  "transferredCreditMinor" BIGINT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservation_changes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservation_changes_distinct" CHECK ("originalReservationId" <> "replacementReservationId"),
  CONSTRAINT "reservation_changes_credit_nonnegative" CHECK ("transferredCreditMinor" >= 0)
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "dedupeKey" VARCHAR(180) NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "body" VARCHAR(1000) NOT NULL,
  "href" VARCHAR(300),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMPTZ(3),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "email_preferences" (
  "userId" UUID NOT NULL,
  "transactionalEmail" BOOLEAN NOT NULL DEFAULT true,
  "announcementEmail" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "email_preferences_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "communication_outbox" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "dedupeKey" VARCHAR(180) NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "payload" JSONB NOT NULL,
  "state" "CommunicationState" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveredAt" TIMESTAMPTZ(3),
  "lastError" VARCHAR(300),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "communication_outbox_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communication_outbox_attempts_nonnegative" CHECK ("attempts" >= 0)
);

CREATE UNIQUE INDEX "refund_records_userId_requestId_key" ON "refund_records"("userId", "requestId");
CREATE INDEX "refund_records_reservationId_createdAt_idx" ON "refund_records"("reservationId", "createdAt");
CREATE INDEX "refund_records_orderId_createdAt_idx" ON "refund_records"("orderId", "createdAt");
CREATE INDEX "refund_records_paymentAttemptId_createdAt_idx" ON "refund_records"("paymentAttemptId", "createdAt");
CREATE INDEX "cancellation_records_userId_cancelledAt_idx" ON "cancellation_records"("userId", "cancelledAt");
CREATE UNIQUE INDEX "cancellation_records_userId_requestId_key" ON "cancellation_records"("userId", "requestId");
CREATE UNIQUE INDEX "reservation_changes_userId_requestId_key" ON "reservation_changes"("userId", "requestId");
CREATE UNIQUE INDEX "reservation_changes_replacementReservationId_key" ON "reservation_changes"("replacementReservationId");
CREATE INDEX "reservation_changes_originalReservationId_createdAt_idx" ON "reservation_changes"("originalReservationId", "createdAt");
CREATE UNIQUE INDEX "notifications_userId_dedupeKey_key" ON "notifications"("userId", "dedupeKey");
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");
CREATE INDEX "notifications_userId_readAt_createdAt_idx" ON "notifications"("userId", "readAt", "createdAt");
CREATE UNIQUE INDEX "communication_outbox_dedupeKey_key" ON "communication_outbox"("dedupeKey");
CREATE INDEX "communication_outbox_state_availableAt_idx" ON "communication_outbox"("state", "availableAt");

ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_paymentAttemptId_fkey"
  FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cancellation_records" ADD CONSTRAINT "cancellation_records_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cancellation_records" ADD CONSTRAINT "cancellation_records_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservation_changes" ADD CONSTRAINT "reservation_changes_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservation_changes" ADD CONSTRAINT "reservation_changes_originalReservationId_fkey"
  FOREIGN KEY ("originalReservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservation_changes" ADD CONSTRAINT "reservation_changes_replacementReservationId_fkey"
  FOREIGN KEY ("replacementReservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "email_preferences" ADD CONSTRAINT "email_preferences_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "communication_outbox" ADD CONSTRAINT "communication_outbox_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StoreOrder" ADD COLUMN "fulfilledAt" TIMESTAMPTZ(3);
ALTER TABLE "StoreOrder" ADD CONSTRAINT "store_order_fulfillment_timestamp"
  CHECK ((state = 'FULFILLED') = ("fulfilledAt" IS NOT NULL));

ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_check";
ALTER TABLE "StockMovement" ADD CONSTRAINT "stock_movement_action_consistency" CHECK (
  (action='OPENING' AND "reference" IS NULL AND delta >= 0) OR
  (action='ADJUST' AND "actorId" IS NOT NULL AND "requestId" IS NOT NULL AND delta <> 0) OR
  (action='HOLD' AND "reference" IS NOT NULL AND delta > 0) OR
  (action='RELEASE' AND "reference" IS NOT NULL AND delta < 0) OR
  (action='SETTLE' AND "reference" IS NOT NULL AND delta < 0) OR
  (action='RESTOCK' AND "reference" IS NOT NULL AND delta > 0)
);

CREATE OR REPLACE FUNCTION validate_store_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(OLD)-'state'-'fulfilledAt') IS DISTINCT FROM (to_jsonb(NEW)-'state'-'fulfilledAt') THEN
    RAISE EXCEPTION 'Order snapshots are immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.state = 'FULFILLED' THEN
    IF OLD.state NOT IN ('PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED') OR OLD."fulfilledAt" IS NOT NULL OR NEW."fulfilledAt" IS NULL THEN
      RAISE EXCEPTION 'Order cannot be fulfilled from its current state' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  ELSIF NEW."fulfilledAt" IS DISTINCT FROM OLD."fulfilledAt" THEN
    RAISE EXCEPTION 'Fulfillment timestamp is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD.state = 'PENDING_PAYMENT' AND NEW.state IN ('CANCELLED', 'EXPIRED')
     AND (NEW.state <> 'EXPIRED' OR OLD."expiresAt" <= clock_timestamp()) THEN
    RETURN NEW;
  END IF;
  IF OLD.state = 'PENDING_PAYMENT' AND NEW.state = 'PAYMENT_CONFIRMED'
     AND OLD."expiresAt" > clock_timestamp() AND EXISTS (
       SELECT 1 FROM "PaymentAttempt" WHERE "orderId" = OLD.reference
         AND "userId" = OLD."userId" AND amount = OLD."totalMinor"
         AND currency = OLD.currency AND outcome = 'SUCCEEDED' AND balance = 0
     ) THEN
    RETURN NEW;
  END IF;
  IF OLD.state IN ('PAYMENT_CONFIRMED', 'PARTIALLY_REFUNDED') AND NEW.state IN ('PARTIALLY_REFUNDED', 'REFUNDED', 'FULFILLED') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Invalid order state transition' USING ERRCODE = '23514';
END;
$$;

CREATE FUNCTION validate_refund_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  payment "PaymentAttempt"%ROWTYPE;
  reservation_refunded BIGINT;
  reservation_cap BIGINT;
BEGIN
  SELECT * INTO payment FROM "PaymentAttempt" WHERE id = NEW."paymentAttemptId" FOR UPDATE;
  IF NOT FOUND OR payment.outcome <> 'SUCCEEDED' OR payment."userId" <> NEW."userId"
     OR payment."reservationId" IS DISTINCT FROM NEW."reservationId"
     OR payment."orderId" IS DISTINCT FROM NEW."orderId"
     OR payment.currency <> NEW.currency OR NEW."amountMinor" <= 0 THEN
    RAISE EXCEPTION 'Refund must reference a successful matching payment' USING ERRCODE = '23514';
  END IF;
  IF (SELECT COALESCE(SUM("amountMinor"), 0) FROM "refund_records"
      WHERE "paymentAttemptId" = NEW."paymentAttemptId") + NEW."amountMinor" > payment.amount THEN
    RAISE EXCEPTION 'Refund exceeds successful payment amount' USING ERRCODE = '23514';
  END IF;
  IF NEW."reservationId" IS NOT NULL THEN
    PERFORM 1 FROM "cancellation_records"
      WHERE "reservationId" = NEW."reservationId" FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reservation refund requires a cancellation record' USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(SUM("amountMinor"), 0) INTO reservation_refunded
      FROM "refund_records" WHERE "reservationId" = NEW."reservationId";
    SELECT "refundCapMinor" INTO reservation_cap
      FROM "cancellation_records" WHERE "reservationId" = NEW."reservationId";
    IF reservation_refunded + NEW."amountMinor" > reservation_cap THEN
      RAISE EXCEPTION 'Refund exceeds cancellation policy entitlement' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."orderId" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "StoreOrder"
    WHERE reference = NEW."orderId" AND (state = 'FULFILLED' OR "fulfilledAt" IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Fulfilled orders cannot be refunded' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER refund_record_validate BEFORE INSERT ON "refund_records"
  FOR EACH ROW EXECUTE FUNCTION validate_refund_record();

CREATE FUNCTION preserve_refund_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Refund records are immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER refund_record_immutable BEFORE UPDATE OR DELETE ON "refund_records"
  FOR EACH ROW EXECUTE FUNCTION preserve_refund_record();

CREATE FUNCTION validate_restock_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.action = 'RESTOCK' AND NOT EXISTS (
    SELECT 1 FROM "StoreOrder"
    WHERE reference = NEW.reference AND state = 'REFUNDED' AND "fulfilledAt" IS NULL
  ) THEN
    RAISE EXCEPTION 'Only fully refunded unfulfilled orders may restock inventory' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER restock_movement_validate BEFORE INSERT ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION validate_restock_movement();

CREATE FUNCTION validate_reservation_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM reservations original
    JOIN reservations replacement ON replacement.id = NEW."replacementReservationId"
    WHERE original.id = NEW."originalReservationId"
      AND original."userId" = NEW."userId"
      AND replacement."userId" = NEW."userId"
      AND original."cancelledAt" IS NOT NULL
      AND replacement.status = 'CONFIRMED'
      AND replacement."cancelledAt" IS NULL
      AND replacement."partyLeaderId" IS NULL
  ) THEN
    RAISE EXCEPTION 'Reservation change must link the owner cancellation to an active replacement' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reservation_change_validate BEFORE INSERT ON "reservation_changes"
  FOR EACH ROW EXECUTE FUNCTION validate_reservation_change();
CREATE TRIGGER reservation_change_immutable BEFORE UPDATE OR DELETE ON "reservation_changes"
  FOR EACH ROW EXECUTE FUNCTION preserve_refund_record();

COMMIT;