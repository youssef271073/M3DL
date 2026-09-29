-- Sprint 13.1 — Rename Workout Models for Future-Proof Naming
-- GeneratedWorkout → WorkoutPlan
-- GeneratedWorkoutDay → WorkoutDay
-- GeneratedExercise → WorkoutExercise
-- No data loss. Only table/constraint/index renames.

ALTER TABLE IF EXISTS "GeneratedWorkout" RENAME TO "WorkoutPlan";
ALTER TABLE IF EXISTS "GeneratedWorkoutDay" RENAME TO "WorkoutDay";
ALTER TABLE IF EXISTS "GeneratedExercise" RENAME TO "WorkoutExercise";

-- Rename primary key sequences and default values
ALTER TABLE "WorkoutDay" RENAME CONSTRAINT "GeneratedWorkoutDay_pkey" TO "WorkoutDay_pkey";
ALTER TABLE "WorkoutExercise" RENAME CONSTRAINT "GeneratedExercise_pkey" TO "WorkoutExercise_pkey";

-- Rename foreign key constraints
ALTER TABLE "WorkoutDay" RENAME CONSTRAINT "GeneratedWorkoutDay_workoutId_fkey" TO "WorkoutDay_workoutId_fkey";
ALTER TABLE "WorkoutExercise" RENAME CONSTRAINT "GeneratedExercise_workoutDayId_fkey" TO "WorkoutExercise_workoutDayId_fkey";
ALTER TABLE "WorkoutExercise" RENAME CONSTRAINT "GeneratedExercise_exerciseId_fkey" TO "WorkoutExercise_exerciseId_fkey";

-- Rename indexes
ALTER INDEX IF EXISTS "GeneratedWorkoutDay_workoutId_idx" RENAME TO "WorkoutDay_workoutId_idx";
ALTER INDEX IF EXISTS "GeneratedExercise_workoutDayId_idx" RENAME TO "WorkoutExercise_workoutDayId_idx";
ALTER INDEX IF EXISTS "GeneratedExercise_exerciseId_idx" RENAME TO "WorkoutExercise_exerciseId_idx";
ALTER INDEX IF EXISTS "GeneratedWorkout_traineeId_idx" RENAME TO "WorkoutPlan_traineeId_idx";
ALTER INDEX IF EXISTS "GeneratedWorkout_traineeId_active_idx" RENAME TO "WorkoutPlan_traineeId_active_idx";

-- Update the _prisma_migrations table to track this migration