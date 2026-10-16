const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

// ==================== DASHBOARD CARDS ====================

const getDashboardCards = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({
    where: req.user.role === 'super_owner' ? {} : { ownerId: req.user.id },
    select: { id: true, name: true, ownerId: true },
  });
  const gymIds = myGyms.map(g => g.id);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const traineeWhere = { gymLinks: { some: { gymId: { in: gymIds } } } };

  const [
    totalTrainees,
    activeTrainees,
    frozenSubscriptions,
    expiringSubscriptions,
    newThisMonth,
    withoutCoach,
  ] = await Promise.all([
    prisma.traineeProfile.count({ where: traineeWhere }),
    prisma.traineeProfile.count({
      where: {
        ...traineeWhere,
        subscriptions: { some: { isActive: true, endsAt: { gte: now } } },
      },
    }),
    prisma.subscriptionFreeze.count({
      where: { trainee: traineeWhere, status: 'frozen' },
    }),
    prisma.subscription.count({
      where: {
        isActive: true,
        endsAt: { gte: now, lte: thirtyDaysFromNow },
        trainee: traineeWhere,
      },
    }),
    prisma.gymTrainee.count({
      where: { gymId: { in: gymIds }, createdAt: { gte: startOfMonth } },
    }),
    prisma.traineeProfile.count({
      where: {
        ...traineeWhere,
        coachRelations: { none: { status: 'active' } },
      },
    }),
  ]);

  success(res, {
    cards: {
      totalTrainees,
      activeTrainees,
      frozenSubscriptions,
      expiringSubscriptions,
      newThisMonth,
      withoutCoach,
    },
  }, 'Dashboard cards loaded');
});

// ==================== LIST TRAINEES ====================

