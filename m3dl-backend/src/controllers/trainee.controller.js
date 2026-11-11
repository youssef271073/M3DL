const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { serializePlan } = require('../utils/serializers');
const { getTraineeProfileForUser } = require('../utils/access');
const { normalizeString, normalizeNumber } = require('../utils/helpers');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — normalized cache variant for the date range. `from`/`to` affect the
 * output materially, so they MUST participate in the key: a wide/unbounded
 * request can never reuse a narrower cached payload (and vice versa). Absent
 * params normalize to 'default' so plain "last 90 days" requests share a key.
 */
function progressRangeHash(from, to) {
  const payload = JSON.stringify({ from: from || 'default', to: to || 'default' });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 8);
}

/**
 * Phase 3 — DB factory for the trainee progress payload. Runs ONLY on a cache
 * miss. The cache key is derived exclusively from the AUTHENTICATED context
 * (req.user.id) + the normalized date range — never from a client-supplied id.
 * The returned object is a sanitized, JSON-safe aggregate (no raw Prisma rows).
 */
async function buildProgressPayload(traineeProfile, query) {
  const scoreService = require('../services/overall-score.service');
  const { weekStart, weekEnd } = scoreService.getWeekRange();

  // Phase 2 — date-scope the heavy lifetime scans.
  // Default: last 90 days. Optional: ?from=YYYY-MM-DD&to=YYYY-MM-DD.
  const DEFAULT_RANGE_DAYS = 90;
  let from = query.from ? new Date(query.from) : new Date(Date.now() - DEFAULT_RANGE_DAYS * 86400000);
  let to = query.to ? new Date(query.to) : new Date();
  if (Number.isNaN(from.getTime())) from = new Date(Date.now() - DEFAULT_RANGE_DAYS * 86400000);
  if (Number.isNaN(to.getTime())) to = new Date();
  // When a date-only `to` is supplied, include the whole day
  if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) {
    to.setHours(23, 59, 59, 999);
  }

  // Overall Score
  const overallScore = await prisma.overallScore.findFirst({
    where: { traineeId: traineeProfile.id, weekStart, weekEnd },
    orderBy: { createdAt: 'desc' },
  });

  // Workout stats
  const workoutSessions = await prisma.workoutSession.findMany({
    where: { traineeId: traineeProfile.id, startedAt: { gte: from, lte: to } },
    orderBy: { startedAt: 'desc' },
  });

  const completedSessions = workoutSessions.filter(s => s.status === 'completed');
  const totalSessions = workoutSessions.length;
  const weeklySessions = workoutSessions.filter(s => s.startedAt >= weekStart && s.startedAt <= weekEnd);
  const weeklyCompleted = weeklySessions.filter(s => s.status === 'completed').length;
  const workoutAdherence = weeklySessions.length > 0 ? Math.round((weeklyCompleted / Math.max(6, weeklySessions.length)) * 100) : 0;
  const rangeDuration = Math.max(1, to.getTime() - from.getTime());
  const previousRangeEnd = new Date(from.getTime() - 1);
  const previousRangeStart = new Date(from.getTime() - rangeDuration);
  const previousCompletedSessions = await prisma.workoutSession.count({
    where: {
      traineeId: traineeProfile.id,
      status: 'completed',
      startedAt: { gte: previousRangeStart, lte: previousRangeEnd },
    },
  });
  const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
    const dayStart = new Date(weekStart);
    dayStart.setDate(dayStart.getDate() + index);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    return {
      date: dayStart.toISOString().slice(0, 10),
      completed: weeklySessions.filter(session => session.status === 'completed' && session.startedAt >= dayStart && session.startedAt < dayEnd).length,
    };
  });

  // Diet stats
  const mealLogs = await prisma.dietMealLog.findMany({
    where: { traineeId: traineeProfile.id, eatenAt: { gte: from, lte: to } },
    include: { meal: true },
    orderBy: { eatenAt: 'desc' },
  });

  const weeklyMealLogs = mealLogs.filter(m => m.eatenAt && m.eatenAt >= weekStart && m.eatenAt <= weekEnd);
  const mealsCompleted = weeklyMealLogs.filter(m => m.isDone).length;
  const skippedMeals = await prisma.dietMealSkip.count({
    where: { traineeId: traineeProfile.id, skippedAt: { gte: weekStart, lte: weekEnd } },
  });
  const totalMeals = mealsCompleted + skippedMeals;
  const dietAdherence = totalMeals > 0 ? Math.round((mealsCompleted / totalMeals) * 100) : 0;

  // Macros
  let totalProtein = 0, totalCarbs = 0, totalFats = 0, totalCalories = 0;
  weeklyMealLogs.filter(m => m.isDone).forEach(l => {
    totalProtein += l.meal.protein || 0;
    totalCarbs += l.meal.carbs || 0;
    totalFats += l.meal.fats || 0;
    totalCalories += ((l.meal.protein || 0) * 4) + ((l.meal.carbs || 0) * 4) + ((l.meal.fats || 0) * 9);
  });

  // Water
  const waterLogs = await prisma.waterLog.findMany({
    where: { traineeId: traineeProfile.id, loggedAt: { gte: weekStart, lte: weekEnd } },
  });
  const totalWater = waterLogs.reduce((s, w) => s + (w.amountLiters || 0), 0);

  // Strength progress
  const progressiveOverloadCount = await prisma.progressiveOverloadLog.count({
    where: { traineeId: traineeProfile.id, approved: true },
  });

  // Streak
  const streak = await prisma.streak.findFirst({ where: { traineeId: traineeProfile.id } });

  // Weight change
  const lastLog = await prisma.workoutLog.findFirst({
    where: { traineeId: traineeProfile.id, isWarmup: false },
    orderBy: { loggedAt: 'desc' },
    select: { exerciseId: true, weightKg: true },
  });
  // Compare the same exercise over time. Comparing the user's first and last
  // log globally can otherwise report a meaningless change between two lifts.
  const firstLog = lastLog?.exerciseId ? await prisma.workoutLog.findFirst({
    where: { traineeId: traineeProfile.id, exerciseId: lastLog.exerciseId, isWarmup: false },
    orderBy: { loggedAt: 'asc' },
    select: { weightKg: true },
  }) : null;

  let strengthIncrease = '—';
  if (firstLog && lastLog && firstLog.weightKg && lastLog.weightKg) {
    const diff = lastLog.weightKg - firstLog.weightKg;
    strengthIncrease = diff > 0 ? `+${diff.toFixed(1)}kg` : diff < 0 ? `${diff.toFixed(1)}kg` : '0';
  }

  // Body measurements
  const settings = await prisma.traineeSettings.findUnique({ where: { traineeId: traineeProfile.id } });
  const waterEnabled = settings ? settings.waterTrackingEnabled : true;

  return {
    overallScore: overallScore ? {
      score: overallScore.score,
      workoutScore: overallScore.workoutScore,
      dietScore: overallScore.dietScore,
      progressScore: overallScore.progressScore,
      consistencyScore: overallScore.consistencyScore,
      waterScore: overallScore.waterScore,
    } : null,
    workout: {
      totalSessions,
      completedSessions: completedSessions.length,
      weeklyCompleted,
      previousCompletedSessions,
      weeklyTrend,
      workoutAdherence: `${workoutAdherence}%`,
      progressiveOverloadCount,
      averageDuration: completedSessions.length
        ? Math.round(completedSessions.reduce((s, session) => s + (session.totalTimeSeconds || 0), 0) / completedSessions.length / 60)
        : 0,
    },
    diet: {
      mealsCompleted,
      mealsSkipped: skippedMeals,
      totalMeals,
      dietAdherence: `${dietAdherence}%`,
      averageCalories: Math.round(totalCalories / 7),
      averageProtein: Math.round(totalProtein / 7),
      averageCarbs: Math.round(totalCarbs / 7),
      averageFats: Math.round(totalFats / 7),
    },
    water: waterEnabled ? {
      totalLiters: Math.round(totalWater * 100) / 100,
      goalLiters: settings?.waterGoalL || 3.0,
    } : null,
    progress: {
      weight: traineeProfile.weightKg ? `${traineeProfile.weightKg}kg` : '—',
      strengthIncrease,
      consistency: streak?.currentStreak || 0,
    },
    bodyMeasurements: {
      weightKg: traineeProfile.weightKg,
      heightCm: traineeProfile.heightCm,
      age: traineeProfile.age,
    },
  };
}

