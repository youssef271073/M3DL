const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cacheService = require('../services/cache.service');

// ================= STREAK LOGIC =================

/**
 * Pure streak math from a list of unique workout date strings (desc order).
 * Shared by single-trainee and batched (N+1-safe) streak calculations.
 */
function computeStreakFromDates(dates) {
  if (!dates || dates.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalWorkouts: 0, lastWorkoutDate: null };
  }

  let currentStreak = 0;
  let longestStreak = 1;
  let tempStreak = 1;

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const lastWorkout = dates[0];

  // Check if worked out today or yesterday to count current streak
  if (lastWorkout === today || lastWorkout === yesterday) {
    currentStreak = 1;

    for (let i = 1; i < dates.length; i++) {
      const prev = new Date(dates[i - 1]);
      const curr = new Date(dates[i]);
      const diff = (prev - curr) / (1000 * 60 * 60 * 24);

      if (diff === 1) {
        currentStreak++;
      } else {
        break;
      }
    }
  }

  // Calculate longest streak ever
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1]);
    const curr = new Date(dates[i]);
    const diff = (prev - curr) / (1000 * 60 * 60 * 24);

    if (diff === 1) {
      tempStreak++;
      longestStreak = Math.max(longestStreak, tempStreak);
    } else {
      tempStreak = 1;
    }
  }

  return {
    currentStreak,
    longestStreak,
    totalWorkouts: dates.length,
    lastWorkoutDate: dates[0],
  };
}

async function calculateStreak(traineeId) {
  const logs = await prisma.workoutLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
    select: { loggedAt: true },
  });

  const dates = [...new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0]))];

  return computeStreakFromDates(dates);
}

/**
 * N+1-safe batched streak calculation.
 * Runs a SINGLE query for ALL trainees instead of one findMany per trainee.
 * @param {string[]} traineeIds
 * @returns {Promise<Object<string, {currentStreak:number, longestStreak:number, totalWorkouts:number, lastWorkoutDate:string|null}>>}
 */
async function calculateStreaksForTrainees(traineeIds) {
  const streakMap = {};
  if (!traineeIds || traineeIds.length === 0) return streakMap;

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId: { in: traineeIds } },
    orderBy: { loggedAt: 'desc' },
    select: { traineeId: true, loggedAt: true },
  });

  const datesByTrainee = {};
  for (const log of logs) {
    const dayKey = log.loggedAt.toISOString().split('T')[0];
    if (!datesByTrainee[log.traineeId]) datesByTrainee[log.traineeId] = new Set();
    datesByTrainee[log.traineeId].add(dayKey);
  }

  for (const [traineeId, dateSet] of Object.entries(datesByTrainee)) {
    streakMap[traineeId] = computeStreakFromDates([...dateSet]);
  }

  return streakMap;
}

// ================= GET MY STREAK =================

const getMyStreak = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: req.user.id },
  });
  
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  }

  // Phase 4 — deterministic per-user streak summary (auth user id scope).
  // Workout writes invalidate the key AFTER commit, so a cache hit is always
  // as fresh as the last workout write (streaks only change on workouts).
  const payload = await cacheService.getOrSet(
    cacheService.keys.myStreak(req.user.id),
    async () => {
      const streak = await calculateStreak(traineeProfile.id);

      // Get today's status
      const today = new Date().toISOString().split('T')[0];
      const todayLog = await prisma.workoutLog.findFirst({
        where: {
          traineeId: traineeProfile.id,
          loggedAt: { gte: new Date(today) },
        },
      });

      return {
        ...streak,
        workedOutToday: !!todayLog,
      };
    },
    cacheService.STREAK_TTL
  );

  // Fire achievement hook for streak updates — a READ side effect that fires on
  // EVERY request (cached or not). `payload.currentStreak` is always the latest
  // workout-computed value: misses compute it, hits are invalidated by writes.
  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onStreakUpdated(req.user.id, traineeProfile.id, payload.currentStreak || 0);
  } catch (err) {
    console.error('Streak achievement hook error:', err.message);
  }

  success(res, payload, 'Streak loaded');
});

