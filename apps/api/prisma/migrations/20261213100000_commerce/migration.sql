BEGIN;
-- CreateEnum
CREATE TYPE "StoreCategory" AS ENUM ('APPAREL', 'EQUIPMENT', 'PERSONAL_CARE', 'NUTRITION', 'ACCESSORIES', 'COLLECTIBLES');

-- CreateEnum
CREATE TYPE "StoreState" AS ENUM ('PENDING_PAYMENT', 'CANCELLED', 'EXPIRED', 'PAYMENT_CONFIRMED');

-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('SPACEPORT', 'SIMULATED_DELIVERY');

-- CreateEnum
CREATE TYPE "StockAction" AS ENUM ('OPENING', 'ADJUST', 'HOLD', 'RELEASE');

-- CreateTable
CREATE TABLE "Product" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "StoreCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priceMinor" INTEGER NOT NULL,
    "images" TEXT[],
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "essential" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "ProductMission" (
    "slug" TEXT NOT NULL,
    "missionId" UUID NOT NULL,

    CONSTRAINT "ProductMission_pkey" PRIMARY KEY ("slug","missionId")
);

-- CreateTable
CREATE TABLE "Variant" (
    "sku" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "onHand" INTEGER NOT NULL,
    "reserved" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Variant_pkey" PRIMARY KEY ("sku")
);

-- CreateTable
CREATE TABLE "SavedProduct" (
    "userId" UUID NOT NULL,
    "slug" TEXT NOT NULL,

    CONSTRAINT "SavedProduct_pkey" PRIMARY KEY ("userId","slug")
);

-- CreateTable
CREATE TABLE "CartLine" (
    "userId" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "quotedMinor" INTEGER NOT NULL,

    CONSTRAINT "CartLine_pkey" PRIMARY KEY ("userId","sku")
);

-- CreateTable
CREATE TABLE "StoreOrder" (
    "reference" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "cartHash" TEXT NOT NULL,
    "totalMinor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'USD',
    "preference" "DeliveryMode" NOT NULL,
    "state" "StoreState" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StoreOrder_pkey" PRIMARY KEY ("reference")
);

-- CreateTable
CREATE TABLE "OrderLine" (
    "reference" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "priceMinor" INTEGER NOT NULL,

    CONSTRAINT "OrderLine_pkey" PRIMARY KEY ("reference","sku")
);

-- CreateTable
CREATE TABLE "StoreEvent" (
    "reference" UUID NOT NULL,
    "state" "StoreState" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreEvent_pkey" PRIMARY KEY ("reference","state")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" UUID NOT NULL,
    "requestId" UUID,
    "actorId" UUID,
    "reference" UUID,
    "sku" TEXT NOT NULL,
    "action" "StockAction" NOT NULL,
    "delta" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Variant_slug_label_key" ON "Variant"("slug", "label");

-- CreateIndex
CREATE INDEX "StoreOrder_state_expiresAt_idx" ON "StoreOrder"("state", "expiresAt");

-- CreateIndex
CREATE INDEX "StoreOrder_userId_createdAt_idx" ON "StoreOrder"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StoreOrder_userId_requestId_key" ON "StoreOrder"("userId", "requestId");

-- CreateIndex
CREATE INDEX "StockMovement_sku_at_idx" ON "StockMovement"("sku", "at");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_actorId_requestId_key" ON "StockMovement"("actorId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_reference_sku_action_key" ON "StockMovement"("reference", "sku", "action");

-- AddForeignKey
ALTER TABLE "ProductMission" ADD CONSTRAINT "ProductMission_slug_fkey" FOREIGN KEY ("slug") REFERENCES "Product"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductMission" ADD CONSTRAINT "ProductMission_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_slug_fkey" FOREIGN KEY ("slug") REFERENCES "Product"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedProduct" ADD CONSTRAINT "SavedProduct_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedProduct" ADD CONSTRAINT "SavedProduct_slug_fkey" FOREIGN KEY ("slug") REFERENCES "Product"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartLine" ADD CONSTRAINT "CartLine_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartLine" ADD CONSTRAINT "CartLine_sku_fkey" FOREIGN KEY ("sku") REFERENCES "Variant"("sku") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_reference_fkey" FOREIGN KEY ("reference") REFERENCES "StoreOrder"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_sku_fkey" FOREIGN KEY ("sku") REFERENCES "Variant"("sku") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreEvent" ADD CONSTRAINT "StoreEvent_reference_fkey" FOREIGN KEY ("reference") REFERENCES "StoreOrder"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_reference_sku_fkey" FOREIGN KEY ("reference", "sku") REFERENCES "OrderLine"("reference", "sku") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_sku_fkey" FOREIGN KEY ("sku") REFERENCES "Variant"("sku") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Product" ADD CHECK ("priceMinor" BETWEEN 1 AND 1000000);
ALTER TABLE "Variant" ADD CHECK (reserved >= 0 AND reserved <= "onHand" AND "onHand" <= 1000000);
ALTER TABLE "CartLine" ADD CHECK (quantity BETWEEN 1 AND 10 AND "quotedMinor" > 0);
ALTER TABLE "StoreOrder" ADD CHECK ("totalMinor" > 0 AND currency='USD' AND "expiresAt" > "createdAt");
ALTER TABLE "OrderLine" ADD CHECK (quantity BETWEEN 1 AND 10 AND "priceMinor" > 0);
ALTER TABLE "StockMovement" ADD CHECK (
 (action='OPENING' AND "reference" IS NULL AND delta >= 0) OR
 (action='ADJUST' AND "actorId" IS NOT NULL AND "requestId" IS NOT NULL AND delta <> 0) OR
 (action='HOLD' AND "reference" IS NOT NULL AND delta > 0) OR
 (action='RELEASE' AND "reference" IS NOT NULL AND delta < 0));
CREATE UNIQUE INDEX stock_opening_once ON "StockMovement"(sku) WHERE action='OPENING';
CREATE FUNCTION protect_store_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Order lines are immutable';
END $$;
CREATE TRIGGER immutable_order_lines BEFORE UPDATE OR DELETE ON "OrderLine"
FOR EACH ROW EXECUTE FUNCTION protect_store_snapshot();

CREATE FUNCTION validate_store_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(OLD)-'state') IS DISTINCT FROM (to_jsonb(NEW)-'state')
    OR OLD.state <> 'PENDING_PAYMENT'
    OR NEW.state NOT IN ('CANCELLED','EXPIRED')
    OR (NEW.state='EXPIRED' AND OLD."expiresAt" > clock_timestamp())
  THEN RAISE EXCEPTION 'Invalid order transition'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER store_transition BEFORE UPDATE ON "StoreOrder"
FOR EACH ROW EXECUTE FUNCTION validate_store_transition();
COMMIT;
