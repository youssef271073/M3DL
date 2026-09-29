/**
 * Workout Controller
 * All workout endpoints consolidated into a single controller.
 * Delegates calculations to workout.service.js.
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser, getCoachProfileForUser } = require('../utils/access');
const workoutService = require('../services/workout.service');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — leaderboard invalidation after a score-affecting write.
 * cacheService.invalidateLeaderboardForTrainee never throws (internal
 * try/catch), but we keep a local guard so a future cache failure can never
 * break a DB-backed response. Only called AFTER a successful DB commit.
 */
async function invalidateLeaderboardsFor(traineeId) {
  try {
    await cacheService.invalidateLeaderboardForTrainee(traineeId);
  } catch (err) {
    console.error('[Phase 2] leaderboard invalidation failed:', err.message);
  }
}

/**
 * Phase 3 — after a workout write: invalidate "today's workout" + trainee
 * progress payloads for the AUTH user id. Only ever called AFTER the DB commit;
 * cache failures must never break the response.
 * Phase 4 — also invalidates the short-lived workout-stats/streak summary
 * caches for the same user.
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

// ===================== NORMALIZERS =====================
const normalizeId = (v) => (v === undefined || v === null ? null : String(v));
const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};
const normalizeString = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s || null;
};

// ===================== LEGACY ENDPOINTS =====================

const createWorkoutLog = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  const body = req.body;

  const log = await prisma.workoutLog.create({
    data: {
      traineeId: traineeProfile.id,
      exerciseId: normalizeString(body.exerciseId),
      planId: normalizeString(body.planId) || null,
      dayNumber: normalizeNumber(body.dayNumber),
      setNumber: normalizeNumber(body.setNumber) || 1,
      weightKg: normalizeNumber(body.weightKg),
      reps: normalizeNumber(body.reps),
      note: normalizeString(body.note),
    },
    include: { exercise: true },
  });

  // Phase 2 — workout log affects the trainee's leaderboard scores (overall,
  // strongest, most_improved, streaks). Invalidate AFTER the DB commit.
  await invalidateLeaderboardsFor(traineeProfile.id);

  // Phase 3 — a logged workout changes today's workout + progress payloads.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  // Phase 5 — a logged workout changes the coach dashboard counters
  // (todayWorkouts / logsCount) for every active coach of this trainee.
  // Called AFTER the DB commit only; never throws.
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, {
    id: log.id,
    exerciseId: log.exerciseId,
    exerciseName: log.exercise?.name,
    setNumber: log.setNumber,
    weightKg: log.weightKg,
    reps: log.reps,
    note: log.note,
    loggedAt: log.loggedAt,
  }, 'Workout log created', 201);
});

const getMyLogs = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const { page, limit, skip, take } = parsePagination(req.query);

  const [logs, total] = await Promise.all([
    prisma.workoutLog.findMany({
      where: { traineeId: traineeProfile.id },
      skip, take,
      orderBy: { loggedAt: 'desc' },
      include: { exercise: true },
    }),
    prisma.workoutLog.count({ where: { traineeId: traineeProfile.id } }),
  ]);

  success(res, logs.map((log) => ({
    id: log.id, exerciseId: log.exerciseId, exerciseName: log.exercise?.name,
    muscle: log.exercise?.muscle, setNumber: log.setNumber,
    weightKg: log.weightKg, reps: log.reps, note: log.note, loggedAt: log.loggedAt,
  })), 'Workout logs loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

const getTraineeLogs = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;
  let hasAccess = false;
  if (req.user.role === 'trainee') {
    const traineeProfile = await getTraineeProfileForUser(req.user.id);
    if (traineeProfile && traineeProfile.id === traineeId) hasAccess = true;
  } else if (req.user.role === 'coach') {
    const coachProfile = await getCoachProfileForUser(req.user.id);
    if (coachProfile) {
      const link = await prisma.coachTrainee.findFirst({ where: { coachId: coachProfile.id, traineeId, status: 'active' } });
      if (link) hasAccess = true;
    }
  } else if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    hasAccess = true;
  }
  if (!hasAccess) throw new AppError('Access denied', 403, 'ACCESS_DENIED');

  const { page, limit, skip, take } = parsePagination(req.query);

  const [logs, total] = await Promise.all([
    prisma.workoutLog.findMany({
      where: { traineeId }, skip, take,
      orderBy: { loggedAt: 'desc' }, include: { exercise: true },
    }),
    prisma.workoutLog.count({ where: { traineeId } }),
  ]);

  success(res, logs.map((log) => ({
    id: log.id, exerciseId: log.exerciseId, exerciseName: log.exercise?.name,
    muscle: log.exercise?.muscle, setNumber: log.setNumber,
    weightKg: log.weightKg, reps: log.reps, note: log.note, loggedAt: log.loggedAt,
  })), 'Trainee logs loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

// ===================== ENHANCED WORKOUT ENDPOINTS =====================

/**
 * GET /api/trainee/workout/today
 * Returns today's workout: plan info, exercises with warmup data, session status.
 * Warm-up is per LARGE MUSCLE GROUP (not per exercise).
 * Default warm-up: 30% target × 6 reps, 50% target × 6 reps.
 */
