BEGIN;
-- AlterEnum
ALTER TYPE "StockAction" ADD VALUE 'SETTLE';

-- CreateTable
CREATE TABLE "PaymentAttempt" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reservationId" UUID,
    "orderId" UUID,
    "amount" BIGINT NOT NULL,
    "total" BIGINT NOT NULL,
    "balance" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "parts" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentPlan" (
    "reservationId" UUID NOT NULL,
    "total" BIGINT NOT NULL,
    "parts" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PaymentPlan_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "PaymentDue" (
    "reservationId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "amount" BIGINT NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PaymentDue_pkey" PRIMARY KEY ("reservationId","sequence")
);

-- CreateIndex
CREATE INDEX "PaymentAttempt_userId_createdAt_idx" ON "PaymentAttempt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentAttempt_reservationId_idx" ON "PaymentAttempt"("reservationId");

-- CreateIndex
CREATE INDEX "PaymentAttempt_orderId_idx" ON "PaymentAttempt"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAttempt_userId_requestId_key" ON "PaymentAttempt"("userId", "requestId");

-- CreateIndex
CREATE INDEX "PaymentDue_dueAt_idx" ON "PaymentDue"("dueAt");

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_reservationId_sequence_fkey" FOREIGN KEY ("reservationId", "sequence") REFERENCES "PaymentDue"("reservationId", "sequence") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentPlan" ADD CONSTRAINT "PaymentPlan_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDue" ADD CONSTRAINT "PaymentDue_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "PaymentPlan"("reservationId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_check",
 ADD CHECK ((action='OPENING' AND reference IS NULL AND delta>=0) OR
 (action='ADJUST' AND "actorId" IS NOT NULL AND "requestId" IS NOT NULL AND delta<>0) OR
 (action='HOLD' AND reference IS NOT NULL AND delta>0) OR
 (action::text IN ('RELEASE','SETTLE') AND reference IS NOT NULL AND delta<0));
ALTER TABLE "PaymentPlan" ADD CHECK (parts BETWEEN 1 AND 3 AND total>=parts AND currency='USD');
ALTER TABLE "PaymentDue" ADD CHECK (sequence BETWEEN 1 AND 3 AND amount>0);
ALTER TABLE "PaymentAttempt" ADD CHECK (
 num_nonnulls("reservationId","orderId")=1 AND currency='USD' AND
 outcome IN ('SUCCEEDED','DECLINED') AND amount BETWEEN 1 AND total AND balance BETWEEN 0 AND total
 AND parts BETWEEN 1 AND 3 AND sequence BETWEEN 1 AND parts AND ("orderId" IS NULL OR parts=1));
CREATE UNIQUE INDEX paid_once_trip ON "PaymentAttempt"("reservationId",sequence) WHERE outcome='SUCCEEDED';
CREATE UNIQUE INDEX paid_once_order ON "PaymentAttempt"("orderId") WHERE outcome='SUCCEEDED';
CREATE FUNCTION freeze_finance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Financial history is immutable'; END $$;
CREATE TRIGGER freeze_attempt BEFORE UPDATE OR DELETE ON "PaymentAttempt" FOR EACH ROW EXECUTE FUNCTION freeze_finance();
CREATE TRIGGER freeze_due BEFORE UPDATE OR DELETE ON "PaymentDue" FOR EACH ROW EXECUTE FUNCTION freeze_finance();
CREATE TRIGGER freeze_plan BEFORE UPDATE OR DELETE ON "PaymentPlan" FOR EACH ROW EXECUTE FUNCTION freeze_finance();

CREATE OR REPLACE FUNCTION validate_store_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (to_jsonb(OLD)-'state') IS DISTINCT FROM (to_jsonb(NEW)-'state')
 OR OLD.state <> 'PENDING_PAYMENT' OR NEW.state NOT IN ('CANCELLED','EXPIRED','PAYMENT_CONFIRMED')
 OR (NEW.state='EXPIRED' AND OLD."expiresAt">clock_timestamp())
 OR (NEW.state='PAYMENT_CONFIRMED' AND (OLD."expiresAt"<=clock_timestamp() OR NOT EXISTS (
 SELECT 1 FROM "PaymentAttempt" WHERE "orderId"=OLD.reference AND "userId"=OLD."userId"
 AND amount=OLD."totalMinor" AND currency=OLD.currency AND outcome='SUCCEEDED' AND balance=0)))
 THEN RAISE EXCEPTION 'Invalid order transition'; END IF;
 RETURN NEW;
END $$;
COMMIT;
