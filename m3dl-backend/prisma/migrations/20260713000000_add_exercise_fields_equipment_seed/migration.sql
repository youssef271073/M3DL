-- Add new fields to Exercise model for global exercise database
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "aliases" JSONB DEFAULT '[]';
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "forceType" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "mechanic" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "grip" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "movementPattern" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "compoundIsolation" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "unilateralBilateral" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "isGlobal" BOOLEAN DEFAULT true;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "isApproved" BOOLEAN DEFAULT true;

-- Add missing fields to Equipment model
ALTER TABLE "Equipment" ADD COLUMN IF NOT EXISTS "type" TEXT;
ALTER TABLE "Equipment" ADD COLUMN IF NOT EXISTS "uuid" TEXT;

-- Create UserExercise model for private user exercises
CREATE TABLE IF NOT EXISTS "UserExercise" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "aliases" JSONB DEFAULT '[]',
    "primaryMuscle" TEXT,
    "secondaryMuscle" TEXT,
    "equipment" TEXT,
    "difficulty" TEXT DEFAULT 'beginner',
    "forceType" TEXT,
    "mechanic" TEXT,
    "grip" TEXT,
    "movementPattern" TEXT,
    "compoundIsolation" TEXT,
    "unilateralBilateral" TEXT,
    "imageUrl" TEXT,
    "videoUrl" TEXT,
    "instructions" TEXT,
    "isApproved" BOOLEAN DEFAULT false,
    "status" TEXT DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserExercise_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "UserExercise_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "UserExercise_userId_idx" ON "UserExercise"("userId");
CREATE INDEX IF NOT EXISTS "UserExercise_status_idx" ON "UserExercise"("status");