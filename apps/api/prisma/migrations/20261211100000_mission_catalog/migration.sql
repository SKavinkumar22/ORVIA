BEGIN;

-- CreateEnum
CREATE TYPE "MissionStatus" AS ENUM ('CONCEPT', 'SIMULATION', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DepartureStatus" AS ENUM ('SCHEDULED', 'UNAVAILABLE', 'CANCELLED');

-- CreateTable
CREATE TABLE "spacecraft" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "passengerCapacity" INTEGER NOT NULL,
    "crewCapacity" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "spacecraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spacecraft_specifications" (
    "spacecraftId" UUID NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "spacecraft_specifications_pkey" PRIMARY KEY ("spacecraftId","label")
);

-- CreateTable
CREATE TABLE "spacecraft_facilities" (
    "spacecraftId" UUID NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "spacecraft_facilities_pkey" PRIMARY KEY ("spacecraftId","label")
);

-- CreateTable
CREATE TABLE "missions" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "destinationId" UUID NOT NULL,
    "spacecraftId" UUID NOT NULL,
    "status" "MissionStatus" NOT NULL DEFAULT 'CONCEPT',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "missions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_itinerary" (
    "missionId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "mission_itinerary_pkey" PRIMARY KEY ("missionId","position")
);

-- CreateTable
CREATE TABLE "mission_requirements" (
    "missionId" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "mission_requirements_pkey" PRIMARY KEY ("missionId","code")
);

-- CreateTable
CREATE TABLE "mission_departures" (
    "id" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "spacecraftId" UUID NOT NULL,
    "passengerCapacity" INTEGER NOT NULL,
    "allocatedCapacity" INTEGER NOT NULL DEFAULT 0,
    "departureAt" TIMESTAMPTZ(3) NOT NULL,
    "arrivalAt" TIMESTAMPTZ(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "status" "DepartureStatus" NOT NULL DEFAULT 'UNAVAILABLE',
    "currency" CHAR(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mission_departures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_requirements" (
    "departureId" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "departure_requirements_pkey" PRIMARY KEY ("departureId","code")
);

-- CreateTable
CREATE TABLE "travel_classes" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "rank" INTEGER NOT NULL,
    "accommodation" TEXT NOT NULL,
    "privacy" TEXT NOT NULL,
    "observation" TEXT NOT NULL,
    "hospitality" TEXT NOT NULL,
    "concierge" TEXT NOT NULL,
    "storage" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "travel_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_classes" (
    "missionId" UUID NOT NULL,
    "travelClassId" UUID NOT NULL,
    "accommodation" TEXT NOT NULL,

    CONSTRAINT "mission_classes_pkey" PRIMARY KEY ("missionId","travelClassId")
);

-- CreateTable
CREATE TABLE "departure_class_inventory" (
    "departureId" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "travelClassId" UUID NOT NULL,
    "capacity" INTEGER NOT NULL,
    "priceMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departure_class_inventory_pkey" PRIMARY KEY ("departureId","travelClassId")
);

-- CreateTable
CREATE TABLE "mission_catalog_audit" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(160) NOT NULL,
    "changes" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mission_catalog_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "spacecraft_slug_key" ON "spacecraft"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "spacecraft_id_passengerCapacity_key" ON "spacecraft"("id", "passengerCapacity");

-- CreateIndex
CREATE UNIQUE INDEX "missions_slug_key" ON "missions"("slug");

-- CreateIndex
CREATE INDEX "missions_destinationId_status_name_idx" ON "missions"("destinationId", "status", "name");

-- CreateIndex
CREATE INDEX "missions_spacecraftId_status_idx" ON "missions"("spacecraftId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "missions_id_spacecraftId_key" ON "missions"("id", "spacecraftId");

-- CreateIndex
CREATE INDEX "mission_departures_status_departureAt_idx" ON "mission_departures"("status", "departureAt");

-- CreateIndex
CREATE INDEX "mission_departures_spacecraftId_departureAt_idx" ON "mission_departures"("spacecraftId", "departureAt");

-- CreateIndex
CREATE UNIQUE INDEX "mission_departures_id_missionId_key" ON "mission_departures"("id", "missionId");

-- CreateIndex
CREATE UNIQUE INDEX "mission_departures_missionId_departureAt_key" ON "mission_departures"("missionId", "departureAt");

-- CreateIndex
CREATE UNIQUE INDEX "travel_classes_slug_key" ON "travel_classes"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "travel_classes_rank_key" ON "travel_classes"("rank");

-- CreateIndex
CREATE INDEX "mission_classes_travelClassId_missionId_idx" ON "mission_classes"("travelClassId", "missionId");

-- CreateIndex
CREATE INDEX "departure_class_inventory_missionId_travelClassId_idx" ON "departure_class_inventory"("missionId", "travelClassId");

-- CreateIndex
CREATE INDEX "mission_catalog_audit_actorId_createdAt_idx" ON "mission_catalog_audit"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "spacecraft_specifications" ADD CONSTRAINT "spacecraft_specifications_spacecraftId_fkey" FOREIGN KEY ("spacecraftId") REFERENCES "spacecraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spacecraft_facilities" ADD CONSTRAINT "spacecraft_facilities_spacecraftId_fkey" FOREIGN KEY ("spacecraftId") REFERENCES "spacecraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_spacecraftId_fkey" FOREIGN KEY ("spacecraftId") REFERENCES "spacecraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_itinerary" ADD CONSTRAINT "mission_itinerary_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_requirements" ADD CONSTRAINT "mission_requirements_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_departures" ADD CONSTRAINT "mission_departures_missionId_spacecraftId_fkey" FOREIGN KEY ("missionId", "spacecraftId") REFERENCES "missions"("id", "spacecraftId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mission_departures" ADD CONSTRAINT "mission_departures_spacecraftId_passengerCapacity_fkey" FOREIGN KEY ("spacecraftId", "passengerCapacity") REFERENCES "spacecraft"("id", "passengerCapacity") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_requirements" ADD CONSTRAINT "departure_requirements_departureId_fkey" FOREIGN KEY ("departureId") REFERENCES "mission_departures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_classes" ADD CONSTRAINT "mission_classes_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_classes" ADD CONSTRAINT "mission_classes_travelClassId_fkey" FOREIGN KEY ("travelClassId") REFERENCES "travel_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departure_class_inventory" ADD CONSTRAINT "departure_class_inventory_departureId_missionId_fkey" FOREIGN KEY ("departureId", "missionId") REFERENCES "mission_departures"("id", "missionId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_class_inventory" ADD CONSTRAINT "departure_class_inventory_missionId_travelClassId_fkey" FOREIGN KEY ("missionId", "travelClassId") REFERENCES "mission_classes"("missionId", "travelClassId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mission_catalog_audit" ADD CONSTRAINT "mission_catalog_audit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Checks complement the Prisma schema and run for imports as well as API writes.
ALTER TABLE "spacecraft" ADD CONSTRAINT "spacecraft_capacity_check"
  CHECK ("passengerCapacity" > 0 AND "crewCapacity" > 0);
ALTER TABLE "mission_itinerary" ADD CONSTRAINT "mission_itinerary_position_check" CHECK (position > 0);
ALTER TABLE "travel_classes" ADD CONSTRAINT "travel_class_rank_check" CHECK (rank > 0);
ALTER TABLE "mission_departures" ADD CONSTRAINT "departure_times_check"
  CHECK (isfinite("departureAt") AND isfinite("arrivalAt") AND "durationMinutes" > 0
    AND "arrivalAt" = "departureAt" + "durationMinutes" * INTERVAL '1 minute');
ALTER TABLE "mission_departures" ADD CONSTRAINT "departure_capacity_check"
  CHECK ("allocatedCapacity" BETWEEN 0 AND "passengerCapacity");
ALTER TABLE "mission_departures" ADD CONSTRAINT "departure_currency_check" CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE "departure_class_inventory" ADD CONSTRAINT "class_capacity_price_check"
  CHECK (capacity >= 0 AND "priceMinor" >= 0);

-- Update the parent counter atomically so concurrent class mutations cannot over-allocate.
CREATE FUNCTION orvia_adjust_departure_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  departure_id uuid;
  capacity_change integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    departure_id := OLD."departureId";
    capacity_change := -OLD.capacity;
  ELSIF TG_OP = 'INSERT' THEN
    departure_id := NEW."departureId";
    capacity_change := NEW.capacity;
  ELSE
    IF NEW."departureId" <> OLD."departureId" THEN
      RAISE EXCEPTION 'Inventory cannot be moved between departures' USING ERRCODE = '23514';
    END IF;
    departure_id := NEW."departureId";
    capacity_change := NEW.capacity - OLD.capacity;
  END IF;
  IF capacity_change <> 0 THEN
    UPDATE mission_departures SET "allocatedCapacity" = "allocatedCapacity" + capacity_change
      WHERE id = departure_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER orvia_departure_class_capacity
  AFTER INSERT OR UPDATE OR DELETE ON "departure_class_inventory"
  FOR EACH ROW EXECUTE FUNCTION orvia_adjust_departure_capacity();

CREATE FUNCTION orvia_guard_departure_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."allocatedCapacity" <> 0 THEN
      RAISE EXCEPTION 'Allocated capacity starts at zero' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."allocatedCapacity" <> OLD."allocatedCapacity" AND pg_trigger_depth() = 1 THEN
    RAISE EXCEPTION 'Allocated capacity is managed by departure inventory' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER orvia_departure_guard_capacity
  BEFORE INSERT OR UPDATE OF "allocatedCapacity" ON "mission_departures"
  FOR EACH ROW EXECUTE FUNCTION orvia_guard_departure_capacity();

COMMIT;