const getTodayWorkout = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  // Phase 3 — short-TTL snapshot keyed by the AUTH user id. Live in-progress
  // set/rep state is served by getCurrentSession (NEVER cached); today's view
  // only reflects plan + daily completion state and is invalidated on every
  // workout write below, so it can never go incorrectly stale.
  const payload = await cacheService.getOrSet(
    cacheService.keys.todayWorkout(req.user.id),
    () => buildTodayWorkoutPayload(traineeProfile),
    cacheService.TODAY_WORKOUT_TTL
  );

  return success(res, payload, payload.hasPlan === true ? 'Today workout loaded' : 'No plan');
});

/**
 * Phase 3 — DB factory for the today's-workout snapshot (cache miss only).
 */
async function buildTodayWorkoutPayload(traineeProfile) {
  const assignedPlan = await prisma.assignedPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: {
      plan: {
        include: {
          exercises: {
            include: { exercise: { include: { primaryMuscle: true } } },
            orderBy: [{ dayNumber: 'asc' }, { order: 'asc' }],
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!assignedPlan) return { hasPlan: false, message: 'No active plan assigned' };

  const plan = assignedPlan.plan;
  const allExercises = plan.exercises || [];

  const dayMap = {};
  allExercises.forEach(ex => {
    const dayNum = ex.dayNumber || 1;
    if (!dayMap[dayNum]) dayMap[dayNum] = [];
    dayMap[dayNum].push(ex);
  });

  const dayNumbers = Object.keys(dayMap).map(Number).sort((a, b) => a - b);
  let currentDayNumber = dayNumbers[0] || 1;

  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

  for (const dayNum of dayNumbers) {
    const dayExercises = dayMap[dayNum];
    const dayExIds = dayExercises.map(ex => ex.exerciseId);
    const todayLogs = await prisma.workoutLog.findMany({
      where: { traineeId: traineeProfile.id, exerciseId: { in: dayExIds }, loggedAt: { gte: todayStart, lte: todayEnd }, isWarmup: false },
      distinct: ['exerciseId'],
    });
    const completedExerciseIds = new Set(todayLogs.map(l => l.exerciseId));
    const allCompleted = dayExIds.every(id => completedExerciseIds.has(id));
    if (!allCompleted) { currentDayNumber = dayNum; break; }
    currentDayNumber = dayNum;
  }

  const todayExercises = dayMap[currentDayNumber] || [];

  // Warm-up is per LARGE MUSCLE GROUP — track which muscles have been warmed up
  // Use primaryMuscle name as the key
  const muscleGroupsWarmedUp = new Set();
  const exercisesWithData = [];

  for (let i = 0; i < todayExercises.length; i++) {
    const pe = todayExercises[i];
    const ex = pe.exercise;
    if (!ex) continue;

    const prevWeight = await workoutService.getPreviousWorkoutWeight(traineeProfile.id, ex.id);
    const latestLogs = await workoutService.getLatestExerciseLogs(traineeProfile.id, ex.id, 3);
    const targetWeight = prevWeight || 0;

    // Warm-up: per large muscle group, only once per session
    // Check if this exercise has been warmed up in a previous session today
    const muscleName = ex.primaryMuscle?.name || ex.muscle || 'Other';
    const needsWarmup = !muscleGroupsWarmedUp.has(muscleName) && targetWeight > 0;
    
    // Calculate warmup sets with 30%/50% defaults
    const warmupSets = needsWarmup
      ? workoutService.calculateWarmupSets(targetWeight, 30, 50)
      : [];
    
    if (needsWarmup && muscleName) {
      // Check if this muscle group was already warmed up in today's session logs
      const existingWarmup = await prisma.workoutLog.findFirst({
        where: {
          traineeId: traineeProfile.id,
          isWarmup: true,
          loggedAt: { gte: todayStart, lte: todayEnd },
          exercise: { primaryMuscleId: ex.primaryMuscleId },
        },
      });
      
      if (!existingWarmup) {
        muscleGroupsWarmedUp.add(muscleName);
      }
    }

    // Progressive overload suggestion
    let progressiveOverloadSuggestion = null;
    if (pe.progressiveOverload && prevWeight) {
      const suggestedWeight = workoutService.calculateProgressiveOverloadWeight(prevWeight, pe.progressiveOverloadIncrement || 2.5);
      const existingOverloadLog = await prisma.progressiveOverloadLog.findFirst({
        where: { traineeId: traineeProfile.id, exerciseId: ex.id, planExerciseId: pe.id, approved: null },
      });
      progressiveOverloadSuggestion = {
        currentWeight: prevWeight, suggestedWeight, increment: pe.progressiveOverloadIncrement || 2.5,
        pendingOverloadLogId: existingOverloadLog?.id || null,
      };
    }

    exercisesWithData.push({
      id: pe.id, dayNumber: pe.dayNumber, order: pe.order,
      sets: pe.sets, reps: pe.reps, restSeconds: pe.restSeconds, notes: pe.notes,
      progressiveOverload: pe.progressiveOverload,
      exercise: {
        id: ex.id, name: ex.name, nameAr: ex.nameAr,
        muscle: ex.primaryMuscle?.name || ex.muscle,
        primaryMuscle: ex.primaryMuscle?.name || ex.muscle,
        primaryMuscleId: ex.primaryMuscleId,
        category: ex.category, equipment: ex.equipment, difficulty: ex.difficulty,
        needsWarmup: ex.needsWarmup, allowBreakWeight: ex.allowBreakWeight, imageUrl: ex.imageUrl,
      },
      targetWeight, previousWeight: prevWeight,
      lastLogs: latestLogs.map(l => ({ setNumber: l.setNumber, weightKg: l.weightKg, reps: l.reps, difficulty: l.difficulty })),
      warmup: { required: needsWarmup, sets: warmupSets },
      progressiveOverloadSuggestion,
    });
  }

  const profile = await prisma.traineeProfile.findUnique({ where: { id: traineeProfile.id }, select: { weightKg: true } });

  return {
    hasPlan: true, assignedPlanId: assignedPlan.id,
    plan: { id: plan.id, title: plan.title, description: plan.description, goal: plan.goal, level: plan.level },
    currentDayNumber, totalDays: dayNumbers.length, exercises: exercisesWithData,
    profile: { weightKg: profile?.weightKg },
  };
}

/**
 * POST /api/trainee/workout/session/start
 */
const startWorkoutSession = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { planId, dayNumber } = req.body;
  const existingSession = await prisma.workoutSession.findFirst({
    where: { traineeId: traineeProfile.id, status: 'in_progress', planId: normalizeId(planId) || undefined },
  });
  if (existingSession) return success(res, { session: existingSession, resumed: true }, 'Resumed existing session');

  const session = await workoutService.createWorkoutSession({
    traineeId: traineeProfile.id, planId: normalizeId(planId), planExerciseId: null, dayNumber: normalizeNumber(dayNumber) || 1,
  });

  success(res, { session, resumed: false }, 'Workout session started', 201);
});

/**
 * POST /api/trainee/workout/session/complete
 */
const completeWorkoutSession = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { sessionId } = req.body;
  if (!sessionId) throw new AppError('Session ID required', 400, 'MISSING_SESSION_ID');

  const session = await prisma.workoutSession.findFirst({
    where: { id: sessionId, traineeId: traineeProfile.id }, include: { logs: true },
  });
  if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
  if (session.status === 'completed') throw new AppError('Session already completed', 400, 'ALREADY_COMPLETED');

  const completedSession = await workoutService.completeWorkoutSession(sessionId);

  // Achievement hooks
  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onWorkoutCompleted(req.user.id, traineeProfile.id);
  } catch (err) { console.error('Workout achievement hook error:', err.message); }

  // System chat notification (Sprint 17.11: fixed broken sendSystemMessage() call)
  try {
    const systemChatService = require('../services/system-chat.service');
    await systemChatService.sendToUser(req.user.id, '🎉 Workout completed! Great job!', 'workout_completed', '🎉');
  } catch (err) { console.error('Workout system chat error:', err.message); }

  // Phase 2 — workout completed -> coach dashboard counts changed
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
    // Phase 2 — workout data changed -> leaderboard scores changed too
    await invalidateLeaderboardsFor(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — a completed session changes today's workout + progress payloads.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  const nonWarmupLogs = session.logs.filter(l => !l.isWarmup);
  const difficultyDist = workoutService.getDifficultyDistribution(nonWarmupLogs);
  const weightKg = traineeProfile.weightKg || 70;
  const calories = workoutService.estimateCaloriesBurned({ weightKg, totalTimeSeconds: completedSession.totalTimeSeconds || 0, intensity: 'moderate' });
  const avgDifficulty = nonWarmupLogs.length > 0
    ? (difficultyDist.hard * 3 + difficultyDist.moderate * 2 + difficultyDist.easy * 1) / nonWarmupLogs.length : 0;

  success(res, {
    session: completedSession,
    summary: {
      exercisesCompleted: completedSession.exercisesCompleted, setsCompleted: completedSession.setsCompleted,
      totalTimeSeconds: completedSession.totalTimeSeconds, totalVolume: completedSession.totalVolume,
      calories, avgDifficulty: Math.round(avgDifficulty * 10) / 10, difficultyDistribution: difficultyDist,
    },
  }, 'Workout completed!');
});

