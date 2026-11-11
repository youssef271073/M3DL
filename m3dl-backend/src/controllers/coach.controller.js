const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getCoachProfileForUser, ensureCoachCanAccessTrainee } = require('../utils/access');
const { assertOwnerCanAccessTrainee } = require('../middlewares/scopeGuard');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

const linkTrainee = asyncHandler(async (req, res) => {
  const { traineeId } = req.body;
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const trainee = await prisma.traineeProfile.findUnique({
    where: { id: traineeId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  if (!trainee) throw new AppError('Trainee not found', 404, 'NOT_FOUND');

  const relation = await prisma.coachTrainee.upsert({
    where: {
      coachId_traineeId: {
        coachId: coachProfile.id,
        traineeId: trainee.id,
      },
    },
    update: { status: 'active' },
    create: {
      coachId: coachProfile.id,
      traineeId: trainee.id,
      status: 'active',
    },
  });

  // Phase 2 — trainee assigned -> refresh coach dashboard + leaderboard scope
  await cacheService.invalidateCoachDashboardByCoachId(coachProfile.id);
  await cacheService.invalidateLeaderboard('coach', coachProfile.id);

  success(res, relation, 'Trainee linked', 201);
});

const getMyTrainees = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const { page, limit, skip, take } = parsePagination(req.query);

  const whereCoachRelations = {
    coachId: coachProfile.id,
    status: 'active',
  };

  const [relations, total] = await Promise.all([
    prisma.coachTrainee.findMany({
      where: whereCoachRelations,
      skip,
      take,
      include: {
        trainee: {
          include: {
            user: {
              select: { id: true, name: true },
            },
            assignedPlans: {
              where: { isActive: true },
              include: { plan: true },
            },
            // Sprint 18 — active freeze visibility for coaches (read-only).
            subscriptionFreezes: {
              where: { status: { in: ['active', 'frozen'] } },
              select: { id: true, frozenAt: true, endsAt: true, status: true, isExtra: true, durationDays: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.coachTrainee.count({ where: whereCoachRelations }),
  ]);

  success(res, relations.map((item) => ({
    relationId: item.id,
    traineeId: item.trainee.id,
    userId: item.trainee.user.id,
    name: item.trainee.user.name,
    age: item.trainee.age,
    heightCm: item.trainee.heightCm,
    weightKg: item.trainee.weightKg,
    goal: item.trainee.goal,
    experience: item.trainee.experience,
    status: item.status,
    activePlan: item.trainee.assignedPlans?.[0]?.plan || null,
    linkedAt: item.createdAt,
    // Sprint 18 — frozen state visible in the coach trainee list.
    freezeState: item.trainee.subscriptionFreezes?.[0]
      ? {
          status: 'frozen',
          freezeId: item.trainee.subscriptionFreezes[0].id,
          startedAt: item.trainee.subscriptionFreezes[0].frozenAt,
          endsAt: item.trainee.subscriptionFreezes[0].endsAt,
          isExtra: item.trainee.subscriptionFreezes[0].isExtra,
        }
      : { status: 'none' },
  })), 'Trainees loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

const getDashboard = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  // Phase 2 — dashboard cache (60s): m3dl:coach:{coachId}:dashboard
  const dashboardCacheKey = cacheService.keys.coachDashboard(coachProfile.id);
  const cachedDashboard = await cacheService.get(dashboardCacheKey);
  if (cachedDashboard) return success(res, cachedDashboard, 'Dashboard loaded');

  const traineeRelations = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfile.id, status: 'active' },
    select: { traineeId: true },
  });

  const traineeIds = traineeRelations.map((item) => item.traineeId);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 86400000);

  // Get all trainee user IDs for chat count
  const traineeProfiles = await prisma.traineeProfile.findMany({
    where: { id: { in: traineeIds } },
    select: { userId: true },
  });
  const traineeUserIds = traineeProfiles.map(tp => tp.userId);

  const [
    traineesCount,
    plansCount,
    activePlans,
    logsCount,
    todayWorkouts,
    todayMeals,
    skippedMeals,
    pendingChats,
    unreadMessages,
    pendingCoachRequests,
    averageAdherence,
  ] = await Promise.all([
    prisma.coachTrainee.count({ where: { coachId: coachProfile.id, status: 'active' } }),
    prisma.plan.count({ where: { createdById: req.user.id } }),
    prisma.assignedPlan.count({ where: { isActive: true, traineeId: { in: traineeIds } } }),
    prisma.workoutLog.count({ where: { traineeId: { in: traineeIds } } }),
    
    // Today's completed workouts
    prisma.workoutLog.count({
      where: {
        traineeId: { in: traineeIds },
        loggedAt: { gte: todayStart, lt: todayEnd },
      },
    }),
    
    // Today's completed meals
    prisma.dietMealLog.count({
      where: {
        traineeId: { in: traineeIds },
        isDone: true,
        eatenAt: { gte: todayStart, lt: todayEnd },
      },
    }),
    
    // Skipped meals
    prisma.dietMealSkip.count({
      where: { traineeId: { in: traineeIds } },
    }),
    
    // Pending chats
    prisma.chatMessage.count({
      where: {
        senderId: { in: traineeUserIds },
        receiverId: req.user.id,
        isRead: false,
      },
    }),
    
    // Unread messages from coach to trainees
    prisma.chatMessage.count({
      where: {
        senderId: req.user.id,
        receiverId: { in: traineeUserIds },
        isRead: false,
      },
    }),
    
    // Pending coach requests
    prisma.coachRequest.count({
      where: {
        coachId: coachProfile.id,
        status: 'pending',
      },
    }),
    
    // Average adherence - percentage of trainees with at least one workout this week
    prisma.workoutLog.groupBy({
      by: ['traineeId'],
      where: {
        traineeId: { in: traineeIds },
        loggedAt: { gte: new Date(now.getTime() - 7 * 86400000) },
      },
    }),
  ]);

  // Calculate adherence percentage
  const adherencePct = traineesCount > 0 ? Math.round((averageAdherence.length / traineesCount) * 100) : 0;

  // Leaderboard preview - top trainees by streak
  const streaks = await prisma.streak.findMany({
    where: { traineeId: { in: traineeIds } },
    orderBy: { currentStreak: 'desc' },
    take: 5,
    select: {
      trainee: {
        select: {
          user: { select: { id: true, name: true } },
        },
      },
      currentStreak: true,
    },
  });

  // Recent activity - last 10 workout logs
  const recentActivity = await prisma.workoutLog.findMany({
    where: { traineeId: { in: traineeIds } },
    orderBy: { loggedAt: 'desc' },
    take: 10,
    select: {
      id: true,
      trainee: {
        select: {
          user: { select: { id: true, name: true } },
        },
      },
      exercise: { select: { name: true } },
      setNumber: true,
      weightKg: true,
      reps: true,
      loggedAt: true,
    },
  });

  // Online now - rough estimate based on recent activity in last 30 min
  const thirtyMinAgo = new Date(now.getTime() - 30 * 60000);
  const onlineTrainees = await prisma.workoutLog.groupBy({
    by: ['traineeId'],
    where: {
      traineeId: { in: traineeIds },
      loggedAt: { gte: thirtyMinAgo },
    },
  });

  const dashboardPayload = {
    stats: {
      traineesCount,
      plansCount,
      activePlans,
      logsCount,
      todayWorkouts,
      todayMeals,
      skippedMeals,
      pendingChats: pendingChats + unreadMessages,
      unreadMessages,
      pendingPayments: pendingCoachRequests,
      averageAdherence: adherencePct,
    },
    leaderboard: streaks.map(s => ({
      name: s.trainee?.user?.name || 'Unknown',
      streak: s.currentStreak,
    })),
    recentActivity: recentActivity.map(a => ({
      id: a.id,
      traineeName: a.trainee?.user?.name || 'Unknown',
      exerciseName: a.exercise?.name || 'Exercise',
      detail: `${a.setNumber} sets @ ${a.weightKg || 0}kg × ${a.reps || 0} reps`,
      time: a.loggedAt,
    })),
    onlineNow: onlineTrainees.length,
  };
  await cacheService.set(dashboardCacheKey, dashboardPayload, cacheService.DASHBOARD_TTL);

  success(res, dashboardPayload, 'Dashboard loaded');
});

const getSettings = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }
  // Return basic coach settings (stored on user or coach profile)
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      emailNotifications: true,
      pushNotifications: true,
    },
  });
  success(res, {
    email_notifications: user?.emailNotifications ?? true,
    trainee_notifications: true,
    message_notifications: true,
  }, 'Settings loaded');
});

