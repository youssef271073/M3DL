-- ================= M3DL DIET — STORE MEAL SOURCE =================
-- Allow coaches to mark a diet meal as coming from the M3DL Store.
-- The meal is linked to a StoreProduct, and a frozen snapshot is kept so
-- the diet record never changes when the Super Owner later edits the product.

-- Add new columns to DietMeal
ALTER TABLE "DietMeal" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'regular';
ALTER TABLE "DietMeal" ADD COLUMN "storeProductId" TEXT;
ALTER TABLE "DietMeal" ADD COLUMN "storeSnapshot" JSONB;

-- Foreign key to StoreProduct
ALTER TABLE "DietMeal"
  ADD CONSTRAINT "DietMeal_storeProductId_fkey"
  FOREIGN KEY ("storeProductId") REFERENCES "StoreProduct"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Indexes
CREATE INDEX IF NOT EXISTS "DietMeal_source_idx" ON "DietMeal"("source");
CREATE INDEX IF NOT EXISTS "DietMeal_storeProductId_idx" ON "DietMeal"("storeProductId");

-- Backfill: existing meals stay 'regular'
UPDATE "DietMeal" SET "source" = 'regular' WHERE "source" IS NULL;