/**
 * POST /api/trainee/workout/log-set
 * Log a completed set with RPE, difficulty, isWarmup.
 */
const logWorkoutSet = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const body = req.body;
  const log = await prisma.workoutLog.create({
    data: {
      traineeId: traineeProfile.id, exerciseId: normalizeId(body.exerciseId),
      planId: normalizeId(body.planId), sessionId: normalizeId(body.sessionId),
      dayNumber: normalizeNumber(body.dayNumber) || 1, setNumber: normalizeNumber(body.setNumber) || 1,
      weightKg: normalizeNumber(body.weightKg), reps: normalizeNumber(body.reps),
      rpe: normalizeString(body.rpe), difficulty: normalizeString(body.difficulty),
      isWarmup: body.isWarmup === true || body.isWarmup === 'true', note: normalizeString(body.note),
    },
    include: { exercise: true },
  });

  if (body.sessionId) {
    const session = await prisma.workoutSession.findUnique({
      where: { id: normalizeId(body.sessionId), traineeId: traineeProfile.id },
      include: { logs: true },
    });
    if (session && session.status === 'in_progress') {
      const totalVolume = session.logs.filter(l => !l.isWarmup).reduce((sum, l) => sum + ((l.weightKg || 0) * (l.reps || 0)), 0);
      const totalSets = session.logs.filter(l => !l.isWarmup).length;
      await prisma.workoutSession.update({
        where: { id: session.id },
        data: {
          totalVolume, setsCompleted: totalSets,
          exercisesCompleted: new Set(session.logs.filter(l => !l.isWarmup).map(l => l.exerciseId)).size,
        },
      });
    }
  }

  // Phase 2 — completed set affects the trainee's leaderboard scores.
  await invalidateLeaderboardsFor(traineeProfile.id);

  // Phase 3 — a logged set changes today's workout + progress payloads.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  // Phase 5 — a logged set changes the coach dashboard counters
  // (todayWorkouts / logsCount) for every active coach of this trainee.
  // Called AFTER the DB commit only; never throws.
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, {
    id: log.id, exerciseId: log.exerciseId, exerciseName: log.exercise?.name,
    setNumber: log.setNumber, weightKg: log.weightKg, reps: log.reps,
    rpe: log.rpe, difficulty: log.difficulty, isWarmup: log.isWarmup, note: log.note, loggedAt: log.loggedAt,
  }, 'Set logged', 201);
});