const getTraineesList = asyncHandler(async (req, res) => {
  const { search, gender, ageMin, ageMax, subscriptionStatus, coachAssigned, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  const myGyms = await prisma.gym.findMany({
    where: req.user.role === 'super_owner' ? {} : { ownerId: req.user.id },
    select: { id: true, name: true, ownerId: true, owner: { select: { id: true, name: true } } },
  });
  const gymIds = myGyms.map(g => g.id);

  const profileWhere = { gymLinks: { some: { gymId: { in: gymIds } } } };
  const userWhere = { role: 'trainee' };

  if (search) {
    userWhere.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (gender) userWhere.gender = gender;

  if (ageMin || ageMax) {
    const ageFilter = {};
    if (ageMin) ageFilter.gte = parseInt(ageMin);
    if (ageMax) ageFilter.lte = parseInt(ageMax);
    profileWhere.age = ageFilter;
  }

  const now = new Date();
  if (subscriptionStatus === 'active') {
    profileWhere.subscriptions = { some: { isActive: true, endsAt: { gte: now } } };
  } else if (subscriptionStatus === 'expired') {
    profileWhere.subscriptions = { some: { endsAt: { lt: now } } };
  } else if (subscriptionStatus === 'expiring') {
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    profileWhere.subscriptions = { some: { isActive: true, endsAt: { gte: now, lte: thirtyDaysFromNow } } };
  } else if (subscriptionStatus === 'no_subscription') {
    profileWhere.subscriptions = { none: {} };
  } else if (subscriptionStatus === 'frozen') {
    profileWhere.subscriptionFreezes = { some: { status: 'frozen' } };
  } else if (subscriptionStatus === 'suspended') {
    profileWhere.isSuspended = true;
  }

  if (coachAssigned === 'yes') {
    profileWhere.coachRelations = { some: { status: 'active' } };
  } else if (coachAssigned === 'no') {
    profileWhere.coachRelations = { none: { status: 'active' } };
  }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };
  else if (sortBy === 'lastLoginAt') orderBy = { lastLoginAt: sortOrder };

  const [trainees, total] = await Promise.all([
    prisma.user.findMany({
      where: { ...userWhere, traineeProfile: profileWhere },
      skip,
      take,
      orderBy: orderBy === 'desc' || orderBy.createdAt ? { createdAt: sortOrder } : orderBy,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        gender: true,
        avatarUrl: true,
        lastLoginAt: true,
        createdAt: true,
        traineeProfile: {
          select: {
            id: true,
            age: true,
            heightCm: true,
            weightKg: true,
            goal: true,
            experience: true,
            isSuspended: true,
            gymLinks: {
              select: { gym: { select: { id: true, name: true } } },
            },
            coachRelations: {
              where: { status: 'active' },
              select: { coach: { select: { id: true, user: { select: { id: true, name: true } } } } },
              take: 1,
            },
            subscriptions: {
              where: { isActive: true },
              select: { id: true, endsAt: true, isActive: true, package: { select: { id: true, name: true, nameAr: true } } },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
            subscriptionFreezes: {
              where: { status: 'frozen' },
              select: { id: true, freezeDate: true, reason: true },
              take: 1,
            },
          },
        },
      },
    }),
    prisma.user.count({ where: { ...userWhere, traineeProfile: profileWhere } }),
  ]);

  const data = trainees.map(t => {
    const profile = t.traineeProfile;
    const activeSub = profile?.subscriptions?.[0] || null;
    const activeCoach = profile?.coachRelations?.[0]?.coach || null;
    const activeFreeze = profile?.subscriptionFreezes?.[0] || null;
    const gymLink = profile?.gymLinks?.[0] || null;

    let status = 'no_subscription';
    if (profile?.isSuspended) {
      status = 'suspended';
    } else if (activeFreeze) {
      status = 'frozen';
    } else if (activeSub && activeSub.isActive && new Date(activeSub.endsAt) >= now) {
      status = 'active';
    } else if (activeSub && !activeSub.isActive) {
      status = 'expired';
    }

    const extra = {};
    if (req.user.role === 'super_owner') {
      const gym = myGyms.find(g => g.id === gymLink?.gym?.id);
      extra.gymName = gymLink?.gym?.name || '--';
      extra.ownerName = gym?.owner?.name || '--';
      extra.traineeType = gym ? 'Partner Gym' : 'Independent';
    }

    return {
      userId: t.id,
      name: t.name,
      email: t.email,
      phone: t.phone,
      gender: t.gender,
      avatarUrl: t.avatarUrl,
      lastLoginAt: t.lastLoginAt,
      createdAt: t.createdAt,
      traineeProfileId: profile?.id,
      age: profile?.age,
      heightCm: profile?.heightCm,
      weightKg: profile?.weightKg,
      goal: profile?.goal,
      coachName: activeCoach?.user?.name || null,
      coachId: activeCoach?.id || null,
      subscriptionStatus: status,
      subscriptionEndsAt: activeSub?.endsAt,
      packageName: activeSub?.package?.nameAr || activeSub?.package?.name,
      freezeReason: activeFreeze?.reason,
      freezeDate: activeFreeze?.freezeDate,
      gymName: gymLink?.gym?.name || null,
      isSuspended: profile?.isSuspended || false,
      ...extra,
    };
  });

  success(res, data, 'Trainees loaded', 200, {
    page,
    limit,
    total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

// ==================== GET TRAINEE PROFILE ====================

const getTraineeProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tab = req.query.tab || 'information';

  if (req.user.role !== 'super_owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    const isAssociated = await prisma.gymTrainee.findFirst({
      where: { trainee: { userId: id }, gymId: { in: gymIds } },
    });
    if (!isAssociated) throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      traineeProfile: {
        include: {
          gymLinks: { include: { gym: { select: { id: true, name: true, code: true } } } },
          coachRelations: {
            where: { status: 'active' },
            include: { coach: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } } },
            take: 1,
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            include: { package: true, subscriptionFreezes: { orderBy: { createdAt: 'desc' } } },
          },
          assignedPlans: {
            where: { isActive: true },
            include: { plan: { include: { exercises: { include: { exercise: true } } } } },
          },
          dietPlans: {
            where: { isActive: true },
            include: { days: { include: { meals: true } } },
          },
          paymentRequests: { orderBy: { createdAt: 'desc' }, take: 20 },
          workoutSessions: { orderBy: { startedAt: 'desc' }, take: 50 },
          overallScores: { orderBy: { createdAt: 'desc' }, take: 12 },
          subscriptionFreezes: { orderBy: { createdAt: 'desc' } },
        },
      },
    },
  });

  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const profile = user.traineeProfile;
  const tabData = {};

  if (tab === 'information' || tab === 'all') {
    tabData.information = {
      userId: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      avatarUrl: user.avatarUrl,
      age: profile.age,
      heightCm: profile.heightCm,
      weightKg: profile.weightKg,
      goal: profile.goal,
      experience: profile.experience,
      isSuspended: profile.isSuspended,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      gyms: profile.gymLinks.map(gl => ({ id: gl.gym.id, name: gl.gym.name, code: gl.gym.code })),
    };
  }

  if (tab === 'subscription' || tab === 'all') {
    const activeSub = profile.subscriptions.find(s => s.isActive);
    tabData.subscription = {
      current: activeSub ? {
        id: activeSub.id,
        packageName: activeSub.package?.nameAr || activeSub.package?.name,
        packagePrice: activeSub.package?.price,
        startsAt: activeSub.startsAt,
        endsAt: activeSub.endsAt,
        months: activeSub.package?.months,
        isActive: activeSub.isActive,
      } : null,
      history: profile.subscriptions.map(s => ({
        id: s.id,
        packageName: s.package?.nameAr || s.package?.name,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        price: s.package?.price,
        isActive: s.isActive,
      })),
      freezes: profile.subscriptionFreezes.map(f => ({
        id: f.id,
        freezeDate: f.freezeDate,
        resumeDate: f.resumeDate,
        reason: f.reason,
        status: f.status,
      })),
    };
  }

  if (tab === 'coach' || tab === 'all') {
    const activeCoach = profile.coachRelations[0]?.coach || null;
    tabData.coach = {
      current: activeCoach ? {
        coachId: activeCoach.id,
        userId: activeCoach.userId,
        name: activeCoach.user?.name,
        email: activeCoach.user?.email,
        phone: activeCoach.user?.phone,
      } : null,
    };
  }

  if (tab === 'workout_plans' || tab === 'all') {
    tabData.workoutPlans = profile.assignedPlans.map(ap => ({
      id: ap.id,
      planId: ap.plan.id,
      title: ap.plan.title,
      description: ap.plan.description,
      goal: ap.plan.goal,
      level: ap.plan.level,
      isActive: ap.isActive,
      assignedAt: ap.createdAt,
      exercises: ap.plan.exercises.map(pe => ({
        id: pe.id,
        name: pe.exercise?.name,
        sets: pe.sets,
        reps: pe.reps,
        dayNumber: pe.dayNumber,
        order: pe.order,
      })),
    }));
  }

  if (tab === 'diet_plans' || tab === 'all') {
    tabData.dietPlans = profile.dietPlans.map(dp => ({
      id: dp.id,
      title: dp.title,
      coachNote: dp.coachNote,
      isActive: dp.isActive,
      createdAt: dp.createdAt,
      days: dp.days.map(d => ({
        id: d.id,
        dayNumber: d.dayNumber,
        title: d.title,
        meals: d.meals.map(m => ({
          id: m.id,
          title: m.title,
          time: m.time,
          items: m.items,
          protein: m.protein,
          carbs: m.carbs,
          fats: m.fats,
        })),
      })),
    }));
  }

  if (tab === 'progress' || tab === 'all') {
    const totalSessions = profile.workoutSessions.length;
    const completedSessions = profile.workoutSessions.filter(s => s.status === 'completed');
    const totalVolume = completedSessions.reduce((sum, s) => sum + (s.totalVolume || 0), 0);

    tabData.progress = {
      totalWorkouts: totalSessions,
      completedWorkouts: completedSessions.length,
      totalVolume: Math.round(totalVolume),
      averageDuration: completedSessions.length
        ? Math.round(completedSessions.reduce((s, session) => s + (session.totalTimeSeconds || 0), 0) / completedSessions.length / 60)
        : 0,
      recentSessions: profile.workoutSessions.slice(0, 10).map(s => ({
        id: s.id,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
        status: s.status,
        exercisesCompleted: s.exercisesCompleted,
        setsCompleted: s.setsCompleted,
        totalTimeSeconds: s.totalTimeSeconds,
        totalVolume: s.totalVolume,
      })),
      scores: profile.overallScores.map(s => ({
        score: s.score,
        weekStart: s.weekStart,
        weekEnd: s.weekEnd,
        workoutScore: s.workoutScore,
        dietScore: s.dietScore,
      })),
    };
  }

  if (tab === 'activity' || tab === 'all') {
    tabData.activity = {
      lastLoginAt: user.lastLoginAt,
      recentSessions: profile.workoutSessions.slice(0, 20).map(s => ({
        id: s.id,
        startedAt: s.startedAt,
        status: s.status,
        exercisesCompleted: s.exercisesCompleted,
      })),
      paymentRequests: profile.paymentRequests.map(pr => ({
        id: pr.id,
        amount: pr.amount,
        status: pr.status,
        createdAt: pr.createdAt,
        paymentMethod: pr.paymentMethod,
      })),
    };
  }

  if (tab === 'private_notes' || tab === 'all') {
    tabData.privateNotes = [];
  }

  success(res, {
    userId: user.id,
    name: user.name,
    role: user.role,
    tab,
    ...tabData,
  }, 'Trainee profile loaded');
});