const updateSettings = asyncHandler(async (req, res) => {
  const { email_notifications } = req.body;
  const updateData = {};
  if (email_notifications !== undefined) updateData.emailNotifications = email_notifications;
  if (Object.keys(updateData).length > 0) {
    await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
    });
  }
  success(res, { message: 'Settings updated' }, 'Settings updated');
});

const updateTraineeTargets = asyncHandler(async (req, res) => {
  const { id: traineeId } = req.params;
  const { goal, status, proteinGoal, carbsGoal, fatsGoal, weightKg, heightCm, experience } = req.body;
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const link = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId }
  });

  if (!link) {
    throw new AppError('Trainee not linked to this coach', 403, 'FORBIDDEN');
  }

  const updateData = {};
  if (goal !== undefined) updateData.goal = goal !== null ? String(goal) : null;
  if (proteinGoal !== undefined) updateData.proteinGoal = proteinGoal !== null ? Number(proteinGoal) : null;
  if (carbsGoal !== undefined) updateData.carbsGoal = carbsGoal !== null ? Number(carbsGoal) : null;
  if (fatsGoal !== undefined) updateData.fatsGoal = fatsGoal !== null ? Number(fatsGoal) : null;
  if (weightKg !== undefined) updateData.weightKg = weightKg !== null ? Number(weightKg) : null;
  if (heightCm !== undefined) updateData.heightCm = heightCm !== null ? Number(heightCm) : null;
  if (experience !== undefined) updateData.experience = experience !== null ? String(experience) : null;

  const trainee = await prisma.traineeProfile.update({
    where: { id: traineeId },
    data: updateData
  });

  if (status !== undefined && status !== null) {
    const newStatus = String(status);
    const exitData = {};
    // Leaving the active state → freeze the trainee data for the سابه view.
    if (newStatus !== 'active' && link.status === 'active') {
      exitData.endedAt = new Date();
      exitData.endedReason = 'unassigned_by_coach';
      exitData.traineeSnapshot = await require('../utils/traineeSnapshot')
        .buildTraineeSnapshot(traineeId);
    }
    await prisma.coachTrainee.update({
      where: { id: link.id },
      data: { status: newStatus, ...exitData }
    });
    // Phase 2 — trainee (un)assigned -> refresh coach dashboard + leaderboard
    await cacheService.invalidateCoachDashboardByCoachId(link.coachId);
    await cacheService.invalidateLeaderboard('coach', link.coachId);
  }

  // Phase 5 — weight/height/goal feed the trainee's cached progress payload.
  // Invalidate AFTER the DB commit; a cache failure must never break the write.
  try {
    if (trainee.userId) {
      await cacheService.invalidateTraineeProgress(trainee.userId);
    }
  } catch (cacheErr) {
    console.error('[Phase 5] progress invalidation failed:', cacheErr.message);
  }

  success(res, trainee, 'Trainee targets updated');
});