/**
 * POST /api/trainee/workout/progressive-overload
 * Coach-aware progressive overload.
 * With coach → creates pending request, notifies coach via system chat.
 * Without coach → auto-approves.
 */
const handleProgressiveOverload = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { exerciseId, planExerciseId, sessionId, suggestedWeight, approved } = req.body;
  if (!exerciseId) throw new AppError('Exercise ID required', 400, 'MISSING_EXERCISE_ID');
  if (approved === undefined || approved === null) throw new AppError('Approval status required', 400, 'MISSING_APPROVAL');

  const prevWeight = await workoutService.getPreviousWorkoutWeight(traineeProfile.id, exerciseId);
  const coachRelation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
  });

  const hasCoach = !!coachRelation;
  const isApproved = approved === true || approved === 'true';
  const finalApproved = (isApproved && hasCoach) ? null : isApproved;

  const logEntry = await prisma.progressiveOverloadLog.create({
    data: {
      traineeId: traineeProfile.id, exerciseId: normalizeId(exerciseId),
      planExerciseId: normalizeId(planExerciseId), sessionId: normalizeId(sessionId),
      previousWeight: normalizeNumber(prevWeight), suggestedWeight: normalizeNumber(suggestedWeight),
      approved: finalApproved, approvedAt: (!hasCoach && isApproved) ? new Date() : null,
    },
  });

  const systemChatService = require('../services/system-chat.service');

  if (isApproved && hasCoach && coachRelation.coach) {
    const exercise = await prisma.exercise.findUnique({ where: { id: normalizeId(exerciseId) }, select: { name: true } });
    await systemChatService.sendToUser(
      coachRelation.coach.user.id,
      `📋 طلب كسر وزن من المتدرب: ${req.user.name || 'متدرب'}.\nالتمرين: ${exercise?.name || '--'}\nالوزن الحالي: ${prevWeight} كجم\nالوزن المقترح: ${suggestedWeight} كجم\nيمكنك الموافقة أو الرفض من لوحة التحكم.`,
      'progressive_overload_request', '📋'
    );
    await systemChatService.sendToUser(
      req.user.id,
      `📋 تم إرسال طلب كسر الوزن إلى الكوتش ${coachRelation.coach.user.name}. انتظر الموافقة.`,
      'progressive_overload_pending', '⏳'
    );
  } else if (isApproved && !hasCoach) {
    try {
      const achievementService = require('../services/achievement.service');
      await achievementService.onProgressiveOverload(req.user.id, traineeProfile.id);
    } catch (err) { console.error('Progressive overload achievement error:', err.message); }
  }

  // Phase 3 — progressive-overload decision affects today's workout suggestion +
  // progress strengthIncrease. Invalidate AFTER the DB write, never before.
  await invalidateTraineeWorkoutCaches(traineeProfile);

  success(res, {
    overloadLog: logEntry, newWeight: (!hasCoach && isApproved) ? suggestedWeight : prevWeight,
    isPendingApproval: isApproved && hasCoach, hasCoach, coachName: hasCoach ? coachRelation.coach.user.name : null,
  }, isApproved && hasCoach ? 'Weight increase request sent to coach' : isApproved ? 'Weight increase approved (no coach)' : 'Weight increase rejected');
});

