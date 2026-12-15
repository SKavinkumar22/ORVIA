BEGIN;
-- CreateEnum
CREATE TYPE "MealPreference" AS ENUM ('STANDARD', 'VEGETARIAN', 'VEGAN', 'NO_PREFERENCE');

-- CreateEnum
CREATE TYPE "BeveragePreference" AS ENUM ('WATER', 'JUICE', 'TEA', 'COFFEE', 'NO_PREFERENCE');

-- CreateEnum
CREATE TYPE "CabinLighting" AS ENUM ('STANDARD', 'SOFT', 'REST');

-- CreateEnum
CREATE TYPE "CabinTemperature" AS ENUM ('STANDARD', 'COOL', 'WARM');

-- CreateEnum
CREATE TYPE "EntertainmentPreference" AS ENUM ('OBSERVATION', 'EDUCATIONAL', 'ENTERTAINMENT', 'QUIET', 'NO_PREFERENCE');

-- CreateEnum
CREATE TYPE "HospitalityStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "PassengerPreference" (
    "reservationId" UUID NOT NULL,
    "meal" "MealPreference" NOT NULL DEFAULT 'NO_PREFERENCE',
    "beverage" "BeveragePreference" NOT NULL DEFAULT 'NO_PREFERENCE',
    "lighting" "CabinLighting" NOT NULL DEFAULT 'STANDARD',
    "temperature" "CabinTemperature" NOT NULL DEFAULT 'STANDARD',
    "entertainment" "EntertainmentPreference" NOT NULL DEFAULT 'NO_PREFERENCE',
    "quietRest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PassengerPreference_pkey" PRIMARY KEY ("reservationId")
);

-- CreateTable
CREATE TABLE "HospitalityRequest" (
    "id" UUID NOT NULL,
    "reservationId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "serviceCode" VARCHAR(40) NOT NULL,
    "status" "HospitalityStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "HospitalityRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HospitalityEvent" (
    "id" BIGSERIAL NOT NULL,
    "hospitalityRequestId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "status" "HospitalityStatus" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HospitalityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HospitalityRequest_reservationId_status_idx" ON "HospitalityRequest"("reservationId", "status");

-- CreateIndex
CREATE INDEX "HospitalityRequest_status_createdAt_idx" ON "HospitalityRequest"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "HospitalityRequest_reservationId_requestId_key" ON "HospitalityRequest"("reservationId", "requestId");

-- CreateIndex
CREATE INDEX "HospitalityEvent_hospitalityRequestId_occurredAt_idx" ON "HospitalityEvent"("hospitalityRequestId", "occurredAt");

-- CreateIndex
CREATE INDEX "HospitalityEvent_actorId_occurredAt_idx" ON "HospitalityEvent"("actorId", "occurredAt");

-- AddForeignKey
ALTER TABLE "PassengerPreference" ADD CONSTRAINT "PassengerPreference_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalityRequest" ADD CONSTRAINT "HospitalityRequest_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalityEvent" ADD CONSTRAINT "HospitalityEvent_hospitalityRequestId_fkey" FOREIGN KEY ("hospitalityRequestId") REFERENCES "HospitalityRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalityEvent" ADD CONSTRAINT "HospitalityEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "hospitality_active_service_key"
ON "HospitalityRequest" ("reservationId", "serviceCode")
WHERE "status" IN ('REQUESTED', 'ACCEPTED');
COMMIT;
