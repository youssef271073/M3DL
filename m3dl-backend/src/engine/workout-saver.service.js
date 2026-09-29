'use strict';

/**
 * Workout Plan Saver - Step 8 of the Workout Generation Pipeline
 * Persists the workout plan to the database using generic model names:
 * WorkoutPlan, WorkoutDay, WorkoutExercise.
 * 
 * A WorkoutPlan may come from:
 * - Rule-Based Engine
 * - Coach
 * - AI Assistant
 * - Imported Template
 * - Manual Builder
 */

const prisma = require('../config/prisma');

const WORKOUT_VERSION = '1.0';

/**
 * Save a validated workout plan to the database.
 * @param {Object} plan - Plan object with days[].exercises[]
 * @param {Object} analyzedProfile - Analyzed user profile
 * @param {string} traineeId - Trainee profile ID
 * @param {boolean} isStarter - Whether starter workout
 * @returns {Promise<Object>} Saved workout plan
 */
async function saveWorkoutPlan(plan, analyzedProfile, traineeId, isStarter = false) {
  const { goal, experience, availableDays, priorityMuscle } = analyzedProfile;
  const totalWeeklyVolume = calculateTotalVolume(plan);

  // Insert workout plan
  const [result] = await prisma.$queryRawUnsafe(`
    INSERT INTO "WorkoutPlan" ("traineeId", "workoutVersion", "weeklyVolume", "priorityMuscle", "goal", "experience", "availableDays", "isActive", "isStarter", "metadata", "createdAt", "updatedAt")
    VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9::jsonb, NOW(), NOW())
    RETURNING "id"
  `, traineeId, WORKOUT_VERSION, totalWeeklyVolume, priorityMuscle || null, goal, experience, availableDays, isStarter,
    JSON.stringify({
      source: 'rule_engine',
      version: WORKOUT_VERSION,
      templateUsed: plan.templateName,
      generatedAt: new Date().toISOString()
    })
  );

  const workoutPlanId = result.id;

  // Insert days and exercises
  for (const day of plan.days) {
    const totalSets = day.totalSets || calculateDayTotalSets(day);
    const exerciseCount = day.exercises ? day.exercises.length : 0;

    const [dayResult] = await prisma.$queryRawUnsafe(`
      INSERT INTO "WorkoutDay" ("workoutId", "dayNumber", "name", "focus", "totalExercises", "totalSets", "dayVolume", "createdAt")
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      RETURNING "id"
    `, workoutPlanId, day.dayNumber, day.name || `Day ${day.dayNumber}`, day.focus || null,
      exerciseCount, totalSets, day.dayVolume || totalSets
    );

    const dayId = dayResult.id;

    if (day.exercises && day.exercises.length > 0) {
      for (let i = 0; i < day.exercises.length; i++) {
        const ex = day.exercises[i];
        await prisma.$queryRawUnsafe(`
          INSERT INTO "WorkoutExercise" ("workoutDayId", "exerciseId", "exerciseOrder", "movementPattern", "sets", "reps", "restSeconds", "notes", "createdAt")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
        `, dayId, ex.exerciseId, i + 1, ex.movementPattern || null,
          ex.sets || 3, ex.reps || '8-12', ex.restSeconds || 60, ex.notes || null
        );
      }
    }
  }

  return getWorkoutPlanById(workoutPlanId);
}

/**
 * Get workout plan by ID with all nested relations.
 */
