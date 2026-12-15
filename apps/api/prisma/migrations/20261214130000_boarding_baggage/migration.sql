BEGIN;
-- CreateEnum
CREATE TYPE "BoardingState" AS ENUM ('ISSUED', 'BOARDED', 'INVALIDATED');

-- CreateTable
CREATE TABLE "BoardingPass" (
    "reservationId" UUID NOT NULL,
    "reference" VARCHAR(40) NOT NULL,
    "state" "BoardingState" NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "boardedAt" TIMESTAMPTZ(3),
    "invalidatedAt" TIMESTAMPTZ(3),

    CONSTRAINT "BoardingPass_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "BoardingEvent" (
    "id" BIGSERIAL NOT NULL,
    "reservationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" "BoardingState" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoardingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassengerBaggage" (
    "reservationId" UUID NOT NULL,
    "bags" INTEGER NOT NULL DEFAULT 0,
    "weightGrams" INTEGER NOT NULL DEFAULT 0,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PassengerBaggage_pkey" PRIMARY KEY ("reservationId")
);

-- CreateIndex
CREATE UNIQUE INDEX "BoardingPass_reference_key" ON "BoardingPass"("reference");

-- CreateIndex
CREATE INDEX "BoardingPass_state_issuedAt_idx" ON "BoardingPass"("state", "issuedAt");

-- CreateIndex
CREATE INDEX "BoardingEvent_reservationId_occurredAt_idx" ON "BoardingEvent"("reservationId", "occurredAt");

-- CreateIndex
CREATE INDEX "BoardingEvent_actorId_occurredAt_idx" ON "BoardingEvent"("actorId", "occurredAt");

-- AddForeignKey
ALTER TABLE "BoardingPass" ADD CONSTRAINT "BoardingPass_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "PassengerCheckIn"("reservationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardingEvent" ADD CONSTRAINT "BoardingEvent_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "BoardingPass"("reservationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardingEvent" ADD CONSTRAINT "BoardingEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassengerBaggage" ADD CONSTRAINT "PassengerBaggage_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PassengerBaggage"
ADD CONSTRAINT "passenger_baggage_bounds"
CHECK (
    "bags" BETWEEN 0 AND 6
    AND "weightGrams" BETWEEN 0 AND 60000
    AND (("bags" = 0) = ("weightGrams" = 0))
);

ALTER TABLE "BoardingPass"
ADD CONSTRAINT "boarding_pass_state_consistency"
CHECK (
    ("state" = 'ISSUED'
        AND "boardedAt" IS NULL
        AND "invalidatedAt" IS NULL)
    OR
    ("state" = 'BOARDED'
        AND "boardedAt" IS NOT NULL
        AND "invalidatedAt" IS NULL)
    OR
    ("state" = 'INVALIDATED'
        AND "boardedAt" IS NULL
        AND "invalidatedAt" IS NOT NULL)
);
COMMIT;
