const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

// ================= STREAK LOGIC =================

async function calculateStreak(traineeId) {
  const logs = await prisma.workoutLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
    select: { loggedAt: true },
  });
  
  if (logs.length === 0) return { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };
  
  const dates = [...new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0]))];
  
  let currentStreak = 0;
  let longestStreak = 0;
  let tempStreak = 0;
  
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  
  // Check if worked out today or yesterday to count current streak
  const lastWorkout = dates[0];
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
  tempStreak = 1;
  longestStreak = 1;
  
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
    totalWorkouts: logs.length,
    lastWorkoutDate: dates[0],
  };
}

// ================= GET MY STREAK =================

const getMyStreak = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: req.user.id },
  });
  
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  }
  
  const streak = await calculateStreak(traineeProfile.id);
  
  // Get today's status
  const today = new Date().toISOString().split('T')[0];
  const todayLog = await prisma.workoutLog.findFirst({
    where: {
      traineeId: traineeProfile.id,
      loggedAt: { gte: new Date(today) },
    },
  });
  
  success(res, {
    ...streak,
    workedOutToday: !!todayLog,
  }, 'Streak loaded');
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
  
  const traineesWithStreaks = await Promise.all(
    relations.map(async (rel) => {
      const streak = await calculateStreak(rel.trainee.id);
      
      // Get progress summary
      const logs = await prisma.workoutLog.findMany({
        where: { traineeId: rel.trainee.id },
        orderBy: { loggedAt: 'desc' },
        take: 10,
        include: { exercise: true },
      });
      
      return {
        trainee: {
          id: rel.trainee.id,
          name: rel.trainee.user.name,
          email: rel.trainee.user.email,
        },
        ...streak,
        recentLogs: logs,
      };
    })
  );
  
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
  
  let bestTrainee = null;
  let bestScore = -1;
  
  for (const rel of relations) {
    const streak = await calculateStreak(rel.trainee.id);
    
    // Calculate total weight lifted
    const logs = await prisma.workoutLog.findMany({
      where: { traineeId: rel.trainee.id },
    });
    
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
  
  const startDate = new Date(`${year}-01-01`);
  const endDate = new Date(`${year}-12-31`);
  
  // Get all trainees with their yearly stats
  const trainees = await prisma.traineeProfile.findMany({
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  
  const leaderboard = await Promise.all(
    trainees.map(async (trainee) => {
      const logs = await prisma.workoutLog.findMany({
        where: {
          traineeId: trainee.id,
          loggedAt: { gte: startDate, lte: endDate },
        },
      });
      
      const totalWeight = logs.reduce((sum, log) => sum + (log.weightKg || 0) * (log.reps || 0), 0);
      const totalWorkouts = logs.length;
      
      // Get unique workout days
      const uniqueDays = new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0])).size;
      
      // Get streak data
      const streak = await calculateStreak(trainee.id);
      
      // Get coach info
      const coachRelation = await prisma.coachTrainee.findFirst({
        where: { traineeId: trainee.id, status: 'active' },
        include: {
          coach: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
      });
      
      return {
        trainee: {
          id: trainee.id,
          name: trainee.user.name,
          email: trainee.user.email,
        },
        coach: coachRelation?.coach?.user || null,
        stats: {
          totalWorkouts,
          uniqueDays,
          totalWeight: Math.round(totalWeight),
          longestStreak: streak.longestStreak,
          currentStreak: streak.currentStreak,
        },
        score: Math.round((streak.longestStreak * 15) + (totalWorkouts * 5) + (totalWeight / 50)),
      };
    })
  );
  
  // Sort by score
  leaderboard.sort((a, b) => b.score - a.score);
  
  // Add rank
  const ranked = leaderboard.map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
  
  success(res, {
    year: Number(year),
    totalTrainees: ranked.length,
    top10: ranked.slice(0, 10),
    fullList: ranked,
  }, 'Yearly leaderboard loaded');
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
  
  const traineesWithScores = await Promise.all(
    relations.map(async (rel) => {
      const logs = await prisma.workoutLog.findMany({
        where: {
          traineeId: rel.trainee.id,
          loggedAt: { gte: startDate, lte: endDate },
        },
      });
      
      const totalWeight = logs.reduce((sum, log) => sum + (log.weightKg || 0) * (log.reps || 0), 0);
      const totalWorkouts = logs.length;
      const uniqueDays = new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0])).size;
      
      const streak = await calculateStreak(rel.trainee.id);
      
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
    })
  );
  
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