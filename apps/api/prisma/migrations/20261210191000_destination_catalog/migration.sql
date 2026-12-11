CREATE TYPE "DestinationCategory" AS ENUM ('ORBIT', 'MOON', 'TERRESTRIAL', 'GAS_GIANT', 'ICE_GIANT', 'STATION');
CREATE TYPE "DestinationStatus" AS ENUM ('CONCEPT', 'SIMULATION');

CREATE TABLE "destinations" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" "DestinationCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "radiusKm" DOUBLE PRECISION,
    "gravityMs2" DOUBLE PRECISION,
    "atmosphere" TEXT NOT NULL,
    "temperature" TEXT NOT NULL,
    "referenceDistanceKm" DOUBLE PRECISION NOT NULL,
    "distanceBasis" TEXT NOT NULL,
    "scienceSources" TEXT[] NOT NULL,
    "photoPath" TEXT,
    "texturePath" TEXT,
    "simulatedDurationHours" INTEGER NOT NULL,
    "experiences" TEXT[] NOT NULL,
    "status" "DestinationStatus" NOT NULL DEFAULT 'CONCEPT',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "destinations_slug_key" ON "destinations"("slug");
CREATE INDEX "destinations_category_status_idx" ON "destinations"("category", "status");
CREATE INDEX "destinations_featured_name_idx" ON "destinations"("featured", "name");
