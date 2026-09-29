-- Sprint 9 Part 1.3 - Final Exercise Database Audit Migration

-- Add new columns to Exercise
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "aliases" JSONB DEFAULT '[]';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "secondaryMuscleIds" TEXT[] DEFAULT '{}';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "alternativeEquipmentIds" TEXT[] DEFAULT '{}';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "exerciseType" TEXT DEFAULT 'Hypertrophy';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "mainMovement" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "forceType" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "mechanic" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "grip" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "movementPattern" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "compoundIsolation" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "unilateralBilateral" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "isGlobal" BOOLEAN DEFAULT true;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "isApproved" BOOLEAN DEFAULT true;

-- Add columns to Equipment
ALTER TABLE "Equipment" ADD COLUMN IF NOT EXISTS "imageName" TEXT;

-- Create indexes for search performance
CREATE INDEX IF NOT EXISTS "Exercise_name_idx" ON "Exercise"("name");
CREATE INDEX IF NOT EXISTS "Exercise_exerciseType_idx" ON "Exercise"("exerciseType");
CREATE INDEX IF NOT EXISTS "Exercise_mainMovement_idx" ON "Exercise"("mainMovement");
CREATE INDEX IF NOT EXISTS "Exercise_forceType_idx" ON "Exercise"("forceType");
CREATE INDEX IF NOT EXISTS "Exercise_unilateralBilateral_idx" ON "Exercise"("unilateralBilateral");
CREATE INDEX IF NOT EXISTS "Equipment_name_idx" ON "Equipment"("name");
CREATE INDEX IF NOT EXISTS "Equipment_type_idx" ON "Equipment"("type");