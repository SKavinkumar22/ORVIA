BEGIN;

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('HELD', 'RELEASED', 'EXPIRED', 'CONFIRMED');

-- CreateTable
CREATE TABLE "cabin_configurations" (
    "spacecraftId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "columns" INTEGER NOT NULL,
    "sectionSize" INTEGER NOT NULL,

    CONSTRAINT "cabin_configurations_pkey" PRIMARY KEY ("spacecraftId")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "departureId" UUID NOT NULL,
    "travelClassId" UUID NOT NULL,
    "classCapacity" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'HELD',
    "requestId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3),
    "reference" VARCHAR(32),
    "amountMinor" BIGINT,
    "currency" CHAR(3),

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_events" (
    "id" BIGSERIAL NOT NULL,
    "reservationId" UUID NOT NULL,
    "status" "ReservationStatus" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservations_reference_key" ON "reservations"("reference");

-- CreateIndex
CREATE INDEX "reservations_userId_status_createdAt_idx" ON "reservations"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "reservations_departureId_travelClassId_status_expiresAt_idx" ON "reservations"("departureId", "travelClassId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_userId_requestId_key" ON "reservations"("userId", "requestId");

-- CreateIndex
CREATE INDEX "reservation_events_reservationId_occurredAt_idx" ON "reservation_events"("reservationId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "departure_class_inventory_departureId_travelClassId_capacit_key" ON "departure_class_inventory"("departureId", "travelClassId", "capacity");

-- AddForeignKey
ALTER TABLE "cabin_configurations" ADD CONSTRAINT "cabin_configurations_spacecraftId_fkey" FOREIGN KEY ("spacecraftId") REFERENCES "spacecraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_departureId_travelClassId_classCapacity_fkey" FOREIGN KEY ("departureId", "travelClassId", "classCapacity") REFERENCES "departure_class_inventory"("departureId", "travelClassId", "capacity") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_events" ADD CONSTRAINT "reservation_events_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Occupancy is represented only by reservations. A class allocation defines
-- the exact range of accommodation identifiers for that departure.
ALTER TABLE cabin_configurations ADD CONSTRAINT cabin_layout_bounds
  CHECK (columns BETWEEN 1 AND 6 AND "sectionSize" >= columns AND "sectionSize" % columns = 0);

ALTER TABLE reservations ADD CONSTRAINT reservation_slot_bounds
  CHECK (position > 0 AND position <= "classCapacity");

ALTER TABLE reservations ADD CONSTRAINT reservation_hold_window
  CHECK ("expiresAt" > "createdAt");

ALTER TABLE reservations ADD CONSTRAINT reservation_confirmation_snapshot
  CHECK (
    (status = 'CONFIRMED' AND "confirmedAt" IS NOT NULL AND "confirmedAt" < "expiresAt"
      AND reference IS NOT NULL AND reference ~ '^ORV-[A-F0-9]{24}$'
      AND "amountMinor" IS NOT NULL AND "amountMinor" >= 0
      AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$')
    OR (status <> 'CONFIRMED' AND "confirmedAt" IS NULL AND reference IS NULL
      AND "amountMinor" IS NULL AND currency IS NULL)
  );

CREATE UNIQUE INDEX reservation_active_accommodation_key
  ON reservations ("departureId", "travelClassId", position)
  WHERE status IN ('HELD', 'CONFIRMED');

CREATE UNIQUE INDEX reservation_single_passenger_hold_key
  ON reservations ("userId") WHERE status = 'HELD';

CREATE UNIQUE INDEX reservation_passenger_departure_confirmed_key
  ON reservations ("userId", "departureId") WHERE status = 'CONFIRMED';

CREATE INDEX reservation_pending_expiry_idx
  ON reservations ("expiresAt") WHERE status = 'HELD';

CREATE FUNCTION preserve_confirmed_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'CONFIRMED' AND (
    (to_jsonb(NEW) - 'classCapacity') IS DISTINCT FROM (to_jsonb(OLD) - 'classCapacity')
  ) THEN
    RAISE EXCEPTION 'Confirmed reservation snapshots are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER reservation_immutable_confirmation
  BEFORE UPDATE ON reservations
  FOR EACH ROW EXECUTE FUNCTION preserve_confirmed_reservation();

COMMIT;
