/**
 * Run the rename migration (GeneratedWorkout → WorkoutPlan, etc.)
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const statements = [
  `ALTER TABLE IF EXISTS "GeneratedWorkout" RENAME TO "WorkoutPlan"`,
  `ALTER TABLE IF EXISTS "GeneratedWorkoutDay" RENAME TO "WorkoutDay"`,
  `ALTER TABLE IF EXISTS "GeneratedExercise" RENAME TO "WorkoutExercise"`,
  `ALTER TABLE IF EXISTS "WorkoutDay" RENAME CONSTRAINT "GeneratedWorkoutDay_pkey" TO "WorkoutDay_pkey"`,
  `ALTER TABLE IF EXISTS "WorkoutExercise" RENAME CONSTRAINT "GeneratedExercise_pkey" TO "WorkoutExercise_pkey"`,
  `ALTER INDEX IF EXISTS "GeneratedWorkoutDay_workoutId_idx" RENAME TO "WorkoutDay_workoutId_idx"`,
  `ALTER INDEX IF EXISTS "GeneratedExercise_workoutDayId_idx" RENAME TO "WorkoutExercise_workoutDayId_idx"`,
  `ALTER INDEX IF EXISTS "GeneratedExercise_exerciseId_idx" RENAME TO "WorkoutExercise_exerciseId_idx"`,
  `ALTER INDEX IF EXISTS "GeneratedWorkout_traineeId_idx" RENAME TO "WorkoutPlan_traineeId_idx"`,
  `ALTER INDEX IF EXISTS "GeneratedWorkout_traineeId_active_idx" RENAME TO "WorkoutPlan_traineeId_active_idx"`
];

async function run() {
  for (const stmt of statements) {
    try {
      await prisma.$executeRawUnsafe(stmt);
      console.log('OK:', stmt.substring(0, 80));
    } catch (e) {
      // May already exist
      console.log('WARN:', e.message.substring(0, 100));
    }
  }
  console.log('Rename migration completed.');
  await prisma.$disconnect();
}

run();