/**
 * GET /api/trainee/workout/session/current
 * Returns current in-progress session with detailed exercise states.
 */
const getCurrentSession = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const session = await prisma.workoutSession.findFirst({
    where: { traineeId: traineeProfile.id, status: 'in_progress' },
    include: { logs: { include: { exercise: { include: { primaryMuscle: true } } }, orderBy: { loggedAt: 'desc' } } },
    orderBy: { startedAt: 'desc' },
  });

  if (!session) return success(res, { session: null }, 'No active session');

  const nonWarmupLogs = session.logs.filter(l => !l.isWarmup);
  const warmupLogs = session.logs.filter(l => l.isWarmup);
  const logsByExercise = {};
  nonWarmupLogs.forEach(l => {
    if (!logsByExercise[l.exerciseId]) logsByExercise[l.exerciseId] = [];
    logsByExercise[l.exerciseId].push(l);
  });

  const assignedPlan = await prisma.assignedPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: {
      plan: {
        include: {
          exercises: {
            where: { dayNumber: session.dayNumber || 1 }, orderBy: { order: 'asc' },
            select: { id: true, exerciseId: true, sets: true, reps: true, exercise: { select: { id: true, name: true, primaryMuscleId: true, primaryMuscle: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const plannedExercises = assignedPlan?.plan?.exercises || [];
  const exerciseStates = plannedExercises.map((pe, index) => {
    const exLogs = logsByExercise[pe.exerciseId] || [];
    const completedSets = exLogs.length;
    const totalSets = pe.sets || 3;
    const isComplete = completedSets >= totalSets;
    const bestSet = exLogs.reduce((best, l) => (!best || (l.weightKg || 0) > (best.weightKg || 0)) ? l : best, null);
    return {
      index, planExerciseId: pe.id, exerciseId: pe.exerciseId,
      name: pe.exercise?.name || 'تمرين', muscle: pe.exercise?.primaryMuscle?.name,
      sets: pe.sets, reps: pe.reps, completedSets, totalSets, isComplete,
      setsDetail: exLogs.map(l => ({ setNumber: l.setNumber, weightKg: l.weightKg, reps: l.reps, rpe: l.rpe, difficulty: l.difficulty, isWarmup: l.isWarmup, note: l.note, loggedAt: l.loggedAt })),
      bestWeight: bestSet?.weightKg || null,
    };
  });

  let currentExerciseIndex = 0;
  for (let i = 0; i < exerciseStates.length; i++) {
    if (!exerciseStates[i].isComplete) { currentExerciseIndex = i; break; }
    currentExerciseIndex = i + 1;
  }

  success(res, {
    session: {
      ...session, totalExercises: plannedExercises.length,
      currentExerciseIndex: Math.min(currentExerciseIndex, plannedExercises.length - 1),
      allExercisesComplete: currentExerciseIndex >= plannedExercises.length, exerciseStates,
      warmupLogs: warmupLogs.map(l => ({ setNumber: l.setNumber, weightKg: l.weightKg, reps: l.reps, exerciseId: l.exerciseId, exerciseName: l.exercise?.name, note: l.note })),
    },
  }, 'Current session loaded');
});

/**
 * GET /api/trainee/workout/exercise-progress/:exerciseId
 * Get detailed progress for a specific exercise.
 */
const getExerciseProgress = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { exerciseId } = req.params;
  const logs = await prisma.workoutLog.findMany({
    where: { traineeId: traineeProfile.id, exerciseId: normalizeId(exerciseId), isWarmup: false },
    orderBy: { loggedAt: 'desc' }, take: 20,
    select: { setNumber: true, weightKg: true, reps: true, difficulty: true, loggedAt: true },
  });

  const groupedByDate = {};
  logs.forEach(l => {
    const dateKey = l.loggedAt.toISOString().slice(0, 10);
    if (!groupedByDate[dateKey]) groupedByDate[dateKey] = [];
    groupedByDate[dateKey].push(l);
  });

  const bestSet = logs.reduce((best, l) => {
    const est1RM = l.weightKg * (1 + l.reps / 30);
    return est1RM > (best?.est1RM || 0) ? { ...l, est1RM } : best;
  }, null);

  const progressData = Object.entries(groupedByDate).map(([date, dateLogs]) => ({
    date, maxWeight: Math.max(...dateLogs.map(l => l.weightKg || 0)),
    totalVolume: dateLogs.reduce((s, l) => s + ((l.weightKg || 0) * (l.reps || 0)), 0), sets: dateLogs.length,
  })).sort((a, b) => a.date.localeCompare(b.date));

  success(res, {
    logs: logs.slice(0, 10), progress: progressData,
    bestSet: bestSet ? { weightKg: bestSet.weightKg, reps: bestSet.reps, est1RM: Math.round(bestSet.est1RM * 10) / 10, date: bestSet.loggedAt } : null,
  }, 'Exercise progress loaded');
});

module.exports = {
  // Legacy
  createWorkoutLog, getMyLogs, getTraineeLogs,
  // Enhanced (merged from workout-enhanced.controller.js)
  getTodayWorkout, startWorkoutSession, completeWorkoutSession,
  logWorkoutSet, handleProgressiveOverload, getCurrentSession, getExerciseProgress,
};