async function getWorkoutPlanById(workoutPlanId) {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT 
      wp."id", wp."traineeId", wp."workoutVersion", wp."weeklyVolume", 
      wp."priorityMuscle", wp."goal", wp."experience", wp."availableDays",
      wp."isActive", wp."isStarter", wp."metadata", wp."createdAt", wp."updatedAt",
      wd.id as "dayId", wd."dayNumber", wd."name" as "dayName", wd."focus", 
      wd."totalExercises", wd."totalSets", wd."dayVolume",
      we.id as "rowExerciseId", we."exerciseOrder", we."movementPattern", 
      we."sets", we."reps", we."restSeconds", we."notes",
      e."name" as "exerciseName", e."nameAr" as "exerciseNameAr",
      e."imageUrl", e."videoUrl", e."difficulty", e."thumbnailUrl"
    FROM "WorkoutPlan" wp
    LEFT JOIN "WorkoutDay" wd ON wd."workoutId" = wp."id"
    LEFT JOIN "WorkoutExercise" we ON we."workoutDayId" = wd."id"
    LEFT JOIN "Exercise" e ON e."id" = we."exerciseId"
    WHERE wp."id" = $1
    ORDER BY wd."dayNumber" ASC, we."exerciseOrder" ASC
  `, workoutPlanId);

  if (!rows || rows.length === 0) return null;

  const plan = {
    id: rows[0].id,
    traineeId: rows[0].traineeId,
    workoutVersion: rows[0].workoutVersion,
    weeklyVolume: rows[0].weeklyVolume,
    priorityMuscle: rows[0].priorityMuscle,
    goal: rows[0].goal,
    experience: rows[0].experience,
    availableDays: rows[0].availableDays,
    isActive: rows[0].isActive,
    isStarter: rows[0].isStarter,
    metadata: rows[0].metadata,
    createdAt: rows[0].createdAt,
    updatedAt: rows[0].updatedAt,
    days: []
  };

  const dayMap = {};
  for (const row of rows) {
    if (!row.dayId) continue;
    if (!dayMap[row.dayId]) {
      dayMap[row.dayId] = {
        id: row.dayId,
        dayNumber: row.dayNumber,
        name: row.dayName,
        focus: row.focus,
        totalExercises: row.totalExercises,
        totalSets: row.totalSets,
        dayVolume: row.dayVolume,
        exercises: []
      };
    }
    if (row.rowExerciseId) {
      dayMap[row.dayId].exercises.push({
        id: row.rowExerciseId,
        exerciseOrder: row.exerciseOrder,
        movementPattern: row.movementPattern,
        sets: row.sets,
        reps: row.reps,
        restSeconds: row.restSeconds,
        notes: row.notes,
        exercise: row.exerciseName ? {
          name: row.exerciseName,
          nameAr: row.exerciseNameAr,
          imageUrl: row.imageUrl,
          videoUrl: row.videoUrl,
          difficulty: row.difficulty,
          thumbnailUrl: row.thumbnailUrl
        } : null
      });
    }
  }

  plan.days = Object.values(dayMap).sort((a, b) => a.dayNumber - b.dayNumber);
  return plan;
}

function calculateTotalVolume(plan) {
  let total = 0;
  for (const day of (plan.days || [])) {
    if (day.exercises) {
      total += day.exercises.reduce((sum, ex) => sum + (ex.sets || 3), 0);
    }
  }
  return total;
}

function calculateDayTotalSets(day) {
  if (!day.exercises) return 0;
  return day.exercises.reduce((sum, ex) => sum + (ex.sets || 3), 0);
}

async function getLatestWorkoutPlan(traineeId) {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT "id" FROM "WorkoutPlan" 
    WHERE "traineeId" = $1 AND "isActive" = true 
    ORDER BY "createdAt" DESC LIMIT 1
  `, traineeId);
  if (!rows || rows.length === 0) return null;
  return getWorkoutPlanById(rows[0].id);
}

async function deactivateOldWorkoutPlans(traineeId) {
  await prisma.$executeRawUnsafe(`
    UPDATE "WorkoutPlan" SET "isActive" = false 
    WHERE "traineeId" = $1 AND "isActive" = true
  `, traineeId);
}

async function getWorkoutPlanHistory(traineeId, limit = 10) {
  return prisma.$queryRawUnsafe(`
    SELECT wp."id", wp."workoutVersion", wp."weeklyVolume", 
           wp."priorityMuscle", wp."goal", wp."experience", 
           wp."availableDays", wp."isActive", wp."isStarter", wp."createdAt",
           (SELECT COUNT(*) FROM "WorkoutDay" wd WHERE wd."workoutId" = wp."id") as "dayCount",
           (SELECT COALESCE(SUM("totalSets"), 0) FROM "WorkoutDay" wd WHERE wd."workoutId" = wp."id") as "totalSets"
    FROM "WorkoutPlan" wp
    WHERE wp."traineeId" = $1
    ORDER BY wp."createdAt" DESC
    LIMIT $2
  `, traineeId, limit);
}

module.exports = {
  saveWorkoutPlan,
  getLatestWorkoutPlan,
  deactivateOldWorkoutPlans,
  getWorkoutPlanHistory,
  getWorkoutPlanById
};