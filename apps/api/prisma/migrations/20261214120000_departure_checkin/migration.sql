BEGIN;
-- CreateTable
CREATE TABLE "DepartureChecklist" (
    "reservationId" UUID NOT NULL,
    "simulationAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "itineraryReviewed" BOOLEAN NOT NULL DEFAULT false,
    "departureInstructionsReviewed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DepartureChecklist_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "PassengerCheckIn" (
    "reservationId" UUID NOT NULL,
    "reference" VARCHAR(40) NOT NULL,
    "checkedInAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassengerCheckIn_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "CheckInEvent" (
    "id" BIGSERIAL NOT NULL,
    "reservationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckInEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PassengerCheckIn_reference_key" ON "PassengerCheckIn"("reference");

-- CreateIndex
CREATE INDEX "CheckInEvent_reservationId_occurredAt_idx" ON "CheckInEvent"("reservationId", "occurredAt");

-- CreateIndex
CREATE INDEX "CheckInEvent_actorId_occurredAt_idx" ON "CheckInEvent"("actorId", "occurredAt");

-- AddForeignKey
ALTER TABLE "DepartureChecklist" ADD CONSTRAINT "DepartureChecklist_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassengerCheckIn" ADD CONSTRAINT "PassengerCheckIn_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInEvent" ADD CONSTRAINT "CheckInEvent_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "PassengerCheckIn"("reservationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInEvent" ADD CONSTRAINT "CheckInEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
