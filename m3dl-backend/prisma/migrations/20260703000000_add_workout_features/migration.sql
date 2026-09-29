-- Add warmup and progressive overload fields to PlanExercise
ALTER TABLE "PlanExercise" ADD COLUMN IF NOT EXISTS "warmupSet1Percent" DOUBLE PRECISION DEFAULT 50;
ALTER TABLE "PlanExercise" ADD COLUMN IF NOT EXISTS "warmupSet2Percent" DOUBLE PRECISION DEFAULT 75;
ALTER TABLE "PlanExercise" ADD COLUMN IF NOT EXISTS "progressiveOverload" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PlanExercise" ADD COLUMN IF NOT EXISTS "progressiveOverloadIncrement" DOUBLE PRECISION DEFAULT 2.5;

-- Add RPE and difficulty to WorkoutLog
ALTER TABLE "WorkoutLog" ADD COLUMN IF NOT EXISTS "rpe" TEXT;
ALTER TABLE "WorkoutLog" ADD COLUMN IF NOT EXISTS "difficulty" TEXT;
ALTER TABLE "WorkoutLog" ADD COLUMN IF NOT EXISTS "isWarmup" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WorkoutLog" ADD COLUMN IF NOT EXISTS "sessionId" TEXT;

-- Create WorkoutSession table
CREATE TABLE IF NOT EXISTS "WorkoutSession" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "planId" TEXT,
    "dayNumber" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "totalTimeSeconds" INTEGER,
    "totalVolume" DOUBLE PRECISION DEFAULT 0,
    "exercisesCompleted" INTEGER DEFAULT 0,
    "setsCompleted" INTEGER DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutSession_pkey" PRIMARY KEY ("id")
);

-- Create ProgressiveOverloadLog table
CREATE TABLE IF NOT EXISTS "ProgressiveOverloadLog" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "planExerciseId" TEXT,
    "sessionId" TEXT,
    "previousWeight" DOUBLE PRECISION,
    "suggestedWeight" DOUBLE PRECISION,
    "approved" BOOLEAN,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressiveOverloadLog_pkey" PRIMARY KEY ("id")
);

-- Add indexes
CREATE INDEX IF NOT EXISTS "WorkoutSession_traineeId_idx" ON "WorkoutSession"("traineeId");
CREATE INDEX IF NOT EXISTS "WorkoutSession_status_idx" ON "WorkoutSession"("status");
CREATE INDEX IF NOT EXISTS "ProgressiveOverloadLog_traineeId_idx" ON "ProgressiveOverloadLog"("traineeId");
CREATE INDEX IF NOT EXISTS "ProgressiveOverloadLog_exerciseId_idx" ON "ProgressiveOverloadLog"("exerciseId");
CREATE INDEX IF NOT EXISTS "WorkoutLog_sessionId_idx" ON "WorkoutLog"("sessionId");