// ==================== FREEZE SUBSCRIPTION ====================

const freezeSubscription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason, resumeDate } = req.body;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: { include: { subscriptions: { where: { isActive: true }, take: 1 } } } },
  });

  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const activeSub = user.traineeProfile.subscriptions[0];
  if (!activeSub) {
    throw new AppError('No active subscription to freeze', 400, 'NO_ACTIVE_SUBSCRIPTION');
  }

  const existingFreeze = await prisma.subscriptionFreeze.findFirst({
    where: { subscriptionId: activeSub.id, status: 'frozen' },
  });
  if (existingFreeze) {
    throw new AppError('Subscription is already frozen', 400, 'ALREADY_FROZEN');
  }

  const freeze = await prisma.subscriptionFreeze.create({
    data: {
      subscriptionId: activeSub.id,
      traineeId: user.traineeProfile.id,
      freezeDate: new Date(),
      resumeDate: resumeDate ? new Date(resumeDate) : null,
      reason: reason || null,
      status: 'frozen',
      frozenBy: req.user.id,
    },
  });

  success(res, freeze, 'Subscription frozen');
});

// ==================== UNFREEZE SUBSCRIPTION ====================

const unfreezeSubscription = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: { include: { subscriptionFreezes: { where: { status: 'frozen' }, take: 1 } } } },
  });

  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const activeFreeze = user.traineeProfile.subscriptionFreezes[0];
  if (!activeFreeze) {
    throw new AppError('No frozen subscription found', 400, 'NOT_FROZEN');
  }

  const updated = await prisma.subscriptionFreeze.update({
    where: { id: activeFreeze.id },
    data: { status: 'resumed', resumeDate: new Date() },
  });

  success(res, updated, 'Subscription unfrozen');
});

