/**
 * Overall Score Engine - calculates composite scores for trainees
 * Default weights: Workout 40%, Diet 30%, Progress 15%, Consistency 10%, Water 5%
 */
const prisma = require('../config/prisma');

const DEFAULT_WEIGHTS = {
  workout: 0.35,
  diet: 0.25,
  progress: 0.15,
  consistency: 0.10,
  water: 0.05,
  reminder: 0.10,
};

function redistributeWeights(weights, disabledKeys) {
  const active = {};
  let totalActive = 0;
  for (const [key, weight] of Object.entries(weights)) {
    if (!disabledKeys.includes(key)) {
      active[key] = weight;
      totalActive += weight;
    }
  }
  // Normalize to 1.0
  for (const key of Object.keys(active)) {
    active[key] = active[key] / totalActive;
  }
  return active;
}

async function calculateWorkoutScore(traineeId, weekStart, weekEnd) {
  const sessions = await prisma.workoutSession.findMany({
    where: {
      traineeId,
      startedAt: { gte: weekStart, lte: weekEnd },
      status: 'completed',
    },
  });

  const plannedDays = 6; // 6 workout days expected per week
  const daysWithWorkouts = new Set(
    sessions.map(s => new Date(s.startedAt).toISOString().slice(0, 10))
  ).size;

  const adherence = Math.min(1, daysWithWorkouts / plannedDays);
  
  // Additional score for volume
  const totalVolume = sessions.reduce((sum, s) => sum + (s.totalVolume || 0), 0);
  const volumeScore = Math.min(1, totalVolume / 50000); // 50k volume = full score

  return (adherence * 0.7) + (volumeScore * 0.3);
}

async function calculateDietScore(traineeId, weekStart, weekEnd) {
  const mealLogs = await prisma.dietMealLog.findMany({
    where: {
      traineeId,
      eatenAt: { gte: weekStart, lte: weekEnd },
    },
  });

  const skippedMeals = await prisma.dietMealSkip.findMany({
    where: {
      traineeId,
      skippedAt: { gte: weekStart, lte: weekEnd },
    },
  });

  const totalMeals = mealLogs.length + skippedMeals.length;
  if (totalMeals === 0) return 0;

  const completionRate = mealLogs.filter(m => m.isDone).length / totalMeals;
  return completionRate;
}

async function calculateProgressScore(traineeId, weekStart, weekEnd) {
  const logs = await prisma.workoutLog.findMany({
    where: {
      traineeId,
      loggedAt: { gte: weekStart, lte: weekEnd },
    },
    include: { session: true },
  });

  const progressiveOverload = await prisma.progressiveOverloadLog.count({
    where: {
      traineeId,
      createdAt: { gte: weekStart, lte: weekEnd },
      approved: true,
    },
  });

  const uniqueExercises = new Set(logs.map(l => l.exerciseId)).size;
  const overloadScore = Math.min(1, progressiveOverload / 5); // 5 overloads = full score
  const varietyScore = Math.min(1, uniqueExercises / 10); // 10 exercises = full score

  return (overloadScore * 0.6) + (varietyScore * 0.4);
}

async function calculateConsistencyScore(traineeId, weekStart, weekEnd) {
  const streak = await prisma.streak.findFirst({
    where: { traineeId },
  });

  if (!streak) return 0;
  
  const currentStreak = streak.currentStreak || 0;
  return Math.min(1, currentStreak / 30); // 30 day streak = full score
}

async function calculateWaterScore(traineeId, weekStart, weekEnd) {
  const settings = await prisma.traineeSettings.findUnique({
    where: { traineeId },
  });

  if (settings && !settings.waterTrackingEnabled) return null; // null = disabled

  const waterGoal = settings?.waterGoalL || 3.0;
  
  const waterLogs = await prisma.waterLog.findMany({
    where: {
      traineeId,
      loggedAt: { gte: weekStart, lte: weekEnd },
    },
  });

  const totalWater = waterLogs.reduce((sum, l) => sum + (l.amountLiters || 0), 0);
  const dailyWater = totalWater / 7;
  
  return Math.min(1, dailyWater / waterGoal);
}