// ===================== GET TRAINEE PLANS =====================

const getTraineePlans = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  // Fix #3 (CRITICAL): owner/super_owner must be gym-scoped, never access a
  // foreign trainee's plans. Coach accesses are validated below via the link.
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    await assertOwnerCanAccessTrainee(req.user.id, req.user.role, traineeId);
  }

  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404);

  // Verify coach can access this trainee
  const link = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId, status: 'active' },
  });
  if (!link && req.user.role === 'coach') {
    throw new AppError('Trainee not linked to you', 403);
  }

  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { traineeId };
  const [assignedPlans, total] = await Promise.all([
    prisma.assignedPlan.findMany({
      where,
      skip,
      take,
      include: {
        plan: {
          include: {
            exercises: {
              include: { exercise: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.assignedPlan.count({ where }),
  ]);

  success(res, assignedPlans.map(ap => ({
    id: ap.plan.id,
    name: ap.plan.title,
    goal: ap.plan.goal || ap.plan.level || '--',
    daysCount: (ap.plan.exercises || []).reduce((max, e) => Math.max(max, Number(e.dayNumber) || 1), 0),
    exercisesCount: ap.plan.exercises?.length || 0,
    lastUpdated: ap.plan.updatedAt,
    status: ap.isActive ? 'published' : 'draft',
    isActive: ap.isActive,
    assignedAt: ap.createdAt,
  })), 'Trainee plans loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

// ===================== GET TRAINEE STATS =====================

const getTraineeStats = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  // Fix #3 (CRITICAL): gym-scope owners/super_owners on this trainee.
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    await assertOwnerCanAccessTrainee(req.user.id, req.user.role, traineeId);
  }

  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404);

  const link = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId, status: 'active' },
  });
  if (!link && req.user.role === 'coach') {
    throw new AppError('Trainee not linked to you', 403);
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfWeek = new Date(now.getTime() - 7 * 86400000);

  const [
    totalWorkouts,
    workoutsThisMonth,
    workoutsThisWeek,
    currentStreak,
    longestStreak,
    totalLogs,
  ] = await Promise.all([
    prisma.workoutLog.count({ where: { traineeId } }),
    prisma.workoutLog.count({ where: { traineeId, loggedAt: { gte: startOfMonth } } }),
    prisma.workoutLog.count({ where: { traineeId, loggedAt: { gte: startOfWeek } } }),
    prisma.streak.findUnique({ where: { traineeId }, select: { currentStreak: true, longestStreak: true } }),
    prisma.workoutLog.count({ where: { traineeId } }),
  ]);

  // Monthly growth (new members this month - just a count)
  const monthlyGrowth = workoutsThisMonth;

  // Retention: percentage of trainees who worked out this week vs total
  const retention = totalWorkouts > 0 ? Math.round((workoutsThisWeek / Math.max(totalWorkouts, 1)) * 100) : 0;

  success(res, {
    totalWorkouts,
    workoutsThisMonth,
    workoutsThisWeek,
    monthlyGrowth,
    retention,
    activeThisWeek: workoutsThisWeek > 0 ? workoutsThisWeek : 0,
    currentStreak: currentStreak?.currentStreak || 0,
    longestStreak: currentStreak?.longestStreak || 0,
  }, 'Trainee stats loaded');
});

// ===================== GET TRAINEE ACTIVITY =====================

const getTraineeActivity = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  // Fix #3 (CRITICAL): gym-scope owners/super_owners on this trainee.
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    await assertOwnerCanAccessTrainee(req.user.id, req.user.role, traineeId);
  }

  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404);

  const link = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId, status: 'active' },
  });
  if (!link && req.user.role === 'coach') {
    throw new AppError('Trainee not linked to you', 403);
  }

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
    take: 20,
    select: {
      id: true,
      exercise: { select: { name: true } },
      setNumber: true,
      weightKg: true,
      reps: true,
      loggedAt: true,
    },
  });

  if (!logs.length) {
    return success(res, { activity: [], hasActivity: false }, 'No activity found');
  }

  success(res, {
    activity: logs.map(l => ({
      id: l.id,
      exerciseName: l.exercise?.name || 'تمرين',
      detail: `${l.setNumber} مجموعات × ${l.weightKg || 0} كجم × ${l.reps || 0} تكرار`,
      time: l.loggedAt,
    })),
    hasActivity: true,
  }, 'Trainee activity loaded');
});

module.exports = { linkTrainee, getMyTrainees, getDashboard, getSettings, updateSettings, updateTraineeTargets, getTraineePlans, getTraineeStats, getTraineeActivity };