// ==================== ASSIGN / CHANGE COACH ====================

const assignCoach = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { coachId } = req.body;

  if (!coachId) throw new AppError('Coach ID is required', 400, 'MISSING_COACH');

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: true },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const coach = await prisma.coachProfile.findUnique({ where: { id: coachId } });
  if (!coach) throw new AppError('Coach not found', 404, 'COACH_NOT_FOUND');

  const reassignedSnapshot = await require('../utils/traineeSnapshot')
    .buildTraineeSnapshot(user.traineeProfile.id);
  await prisma.coachTrainee.updateMany({
    where: { traineeId: user.traineeProfile.id, status: 'active' },
    data: {
      status: 'ended',
      endedAt: new Date(),
      endedReason: 'reassigned_by_owner',
      traineeSnapshot: reassignedSnapshot,
    },
  });

  await prisma.coachTrainee.create({
    data: { coachId, traineeId: user.traineeProfile.id, status: 'active' },
  });

  // Phase 3 — coach/trainee relationship changed -> coach dashboards (legacy +
  // V2) and the owner's dashboard V2 for the trainee's gyms are stale.
  // Invalidate AFTER the DB commit; never throws into the request.
  try {
    await cacheService.invalidateCoachDashboardByCoachId(coachId);
    await cacheService.invalidateGymDashboardsForTrainee(user.traineeProfile.id);
    const gymLinks = await prisma.gymTrainee.findMany({
      where: { traineeId: user.traineeProfile.id },
      select: { gymId: true },
    });
    await Promise.all(gymLinks.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
  } catch (cacheErr) {
    console.error('[Phase 3] coach relationship invalidation failed:', cacheErr.message);
  }

  success(res, { coachId, traineeId: user.traineeProfile.id, status: 'active' }, 'Coach assigned');
});

