-- Sprint 13.1 — M3DL Rule-Based Workout Engine
-- PostgreSQL syntax

-- ================= WORKOUT TEMPLATES =================

CREATE TABLE IF NOT EXISTS "WorkoutTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "requiredDays" INTEGER NOT NULL,
    "applicableGoals" TEXT NOT NULL DEFAULT '[]',
    "applicableExperience" TEXT NOT NULL DEFAULT '[]',
    "priorityMuscleEligible" BOOLEAN NOT NULL DEFAULT false,
    "upperLowerSplit" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "TemplateDay" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "templateId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "focus" TEXT,
    "movementPatterns" TEXT NOT NULL DEFAULT '[]',
    "maxExercises" INTEGER,
    "minExercises" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TemplateDay_templateId_idx" ON "TemplateDay"("templateId");

-- ================= MOVEMENT PATTERNS =================

CREATE TABLE IF NOT EXISTS "MovementPattern" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "name" TEXT NOT NULL UNIQUE,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ================= EXERCISE ALTERNATIVES =================

CREATE TABLE IF NOT EXISTS "ExerciseAlternative" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "exerciseId" TEXT NOT NULL,
    "alternativeExerciseId" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ExerciseAlternative_exerciseId_idx" ON "ExerciseAlternative"("exerciseId");
CREATE UNIQUE INDEX IF NOT EXISTS "ExerciseAlternative_pair_unique" ON "ExerciseAlternative"("exerciseId", "alternativeExerciseId");

-- ================= GENERATED WORKOUTS =================

CREATE TABLE IF NOT EXISTS "GeneratedWorkout" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "traineeId" TEXT NOT NULL,
    "templateId" TEXT,
    "workoutVersion" TEXT NOT NULL DEFAULT '1.0',
    "weeklyVolume" INTEGER NOT NULL DEFAULT 0,
    "priorityMuscle" TEXT,
    "goal" TEXT,
    "experience" TEXT,
    "availableDays" INTEGER NOT NULL DEFAULT 3,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isStarter" BOOLEAN NOT NULL DEFAULT false,
    "metadata" TEXT DEFAULT '{}',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "GeneratedWorkout_traineeId_idx" ON "GeneratedWorkout"("traineeId");
CREATE INDEX IF NOT EXISTS "GeneratedWorkout_traineeId_active_idx" ON "GeneratedWorkout"("traineeId", "isActive");

CREATE TABLE IF NOT EXISTS "GeneratedWorkoutDay" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "workoutId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "focus" TEXT,
    "totalExercises" INTEGER NOT NULL DEFAULT 0,
    "totalSets" INTEGER NOT NULL DEFAULT 0,
    "dayVolume" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "GeneratedWorkoutDay_workoutId_idx" ON "GeneratedWorkoutDay"("workoutId");

CREATE TABLE IF NOT EXISTS "GeneratedExercise" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "workoutDayId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "exerciseOrder" INTEGER NOT NULL DEFAULT 1,
    "movementPattern" TEXT,
    "sets" INTEGER NOT NULL DEFAULT 3,
    "reps" TEXT NOT NULL DEFAULT '10',
    "restSeconds" INTEGER NOT NULL DEFAULT 60,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "GeneratedExercise_workoutDayId_idx" ON "GeneratedExercise"("workoutDayId");
CREATE INDEX IF NOT EXISTS "GeneratedExercise_exerciseId_idx" ON "GeneratedExercise"("exerciseId");

-- ================= EXERCISE AUDIT =================

CREATE TABLE IF NOT EXISTS "ExerciseAudit" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "exerciseId" TEXT NOT NULL,
    "missingImage" BOOLEAN NOT NULL DEFAULT false,
    "missingVideo" BOOLEAN NOT NULL DEFAULT false,
    "missingThumbnail" BOOLEAN NOT NULL DEFAULT false,
    "missingDescription" BOOLEAN NOT NULL DEFAULT false,
    "missingEquipment" BOOLEAN NOT NULL DEFAULT false,
    "missingMovementPattern" BOOLEAN NOT NULL DEFAULT false,
    "missingMuscleMapping" BOOLEAN NOT NULL DEFAULT false,
    "incomplete" BOOLEAN NOT NULL DEFAULT false,
    "lastAuditedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExerciseAudit_exerciseId_unique" ON "ExerciseAudit"("exerciseId");

-- Add movementPatternId to Exercise table
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "movementPatternId" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "exerciseFamily" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "thumbnailUrl" TEXT;
ALTER TABLE "Exercise" ADD COLUMN IF NOT EXISTS "mediaComplete" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Exercise_movementPatternId_idx" ON "Exercise"("movementPatternId");

-- Add foreign key constraints
ALTER TABLE "TemplateDay" ADD CONSTRAINT "TemplateDay_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkoutTemplate"("id") ON DELETE CASCADE;
ALTER TABLE "ExerciseAlternative" ADD CONSTRAINT "ExerciseAlternative_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE;
ALTER TABLE "ExerciseAlternative" ADD CONSTRAINT "ExerciseAlternative_alternativeExerciseId_fkey" FOREIGN KEY ("alternativeExerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE;
ALTER TABLE "GeneratedWorkout" ADD CONSTRAINT "GeneratedWorkout_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "TraineeProfile"("id") ON DELETE CASCADE;
ALTER TABLE "GeneratedWorkout" ADD CONSTRAINT "GeneratedWorkout_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkoutTemplate"("id") ON DELETE SET NULL;
ALTER TABLE "GeneratedWorkoutDay" ADD CONSTRAINT "GeneratedWorkoutDay_workoutId_fkey" FOREIGN KEY ("workoutId") REFERENCES "GeneratedWorkout"("id") ON DELETE CASCADE;
ALTER TABLE "GeneratedExercise" ADD CONSTRAINT "GeneratedExercise_workoutDayId_fkey" FOREIGN KEY ("workoutDayId") REFERENCES "GeneratedWorkoutDay"("id") ON DELETE CASCADE;
ALTER TABLE "GeneratedExercise" ADD CONSTRAINT "GeneratedExercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE;
ALTER TABLE "ExerciseAudit" ADD CONSTRAINT "ExerciseAudit_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise"("id") ON DELETE CASCADE;