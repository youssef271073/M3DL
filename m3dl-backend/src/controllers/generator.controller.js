'use strict';

/**
 * Generator Controller
 * POST /api/workouts/generate
 * POST /api/workouts/starter
 * GET  /api/workouts/current
 * GET  /api/workouts/history
 * GET  /api/engine/templates
 * GET  /api/engine/movement-patterns
 * GET  /api/engine/audit
 */

const asyncHandler = require('../middlewares/asyncHandler');
const { success } = require('../utils/response');
const AppError = require('../utils/AppError');
const { getTraineeProfileForUser } = require('../utils/access');
const prisma = require('../config/prisma');

const workoutEngine = require('../engine/workout-engine.service');
const templateSelector = require('../engine/template-selector.service');
const movementPatternBuilder = require('../engine/movement-pattern-builder.service');
const profileAnalyzer = require('../engine/profile-analyzer.service');
const planSaver = require('../engine/workout-saver.service');

/**
 * POST /api/workouts/generate
 * Generate a rule-based workout plan for the authenticated trainee.
 * Uses only: User Profile, Workout Rules, Templates, Exercise Database.
 * No AI. No LLM. No prompts. No generated exercise names.
 */
const generateWorkout = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  const {
    priorityMuscle = 'no_preference',
    availableDays = 3,
    gymType = 'standard',
    equipment,
    injuries
  } = req.body;

  if (availableDays && (availableDays < 2 || availableDays > 6)) {
    throw new AppError('Available days must be between 2 and 6', 400, 'INVALID_DAYS');
  }

  const validMuscles = ['chest', 'back', 'shoulders', 'arms', 'legs', 'no_preference'];
  if (priorityMuscle && !validMuscles.includes(priorityMuscle.toLowerCase())) {
    throw new AppError('Invalid priority muscle. Valid: chest, back, shoulders, arms, legs, no_preference', 400, 'INVALID_PRIORITY_MUSCLE');
  }

  // Generate the workout plan
  const plan = await workoutEngine.generateWorkout(traineeProfile, {
    priorityMuscle: priorityMuscle.toLowerCase(),
    availableDays: parseInt(availableDays),
    gymType: gymType.toLowerCase(),
    availableEquipment: Array.isArray(equipment) ? equipment : [],
    injuries: Array.isArray(injuries) ? injuries : []
  });

  // QUALITY GATE: Simulator must pass before saving
  if (!plan.simulation || !plan.simulation.valid) {
    const failReasons = plan.simulation ? plan.simulation.failConditions : ['Simulation not run'];
    throw new AppError(
      `Workout plan failed quality validation: ${failReasons.join('; ')}`,
      422,
      'WORKOUT_QUALITY_FAILED'
    );
  }

  // Deactivate old plans
  await planSaver.deactivateOldWorkoutPlans(traineeProfile.id);

  // Save the new plan
  const savedPlan = await planSaver.saveWorkoutPlan(plan, plan.analyzedProfile, traineeProfile.id, false);

  success(res, {
    workoutPlan: savedPlan,
    quality: {
      score: plan.simulation.score,
      passed: plan.simulation.passed,
      warnings: plan.simulation.warnings,
      suggestedImprovements: plan.simulation.suggestedImprovements
    },
    message: `Workout plan generated successfully. Quality score: ${plan.simulation.score}%`
  }, 'Workout plan generated successfully');
});

/**
 * POST /api/workouts/starter
 * Generate the first workout plan immediately after registration.
 */
const generateStarterWorkout = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  // Check if starter plan already exists
  const existing = await prisma.$queryRawUnsafe(`
    SELECT "id" FROM "WorkoutPlan" 
    WHERE "traineeId" = $1 AND "isStarter" = true AND "isActive" = true 
    LIMIT 1
  `, traineeProfile.id);

  if (existing && existing.length > 0) {
    const plan = await planSaver.getWorkoutPlanById(existing[0].id);
    return success(res, { workoutPlan: plan, message: 'Your first workout plan is already ready!' }, 'Starter plan already exists');
  }

  const savedPlan = await workoutEngine.generateStarterWorkout(traineeProfile, traineeProfile.id);

  success(res, {
    workoutPlan: savedPlan,
    message: 'Your first workout plan is ready.'
  }, 'Starter workout plan generated successfully');
});

/**
 * GET /api/workouts/current
 * Get the current active workout plan.
 */
const getCurrentWorkout = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  const plan = await planSaver.getLatestWorkoutPlan(traineeProfile.id);

  if (!plan) {
    return success(res, { workoutPlan: null, message: 'No active workout plan found. Generate one first.' }, 'No plan found');
  }

  success(res, { workoutPlan: plan }, 'Current workout plan retrieved');
});

/**
 * GET /api/workouts/history
 * Get workout plan generation history.
 */
const getWorkoutHistory = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  }

  const requestedLimit = Number(req.query.limit);
  const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 100) : 10;
  const history = await planSaver.getWorkoutPlanHistory(traineeProfile.id, limit);

  success(res, { history }, 'Workout plan history retrieved');
});

/**
 * GET /api/engine/templates
 */
const getTemplates = asyncHandler(async (req, res) => {
  const allTemplates = templateSelector.getAllTemplates();
  success(res, { templates: allTemplates }, 'Templates retrieved');
});

/**
 * GET /api/engine/movement-patterns
 */
const getMovementPatterns = asyncHandler(async (req, res) => {
  const patterns = movementPatternBuilder.getAllMovementPatterns();
  success(res, { patterns }, 'Movement patterns retrieved');
});

/**
 * GET /api/engine/audit
 */
const getAudit = asyncHandler(async (req, res) => {
  const { missingImage, missingVideo, missingThumbnail, missingDescription, missingEquipment, incomplete } = req.query;

  const where = {};
  if (missingImage === 'true') where.imageUrl = null;
  if (missingVideo === 'true') where.videoUrl = null;
  if (missingThumbnail === 'true') where.thumbnailUrl = null;
  if (missingDescription === 'true') where.instructions = null;
  if (missingEquipment === 'true') where.equipmentId = null;
  if (incomplete === 'true') where.mediaComplete = false;

  const exercises = await prisma.exercise.findMany({
    where: Object.keys(where).length > 0 ? where : undefined,
    select: {
      id: true, name: true, nameAr: true, difficulty: true,
      movementPattern: true, imageUrl: true, videoUrl: true,
      thumbnailUrl: true, instructions: true, equipmentId: true,
      primaryMuscleId: true, mediaComplete: true, isApproved: true
    },
    orderBy: { name: 'asc' }
  });

  const stats = {
    total: exercises.length,
    missingImage: exercises.filter(e => !e.imageUrl).length,
    missingVideo: exercises.filter(e => !e.videoUrl).length,
    missingThumbnail: exercises.filter(e => !e.thumbnailUrl).length,
    missingDescription: exercises.filter(e => !e.instructions).length,
    missingEquipment: exercises.filter(e => !e.equipmentId).length,
    missingMovementPattern: exercises.filter(e => !e.movementPattern).length,
    missingMuscleMapping: exercises.filter(e => !e.primaryMuscleId).length,
    incomplete: exercises.filter(e => !e.mediaComplete).length,
    unused: 0
  };

  success(res, { exercises, stats }, 'Exercise audit retrieved');
});

module.exports = {
  generateWorkout,
  generateStarterWorkout,
  getCurrentWorkout,
  getWorkoutHistory,
  getTemplates,
  getMovementPatterns,
  getAudit
};
