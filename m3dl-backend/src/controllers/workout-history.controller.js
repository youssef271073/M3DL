/**
 * Workout History Controller
 * Manages workout history: completed, skipped, cancelled, partial
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { getTraineeProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — a session skip/abandon/complete changes "today's workout" and the
 * trainee progress payload. Never throws; only called AFTER the DB commit.
 * Phase 4 — also invalidates the workout-stats/streak summary caches.
 */
async function invalidateTraineeWorkoutCaches(traineeProfile) {
  try {
    if (!traineeProfile || !traineeProfile.userId) return;
    await cacheService.invalidateTodaysWorkout(traineeProfile.userId);
    await cacheService.invalidateTraineeProgress(traineeProfile.userId);
    await cacheService.invalidateUserSummaryCaches(traineeProfile.userId);
  } catch (cacheErr) {
    console.error('[Phase 3] workout cache invalidation failed:', cacheErr.message);
  }
}

/**
 * GET /api/trainee/workout/history
 * Get workout history with search, filters, pagination
 */
const getWorkoutHistory = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { status, search, from, to } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  // Build WHERE clause - all filters applied at DATABASE level
  const where = { traineeId: traineeProfile.id };

  if (status) where.status = status;
  if (from || to) {
    where.startedAt = {};
    if (from) where.startedAt.gte = new Date(from);
    if (to) where.startedAt.lte = new Date(to);
  }

  // Search happens at DATABASE level before pagination
  if (search && search.trim()) {
    const term = search.trim();
    where.OR = [
      { skipReason: { contains: term, mode: 'insensitive' } },
      { notes: { contains: term, mode: 'insensitive' } },
      { plan: { title: { contains: term, mode: 'insensitive' } } },
    ];
  }

  // Count uses same WHERE (including search) so total is accurate
  const total = await prisma.workoutSession.count({ where });

  const sessions = total > 0 ? await prisma.workoutSession.findMany({
    where,
    skip,
    take,
    orderBy: { startedAt: 'desc' },
    include: {
      plan: { select: { id: true, title: true } },
      logs: {
        select: { id: true, exerciseId: true, isWarmup: true, weightKg: true, reps: true, setNumber: true, difficulty: true },
        orderBy: { setNumber: 'asc' },
      },
    },
  }) : [];

  const results = sessions.map(session => {
    const nonWarmupLogs = session.logs.filter(l => !l.isWarmup);
    const warmupLogs = session.logs.filter(l => l.isWarmup);
    const exercisesFinished = new Set(nonWarmupLogs.map(l => l.exerciseId)).size;
    const totalVolume = nonWarmupLogs.reduce((sum, l) => sum + ((l.weightKg || 0) * (l.reps || 0)), 0);
    const completionPct = session.exercisesCompleted > 0
      ? Math.round((exercisesFinished / session.exercisesCompleted) * 100)
      : 0;

    return {
      id: session.id,
      planName: session.plan?.title || 'Workout',
      dayNumber: session.dayNumber,
      status: session.status,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      totalTimeSeconds: session.totalTimeSeconds,
      totalVolume,
      exercisesCompleted: exercisesFinished,
      exercisesPlanned: session.exercisesCompleted,
      setsCompleted: nonWarmupLogs.length,
      warmupSets: warmupLogs.length,
      completionPct,
      skipReason: session.skipReason || null,
      notes: session.notes || null,
    };
  });

  success(res, results, 'Workout history loaded', 200, {
    page,
    limit,
    total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

/**
 * POST /api/trainee/workout/skip
 * Mark a workout session as skipped
 */
const skipWorkout = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { sessionId, reason } = req.body;

  const session = await prisma.workoutSession.findFirst({
    where: { id: sessionId, traineeId: traineeProfile.id },
  });

  if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
  if (session.status === 'completed') throw new AppError('Session already completed', 400, 'ALREADY_COMPLETED');
  if (session.status === 'skipped') throw new AppError('Session already skipped', 400, 'ALREADY_SKIPPED');

  const updated = await prisma.workoutSession.update({
    where: { id: sessionId },
    data: {
      status: 'skipped',
      completedAt: new Date(),
      skipReason: reason || 'Abandoned after 6 hours',
    },
  });

  // Create a history entry via system chat (Sprint 17.11: fixed broken sendSystemMessage() call)
  try {
    const systemChatService = require('../services/system-chat.service');
    await systemChatService.sendToUser(
      req.user.id,
      `Workout "${session.planId ? 'planned' : 'session'}" was marked as skipped. Reason: ${reason || 'Abandoned after 6 hours'}`,
      'workout_skipped',
      '⏭️'
    );
  } catch (err) {
    console.error('Skip workout system chat error:', err.message);
  }

  // Phase 3 — a skipped session changes today's workout + progress payloads.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  success(res, { session: updated }, 'Workout skipped');
});

/**
 * POST /api/trainee/workout/abandon-check
 * Check for abandoned sessions (6+ hours) and auto-skip them
 */