// ==================== RENEW SUBSCRIPTION ====================

const renewSubscription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { packageId, startDate } = req.body;

  if (!packageId) throw new AppError('Package ID is required', 400, 'MISSING_PACKAGE');

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: true },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const pkg = await prisma.subscriptionPackage.findUnique({ where: { id: packageId } });
  if (!pkg) throw new AppError('Package not found', 404, 'PACKAGE_NOT_FOUND');

  const startsAt = startDate ? new Date(startDate) : new Date();
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + (pkg.months || 1));

  const subscription = await prisma.subscription.create({
    data: {
      traineeId: user.traineeProfile.id,
      packageId,
      startsAt,
      endsAt,
      isActive: true,
    },
  });

  // Phase 3 — renewed subscription -> gate + dashboards + financial aggregates
  // stale. Invalidate AFTER the DB commit.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(user.traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, subscription, 'Subscription renewed');
});

// ==================== SUSPEND / RESTORE / SOFT DELETE ====================

const suspendTrainee = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: true },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  await prisma.traineeProfile.update({
    where: { id: user.traineeProfile.id },
    data: { isSuspended: true },
  });

  success(res, { userId: id, isSuspended: true }, 'Trainee suspended');
});

const restoreTrainee = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: true },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  await prisma.traineeProfile.update({
    where: { id: user.traineeProfile.id },
    data: { isSuspended: false },
  });

  success(res, { userId: id, isSuspended: false }, 'Trainee restored');
});

const softDeleteTrainee = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: { include: { gymLinks: true } } },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const deletedData = {
    userId: id,
    name: user.name,
    email: user.email,
    gymName: user.traineeProfile.gymLinks[0]?.gym?.name || null,
    deletedAt: new Date(),
    deletedBy: req.user.id,
    reason: null,
  };

  // Capture affected leaderboard scopes BEFORE the membership rows are removed.
  const affectedGymIds = user.traineeProfile.gymLinks.map((g) => g.gymId);
  const activeCoachIds = (await prisma.coachTrainee.findMany({
    where: { traineeId: user.traineeProfile.id, status: 'active' },
    select: { coachId: true },
  })).map((c) => c.coachId);

  // Fix #8: explicit soft-delete flag on the User — this is the source of truth
  // for the "deleted" state (not the absence of gym links, which falsely flags
  // never-linked trainees).
  await prisma.user.update({
    where: { id: user.id },
    data: { deletedAt: deletedData.deletedAt },
  });
  await prisma.gymTrainee.deleteMany({ where: { traineeId: user.traineeProfile.id } });
  const removedSnapshot = await require('../utils/traineeSnapshot')
    .buildTraineeSnapshot(user.traineeProfile.id);
  await prisma.coachTrainee.updateMany({
    where: { traineeId: user.traineeProfile.id, status: 'active' },
    data: {
      status: 'ended',
      endedAt: new Date(),
      endedReason: 'removed_by_owner',
      traineeSnapshot: removedSnapshot,
    },
  });
  await prisma.subscription.updateMany({
    where: { traineeId: user.traineeProfile.id, isActive: true },
    data: { isActive: false },
  });

  // Phase 2 — gym/coach membership changed -> invalidate the affected leaderboards
  try {
    await Promise.all([
      ...affectedGymIds.map((gymId) => cacheService.invalidateLeaderboard('gym', gymId)),
      ...activeCoachIds.map((coachId) => cacheService.invalidateLeaderboard('coach', coachId)),
    ]);
  } catch (cacheErr) {
    console.error('[Phase 2] leaderboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — gym links + subscriptions were removed -> the gate, dashboard V2,
  // financial aggregates and super-owner dashboard are stale (AFTER commit).
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(user.traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, { userId: id, deleted: true, ...deletedData }, 'Trainee removed from gym');
});

// ==================== RESTORE CENTER (Super Owner) ====================