// ================= COACH: GET TRAINEES STREAKS =================

const getTraineesStreaks = asyncHandler(async (req, res) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }
  
  const relations = await prisma.coachTrainee.findMany({
    where: {
      coachId: coachProfile.id,
      status: 'active',
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  
  const traineeIds = relations.map(r => r.trainee.id);
  
  // Batch fetch all streaks for all trainees in ONE query (N+1-safe)
  const streakMap = await calculateStreaksForTrainees(traineeIds);
  
  // Batch fetch recent logs for all trainees
  const recentLogsMap = {};
  if (traineeIds.length > 0) {
    const allLogs = await prisma.workoutLog.findMany({
      where: { traineeId: { in: traineeIds } },
      orderBy: { loggedAt: 'desc' },
      take: traineeIds.length * 10,
      include: { exercise: true },
    });
    // Group logs by traineeId
    allLogs.forEach(log => {
      if (!recentLogsMap[log.traineeId]) recentLogsMap[log.traineeId] = [];
      if (recentLogsMap[log.traineeId].length < 10) {
        recentLogsMap[log.traineeId].push(log);
      }
    });
  }
  
  const traineesWithStreaks = relations.map((rel) => {
    const streak = streakMap[rel.trainee.id] || { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };
    const logs = recentLogsMap[rel.trainee.id] || [];
    
    return {
      trainee: {
        id: rel.trainee.id,
        name: rel.trainee.user.name,
        email: rel.trainee.user.email,
      },
      ...streak,
      recentLogs: logs,
    };
  });
  
  // Sort by current streak (desc)
  traineesWithStreaks.sort((a, b) => b.currentStreak - a.currentStreak);
  
  success(res, traineesWithStreaks, 'Trainees streaks loaded');
});

// ================= COACH: BEST TRAINEE =================

const getBestTrainee = asyncHandler(async (req, res) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }
  
  const relations = await prisma.coachTrainee.findMany({
    where: {
      coachId: coachProfile.id,
      status: 'active',
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  
  const traineeIds = relations.map(r => r.trainee.id);
  
  // Batch fetch all logs for all trainees in one query
  const allLogsData = traineeIds.length > 0
    ? await prisma.workoutLog.findMany({
        where: { traineeId: { in: traineeIds } },
        orderBy: { loggedAt: 'desc' },
      })
    : [];
  
  // Group logs by traineeId
  const logsByTrainee = {};
  allLogsData.forEach(log => {
    if (!logsByTrainee[log.traineeId]) logsByTrainee[log.traineeId] = [];
    logsByTrainee[log.traineeId].push(log);
  });

  // Batch calculate streaks for all trainees in ONE query (N+1-safe)
  const streakMap = await calculateStreaksForTrainees(traineeIds);
  
  let bestTrainee = null;
  let bestScore = -1;
  
  for (const rel of relations) {
    const streak = streakMap[rel.trainee.id] || { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };
    const logs = logsByTrainee[rel.trainee.id] || [];
    
    const totalWeight = logs.reduce((sum, log) => sum + (log.weightKg || 0) * (log.reps || 0), 0);
    const totalWorkouts = logs.length;
    
    // Score formula: streak * 10 + totalWorkouts * 5 + totalWeight / 100
    const score = (streak.currentStreak * 10) + (totalWorkouts * 5) + (totalWeight / 100);
    
    if (score > bestScore) {
      bestScore = score;
      bestTrainee = {
        trainee: {
          id: rel.trainee.id,
          name: rel.trainee.user.name,
          email: rel.trainee.user.email,
        },
        streak,
        totalWeight: Math.round(totalWeight),
        totalWorkouts,
        score: Math.round(score),
      };
    }
  }
  
  success(res, bestTrainee, 'Best trainee loaded');
});

// ================= GOLDEN RULE: YEARLY LEADERBOARD =================

const getYearlyLeaderboard = asyncHandler(async (req, res) => {
  const { year = new Date().getFullYear() } = req.query;

  // Tenant-scoped: only show trainees within the caller's scope.
  // The scope resolution below stays DB-backed on every request — authorization
  // is NEVER cached. Only the heavy aggregation is cached, per user + year.
  let traineeIds = [];
  if (req.user.role === 'super_owner') {
    // super_owner sees all
  } else if (req.user.role === 'owner') {
    // owner sees only trainees from their gyms
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    const gymTrainees = await prisma.gymTrainee.findMany({
      where: { gymId: { in: gymIds } },
      select: { traineeId: true }
    });
    traineeIds = gymTrainees.map(t => t.traineeId);
  } else if (req.user.role === 'coach') {
    // coach sees only assigned trainees
    const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: req.user.id } });
    if (coachProfile) {
      const relations = await prisma.coachTrainee.findMany({
        where: { coachId: coachProfile.id, status: 'active' },
        select: { traineeId: true }
      });
      traineeIds = relations.map(r => r.traineeId);
    }
  } else if (req.user.role === 'trainee') {
    // trainee sees only themselves
    const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
    if (traineeProfile) {
      traineeIds = [traineeProfile.id];
    }
  }

  // SECURITY: if not super_owner and no trainees in scope, return empty — never leak cross-tenant data
  if (req.user.role !== 'super_owner' && traineeIds.length === 0) {
    return success(res, [], 'No trainees in scope');
  }

  // Phase 4 — per-user (scope-safe) cache of the yearly aggregation. The key is
  // the AUTH user id + the requested year, so no cross-tenant data can ever be
  // served. Global reads are left to TTL expiry (same policy as the Phase 2
  // global leaderboard): a per-user write never invalidates other users' caches.
  const payload = await cacheService.getOrSet(
    cacheService.keys.yearlyStreak(req.user.id, Number(year)),
    async () => {
      const startDate = new Date(`${year}-01-01`);
      const endDate = new Date(`${year}-12-31`);

      const traineesWhere = req.user.role === 'super_owner' ? {} : { id: { in: traineeIds } };

      const trainees = await prisma.traineeProfile.findMany({
        where: traineesWhere,
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      const allTraineeIds = trainees.map(t => t.id);

      // Batch fetch all workout logs for the year for all trainees in one query
      const allLogsInYear = allTraineeIds.length > 0
        ? await prisma.workoutLog.findMany({
            where: {
              traineeId: { in: allTraineeIds },
              loggedAt: { gte: startDate, lte: endDate },
            },
            orderBy: { loggedAt: 'asc' },
          })
        : [];

      // Group logs by traineeId
      const logsByTrainee = {};
      allLogsInYear.forEach(log => {
        if (!logsByTrainee[log.traineeId]) logsByTrainee[log.traineeId] = [];
        logsByTrainee[log.traineeId].push(log);
      });

      // Batch fetch streaks for all trainees in ONE query (N+1-safe)
      const streakMap = await calculateStreaksForTrainees(allTraineeIds);

      // Batch fetch coach info for all trainees
      const coachRelations = allTraineeIds.length > 0
        ? await prisma.coachTrainee.findMany({
            where: { traineeId: { in: allTraineeIds }, status: 'active' },
            include: {
              coach: {
                include: { user: { select: { id: true, name: true } } },
              },
            },
          })
        : [];
      const coachMap = {};
      coachRelations.forEach(rel => {
        coachMap[rel.traineeId] = rel.coach?.user || null;
      });

      const leaderboard = trainees.map((trainee) => {
        const logs = logsByTrainee[trainee.id] || [];

        const totalWeight = logs.reduce((sum, log) => sum + (log.weightKg || 0) * (log.reps || 0), 0);
        const totalWorkouts = logs.length;

        // Get unique workout days
        const uniqueDays = new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0])).size;

        // Get streak data
        const streak = streakMap[trainee.id] || { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };

        return {
          trainee: {
            id: trainee.id,
            name: trainee.user.name,
            email: trainee.user.email,
          },
          coach: coachMap[trainee.id] || null,
          stats: {
            totalWorkouts,
            uniqueDays,
            totalWeight: Math.round(totalWeight),
            longestStreak: streak.longestStreak,
            currentStreak: streak.currentStreak,
          },
          score: Math.round((streak.longestStreak * 15) + (totalWorkouts * 5) + (totalWeight / 50)),
        };
      });

      // Sort by score
      leaderboard.sort((a, b) => b.score - a.score);

      // Add rank
      const ranked = leaderboard.map((item, index) => ({
        ...item,
        rank: index + 1,
      }));

      return {
        year: Number(year),
        totalTrainees: ranked.length,
        top10: ranked.slice(0, 10),
        fullList: ranked,
      };
    },
    cacheService.YEARLY_STREAK_TTL
  );

  success(res, payload, 'Yearly leaderboard loaded');
});