const checkAbandonedSessions = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);

  const abandonedSessions = await prisma.workoutSession.findMany({
    where: {
      traineeId: traineeProfile.id,
      status: 'in_progress',
      startedAt: { lte: sixHoursAgo },
    },
  });

  const skipped = [];
  for (const session of abandonedSessions) {
    const updated = await prisma.workoutSession.update({
      where: { id: session.id },
      data: {
        status: 'skipped',
        completedAt: new Date(),
        skipReason: 'Abandoned after 6 hours',
      },
    });
    skipped.push(updated);
  }

  // Phase 3 — abandoned sessions now count as skipped in progress/history.
  if (skipped.length > 0) await invalidateTraineeWorkoutCaches(traineeProfile);

  success(res, { skipped, count: skipped.length }, 'Abandoned sessions checked');
});

/**
 * POST /api/trainee/workout/complete-with-reminder
 * Complete workout and set next workout reminder
 */
const completeWorkoutWithReminder = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { sessionId, nextWorkoutDate, nextWorkoutTime } = req.body;
  if (!sessionId) throw new AppError('Session ID required', 400, 'MISSING_SESSION_ID');

  // Complete the session
  const workoutService = require('../services/workout.service');
  const completedSession = await workoutService.completeWorkoutSession(sessionId);

  // Save reminder for next workout
  if (nextWorkoutDate && nextWorkoutTime) {
    const reminderService = require('../services/reminder.service');
    const reminderDateTime = new Date(`${nextWorkoutDate}T${nextWorkoutTime}`);
    
    await reminderService.saveReminder(traineeProfile.id, {
      preferredTime: nextWorkoutTime,
      nextReminder: reminderDateTime,
      reminderEnabled: true,
    });

    // Create a NotificationSchedule entry for the scheduler to pick up
    try {
      await prisma.notificationSchedule.upsert({
        where: { id: `next_workout_${req.user.id}` },
        update: {
          type: 'workout_reminder',
          enabled: true,
          scheduledTime: nextWorkoutTime,
        },
        create: {
          id: `next_workout_${req.user.id}`,
          userId: req.user.id,
          type: 'workout_reminder',
          enabled: true,
          scheduledTime: nextWorkoutTime,
        },
      });
    } catch (err) {
      console.error('Notification schedule error:', err.message);
    }

    // Create system message about next workout (Sprint 17.11: fixed broken sendSystemMessage() call)
    try {
      const systemChatService = require('../services/system-chat.service');
      await systemChatService.sendToUser(
        req.user.id,
        `🎉 Workout completed! Next workout scheduled for ${nextWorkoutDate} at ${nextWorkoutTime}`,
        'workout_completed',
        '🎉'
      );
    } catch (err) {
      console.error('Complete workout system chat error:', err.message);
    }
  }

  // Fire achievement hooks
  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onWorkoutCompleted(req.user.id, traineeProfile.id);
  } catch (err) {
    console.error('Workout achievement hook error:', err.message);
  }

  // Phase 2 — workout completed -> coach dashboard counts changed
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — a completed session changes today's workout + progress payloads.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  success(res, {
    session: completedSession,
    nextWorkout: nextWorkoutDate && nextWorkoutTime ? { date: nextWorkoutDate, time: nextWorkoutTime } : null,
  }, 'Workout completed with reminder');
});

/**
 * GET /api/trainee/workout/stats
 * Get workout statistics summary
 */
const getWorkoutStats = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  // Phase 4 — deterministic per-user aggregate (no raw rows). Invalidation runs
  // AFTER every workout write via invalidateUserSummaryCaches.
  const payload = await cacheService.getOrSet(
    cacheService.keys.traineeWorkoutStats(req.user.id),
    async () => {
      const [totalSessions, completedSessions, skippedSessions, totalVolume, totalTime] = await Promise.all([
        prisma.workoutSession.count({ where: { traineeId: traineeProfile.id } }),
        prisma.workoutSession.count({ where: { traineeId: traineeProfile.id, status: 'completed' } }),
        prisma.workoutSession.count({ where: { traineeId: traineeProfile.id, status: 'skipped' } }),
        prisma.workoutLog.aggregate({
          where: { traineeId: traineeProfile.id, isWarmup: false },
          _sum: { weightKg: true },
        }),
        prisma.workoutSession.aggregate({
          where: { traineeId: traineeProfile.id, status: 'completed' },
          _sum: { totalTimeSeconds: true },
        }),
      ]);

      return {
        totalSessions,
        completedSessions,
        skippedSessions,
        completionRate: totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0,
        totalVolume: totalVolume._sum.weightKg || 0,
        totalTimeMinutes: totalTime._sum.totalTimeSeconds ? Math.round(totalTime._sum.totalTimeSeconds / 60) : 0,
      };
    },
    cacheService.WORKOUT_STATS_TTL
  );

  success(res, payload, 'Workout stats loaded');
});

module.exports = {
  getWorkoutHistory,
  skipWorkout,
  checkAbandonedSessions,
  completeWorkoutWithReminder,
  getWorkoutStats,
};