const getProgress = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  // userId MUST come from the authenticated context — never from the client.
  const payload = await cacheService.getOrSet(
    cacheService.keys.traineeProgress(req.user.id, progressRangeHash(req.query.from, req.query.to)),
    () => buildProgressPayload(traineeProfile, req.query),
    cacheService.PROGRESS_TTL
  );

  success(res, payload, 'Progress loaded');
});

const updateProfile = asyncHandler(async (req, res) => {
  const body = req.body;
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const updated = await prisma.traineeProfile.update({
    where: { id: traineeProfile.id },
    data: {
      age: body.age !== undefined ? normalizeNumber(body.age) : traineeProfile.age,
      heightCm: body.heightCm !== undefined ? normalizeNumber(body.heightCm) : traineeProfile.heightCm,
      weightKg: body.weightKg !== undefined ? normalizeNumber(body.weightKg) : traineeProfile.weightKg,
      goal: body.goal !== undefined ? normalizeString(body.goal) : traineeProfile.goal,
      experience: body.experience !== undefined ? normalizeString(body.experience) : traineeProfile.experience,
    },
  });

  // Phase 3 — weight/height/age are part of the progress payload; invalidate
  // AFTER the successful DB commit. Cache failures never break the request.
  try {
    await cacheService.invalidateTraineeProgress(req.user.id);
  } catch (cacheErr) {
    console.error('[Phase 3] progress invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Profile updated');
});

/**
 * Phase 3 — DB factory for the current plan snapshot. Never caches the "no
 * active plan" 404 (the factory throws and the error propagates unchanged).
 */
async function buildCurrentPlanPayload(traineeProfile) {
  const assignedPlan = await prisma.assignedPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: {
      plan: {
        include: {
          exercises: { include: { exercise: true } },
          createdBy: { select: { name: true, role: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!assignedPlan) throw new AppError('No active plan assigned', 404, 'NOT_FOUND');

  // "خطتك" — a self-built plan is the trainee's own; otherwise it came from
  // their coach (createdBy is the coach user).
  const isSelfBuilt = assignedPlan.plan.source === 'self';

  return {
    assignedPlanId: assignedPlan.id,
    plan: serializePlan(assignedPlan.plan),
    source: isSelfBuilt ? 'self' : 'coach',
    coachName: isSelfBuilt ? null : (assignedPlan.plan.createdBy?.name || null),
  };
}

const getCurrentPlan = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);

  const payload = await cacheService.getOrSet(
    cacheService.keys.currentPlan(req.user.id),
    () => buildCurrentPlanPayload(traineeProfile),
    cacheService.CURRENT_PLAN_TTL
  );

  success(res, payload, 'Current plan loaded');
});

module.exports = { getProgress, updateProfile, getCurrentPlan };