const getDeletedTrainees = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query); // Fix #9 caps (50 default, 200 max)

  // Fix #8: find trainees with an explicit deletedAt flag (NOT by missing gym
  // links, which would falsely flag never-linked trainees as deleted).
  const where = {
    role: 'trainee',
    deletedAt: { not: null },
  };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [trainees, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        updatedAt: true,
        traineeProfile: {
          select: {
            id: true,
            age: true,
            goal: true,
            subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, select: { isActive: true, endsAt: true } },
            coachRelations: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, endedReason: true, endedAt: true } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  const data = trainees.map(t => ({
    userId: t.id,
    name: t.name,
    email: t.email,
    phone: t.phone,
    age: t.traineeProfile?.age,
    goal: t.traineeProfile?.goal,
    lastSubscription: t.traineeProfile?.subscriptions[0] || null,
    lastCoachEnd: t.traineeProfile?.coachRelations[0] || null,
    deletedAt: t.deletedAt || t.updatedAt, // Fix #8: use explicit flag
  }));

  success(res, data, 'Deleted trainees loaded', 200, {
    page,
    limit,
    total,
    pages: Math.ceil(total / Math.max(limit, 1)),
  });
});

const restoreDeletedTrainee = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { gymId, coachId } = req.body;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { traineeProfile: true },
  });
  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  // Fix #8: clear the explicit soft-delete flag on restore.
  await prisma.user.update({
    where: { id: user.id },
    data: { deletedAt: null },
  });

  // Validate gym existence before restoring
  if (gymId) {
    const gym = await prisma.gym.findUnique({ where: { id: gymId } });
    if (!gym) {
      throw new AppError('Gym not found', 404, 'GYM_NOT_FOUND');
    }
    await prisma.gymTrainee.create({
      data: { gymId, traineeId: user.traineeProfile.id },
    });
    // Phase 2 — membership restored -> gym leaderboard invalidated
    try {
      await cacheService.invalidateLeaderboard('gym', gymId);
    } catch (cacheErr) {
      console.error('[Phase 2] leaderboard invalidation failed:', cacheErr.message);
    }
  }

  // Restore coach relation if coach still exists and is valid
  if (coachId) {
    const coachExists = await prisma.coachProfile.findUnique({ where: { id: coachId } });
    if (coachExists) {
      await prisma.coachTrainee.create({
        data: { coachId, traineeId: user.traineeProfile.id, status: 'active' },
      });
      // Phase 2 — membership restored -> coach leaderboard invalidated
      try {
        await cacheService.invalidateLeaderboard('coach', coachId);
      } catch (cacheErr) {
        console.error('[Phase 2] leaderboard invalidation failed:', cacheErr.message);
      }
    }
  }

  success(res, { userId: id, restored: true, gymId, coachId }, 'Trainee restored');
});

// ==================== COACH PICKER ====================