async function calculateOverallScore(traineeId, weekStart, weekEnd) {
  const settings = await prisma.traineeSettings.findUnique({
    where: { traineeId },
  });

  const waterDisabled = settings && !settings.waterTrackingEnabled;
  const disabledKeys = waterDisabled ? ['water'] : [];
  const weights = redistributeWeights(DEFAULT_WEIGHTS, disabledKeys);

  const scores = {};
  scores.workout = await calculateWorkoutScore(traineeId, weekStart, weekEnd);
  scores.diet = await calculateDietScore(traineeId, weekStart, weekEnd) || 0;
  scores.progress = await calculateProgressScore(traineeId, weekStart, weekEnd) || 0;
  scores.consistency = await calculateConsistencyScore(traineeId, weekStart, weekEnd) || 0;
  scores.water = waterDisabled ? null : (await calculateWaterScore(traineeId, weekStart, weekEnd) || 0);

  let totalScore = 0;
  let activeWeight = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const value = scores[key];
    // Skip metrics that were not computed (e.g. `reminder` has no scorer) or
    // came back non-numeric — multiplying by undefined would poison the total
    // with NaN and make the whole endpoint 500.
    if (typeof value === 'number' && Number.isFinite(value)) {
      totalScore += value * weight;
      activeWeight += weight;
    }
  }
  // Re-normalize over the metrics that actually contributed so a missing
  // metric can never cap the maximum achievable score.
  if (activeWeight > 0 && Math.abs(activeWeight - 1) > 1e-9) {
    totalScore /= activeWeight;
  }

  const overallScore = Number.isFinite(totalScore) ? Math.round(totalScore * 100) : 0;

  // Save to database
  await prisma.overallScore.upsert({
    where: {
      id: (await prisma.overallScore.findFirst({
        where: { traineeId, weekStart, weekEnd },
        orderBy: { createdAt: 'desc' },
      }))?.id || 'none',
    },
    create: {
      traineeId,
      score: overallScore,
      workoutScore: Math.round((scores.workout || 0) * 100),
      dietScore: Math.round((scores.diet || 0) * 100),
      progressScore: Math.round((scores.progress || 0) * 100),
      consistencyScore: Math.round((scores.consistency || 0) * 100),
      waterScore: scores.water !== null ? Math.round((scores.water || 0) * 100) : -1,
      weekStart,
      weekEnd,
    },
    update: {
      score: overallScore,
      workoutScore: Math.round((scores.workout || 0) * 100),
      dietScore: Math.round((scores.diet || 0) * 100),
      progressScore: Math.round((scores.progress || 0) * 100),
      consistencyScore: Math.round((scores.consistency || 0) * 100),
      waterScore: scores.water !== null ? Math.round((scores.water || 0) * 100) : -1,
    },
  });

  return {
    overallScore,
    subScores: scores,
    weights,
  };
}

async function calculateAllTraineesScores(weekStart, weekEnd) {
  const trainees = await prisma.traineeProfile.findMany();
  const results = [];
  
  for (const trainee of trainees) {
    try {
      const result = await calculateOverallScore(trainee.id, weekStart, weekEnd);
      results.push({ traineeId: trainee.id, ...result });
    } catch (err) {
      console.error(`Score calculation failed for trainee ${trainee.id}:`, err.message);
    }
  }
  
  return results;
}

async function getLeaderboardScores(gymId, weekStart, weekEnd) {
  const gymTrainees = await prisma.gymTrainee.findMany({
    where: { gymId },
    include: {
      trainee: {
        include: {
          user: { select: { id: true, name: true, avatarUrl: true } },
          overallScores: {
            where: { weekStart, weekEnd },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      },
    },
  });

  return gymTrainees
    .filter(gt => gt.trainee.overallScores.length > 0)
    .map(gt => ({
      userId: gt.trainee.user.id,
      name: gt.trainee.user.name,
      avatarUrl: gt.trainee.user.avatarUrl,
      score: gt.trainee.overallScores[0].score,
      workoutScore: gt.trainee.overallScores[0].workoutScore,
      dietScore: gt.trainee.overallScores[0].dietScore,
      consistencyScore: gt.trainee.overallScores[0].consistencyScore,
    }))
    .sort((a, b) => b.score - a.score);
}

function getWeekRange(date = new Date()) {
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Monday start
  const monday = new Date(date);
  monday.setDate(diff);
  monday.setHours(0, 0, 0, 0);
  
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  
  return { weekStart: monday, weekEnd: sunday };
}

module.exports = {
  calculateOverallScore,
  calculateAllTraineesScores,
  getLeaderboardScores,
  getWeekRange,
  DEFAULT_WEIGHTS,
};