// ================= COACH: YEARLY BEST PER COACH =================

const getCoachYearlyBest = asyncHandler(async (req, res) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }
  
  const { year = new Date().getFullYear() } = req.query;
  const startDate = new Date(`${year}-01-01`);
  const endDate = new Date(`${year}-12-31`);
  
  const relations = await prisma.coachTrainee.findMany({
    where: {
      coachId: coachProfile.id,
      status: 'active',
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  
  const allTraineeIds = relations.map(r => r.trainee.id);
  
  // Batch fetch all logs for the year for all trainees in one query
  const allLogsInYear = allTraineeIds.length > 0
    ? await prisma.workoutLog.findMany({
        where: {
          traineeId: { in: allTraineeIds },
          loggedAt: { gte: startDate, lte: endDate },
        },
        orderBy: { loggedAt: 'asc' },
      })
    : [];
  
  // Group logs by traineeId
  const logsByTrainee = {};
  allLogsInYear.forEach(log => {
    if (!logsByTrainee[log.traineeId]) logsByTrainee[log.traineeId] = [];
    logsByTrainee[log.traineeId].push(log);
  });
  
  // Batch fetch streaks for all trainees in ONE query (N+1-safe)
  const streakMap = await calculateStreaksForTrainees(allTraineeIds);
  
  const traineesWithScores = relations.map((rel) => {
    const logs = logsByTrainee[rel.trainee.id] || [];
    
    const totalWeight = logs.reduce((sum, log) => sum + (log.weightKg || 0) * (log.reps || 0), 0);
    const totalWorkouts = logs.length;
    const uniqueDays = new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0])).size;
    
    const streak = streakMap[rel.trainee.id] || { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };
    
    return {
      trainee: {
        id: rel.trainee.id,
        name: rel.trainee.user.name,
        email: rel.trainee.user.email,
      },
      stats: {
        totalWorkouts,
        uniqueDays,
        totalWeight: Math.round(totalWeight),
        longestStreak: streak.longestStreak,
      },
      score: Math.round((streak.longestStreak * 15) + (totalWorkouts * 5) + (totalWeight / 50)),
    };
  });
  
  traineesWithScores.sort((a, b) => b.score - a.score);
  
  success(res, {
    year: Number(year),
    coach: {
      id: coachProfile.id,
      name: req.user.name,
    },
    bestTrainee: traineesWithScores[0] || null,
    allTrainees: traineesWithScores,
  }, 'Coach yearly best loaded');
});

module.exports = {
  getMyStreak,
  getTraineesStreaks,
  getBestTrainee,
  getYearlyLeaderboard,
  getCoachYearlyBest,
};