const getAvailableCoaches = asyncHandler(async (req, res) => {
  const { search, specialization } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  const myGyms = await prisma.gym.findMany({
    where: req.user.role === 'super_owner' ? {} : { ownerId: req.user.id },
    select: { id: true },
  });
  const gymIds = myGyms.map(g => g.id);

  const where = {
    gymLinks: { some: { gymId: { in: gymIds } } },
  };

  if (search) {
    where.user = {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    };
  }
  if (specialization) {
    where.specialization = { contains: specialization, mode: 'insensitive' };
  }

  const [coaches, total] = await Promise.all([
    prisma.coachProfile.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        gymLinks: { where: { gymId: { in: gymIds } }, include: { gym: { select: { id: true, name: true } } } },
        certificates: { where: { status: 'approved' }, select: { id: true, name: true, issuer: true } },
      },
    }),
    prisma.coachProfile.count({ where }),
  ]);

  const data = coaches.map(c => ({
    coachId: c.id,
    userId: c.userId,
    name: c.user?.name,
    email: c.user?.email,
    phone: c.user?.phone,
    specialization: c.specialization,
    yearsOfExperience: c.yearsOfExperience,
    verifiedCoach: c.verifiedCoach,
    coachType: c.coachType,
    gymName: c.gymLinks[0]?.gym?.name || null,
    certificates: c.certificates.map(cert => ({ name: cert.name, issuer: cert.issuer })),
  }));

  success(res, data, 'Coaches loaded', 200, {
    page,
    limit,
    total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

// ==================== PACKAGE PICKER ====================

const getAvailablePackages = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const [packages, total] = await Promise.all([
    prisma.subscriptionPackage.findMany({
      where: { isActive: true },
      orderBy: { price: 'asc' },
      skip,
      take,
      select: {
        id: true,
        name: true,
        nameAr: true,
        months: true,
        price: true,
        hasCoach: true,
        description: true,
      },
    }),
    prisma.subscriptionPackage.count({ where: { isActive: true } }),
  ]);

  success(res, packages, 'Packages loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

// ==================== SUBSCRIPTION TIMELINE ====================

const getSubscriptionTimeline = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (req.user.role !== 'super_owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    const isAssociated = await prisma.gymTrainee.findFirst({
      where: { trainee: { userId: id }, gymId: { in: gymIds } },
    });
    if (!isAssociated) throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      traineeProfile: {
        include: {
          subscriptions: {
            orderBy: { createdAt: 'asc' },
            include: { package: true, paymentRequest: true },
          },
          subscriptionFreezes: { orderBy: { createdAt: 'asc' } },
          paymentRequests: { orderBy: { createdAt: 'asc' } },
          coachRelations: { orderBy: { createdAt: 'asc' } },
        },
      },
    },
  });

  if (!user || !user.traineeProfile) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }

  const profile = user.traineeProfile;
  const timeline = [];

  // Subscription created/renewed events
  profile.subscriptions.forEach(sub => {
    timeline.push({
      type: sub.isActive ? 'subscription_created' : 'subscription_expired',
      label: sub.isActive ? 'اشتراك جديد' : 'انتهاء اشتراك',
      date: sub.createdAt,
      details: sub.package?.nameAr || sub.package?.name || 'باقة',
      metadata: { packageId: sub.packageId, price: sub.package?.price },
    });
  });

  // Freeze events
  profile.subscriptionFreezes.forEach(freeze => {
    timeline.push({
      type: freeze.status === 'frozen' ? 'subscription_frozen' : 'subscription_resumed',
      label: freeze.status === 'frozen' ? 'تجميد الاشتراك' : 'إلغاء التجميد',
      date: freeze.freezeDate,
      details: freeze.reason || '',
      metadata: { freezeId: freeze.id, frozenBy: freeze.frozenBy },
    });
    if (freeze.resumeDate && freeze.status === 'resumed') {
      timeline.push({
        type: 'subscription_resumed',
        label: 'إلغاء التجميد',
        date: freeze.resumeDate,
        details: '',
        metadata: { freezeId: freeze.id },
      });
    }
  });

  // Payment events
  profile.paymentRequests.forEach(pr => {
    const statusMap = { pending: 'معلق', approved: 'مقبول', rejected: 'مرفوض' };
    timeline.push({
      type: 'payment_' + pr.status,
      label: 'دفع - ' + (statusMap[pr.status] || pr.status),
      date: pr.createdAt,
      details: pr.amount + ' ج.م',
      metadata: { paymentId: pr.id, amount: pr.amount, method: pr.paymentMethod },
    });
  });

  // Coach assignment events
  profile.coachRelations.forEach(cr => {
    timeline.push({
      type: cr.status === 'active' ? 'coach_assigned' : 'coach_ended',
      label: cr.status === 'active' ? 'تعيين مدرب' : 'إنهاء علاقة مدرب',
      date: cr.createdAt,
      details: cr.endedReason || '',
      metadata: { coachId: cr.coachId, status: cr.status },
    });
  });

  // Sort by date ascending
  timeline.sort((a, b) => new Date(a.date) - new Date(b.date));

  success(res, timeline, 'Timeline loaded');
});

module.exports = {
  getDashboardCards,
  getTraineesList,
  getTraineeProfile,
  freezeSubscription,
  unfreezeSubscription,
  assignCoach,
  renewSubscription,
  suspendTrainee,
  restoreTrainee,
  softDeleteTrainee,
  getAvailableCoaches,
  getAvailablePackages,
  getSubscriptionTimeline,
  getDeletedTrainees,
  restoreDeletedTrainee,
};
