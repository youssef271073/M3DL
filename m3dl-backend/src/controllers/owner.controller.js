const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

const getDashboard = asyncHandler(async (req, res) => {
  if (req.user.role === 'owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);

    // Phase 2 — dashboard cache (60s): m3dl:gym:{gymId}:dashboard
    const dashboardCacheKey = cacheService.keys.ownerDashboard(gymIds);
    const cachedDashboard = await cacheService.get(dashboardCacheKey);
    if (cachedDashboard) return success(res, cachedDashboard, 'Owner dashboard loaded');

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart.getTime() + 86400000);

    const [usersCount, coachesCount, traineesCount, exercisesCount, plansCount, activeSubscriptions, pendingPayments, pendingRefunds, supportTickets, totalRevenue, todayRevenue] = await Promise.all([
      prisma.user.count({
        where: {
          OR: [
            { id: req.user.id },
            { traineeProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } },
            { coachProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } }
          ]
        }
      }),
      prisma.coachProfile.count({
        where: { gymLinks: { some: { gymId: { in: gymIds } } } }
      }),
      prisma.traineeProfile.count({
        where: { gymLinks: { some: { gymId: { in: gymIds } } } }
      }),
      prisma.exercise.count(),
      prisma.plan.count({
        where: {
          createdBy: {
            OR: [
              { id: req.user.id },
              { coachProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } }
            ]
          }
        }
      }),
      prisma.subscription.count({
        where: {
          isActive: true,
          trainee: { gymLinks: { some: { gymId: { in: gymIds } } } }
        }
      }),
      prisma.paymentRequest.count({
        where: {
          status: 'pending',
          trainee: { gymLinks: { some: { gymId: { in: gymIds } } } }
        }
      }),
      prisma.refundRequest.count({
        where: {
          status: 'pending',
          trainee: { gymLinks: { some: { gymId: { in: gymIds } } } }
        }
      }),
      // Support tickets (coach requests as proxy)
      prisma.coachRequest.count({
        where: {
          status: 'pending',
          trainee: { gymLinks: { some: { gymId: { in: gymIds } } } }
        }
      }),
      // Total revenue
      prisma.financialRecord.aggregate({
        where: { gymId: { in: gymIds }, type: 'income' },
        _sum: { amount: true },
      }),
      // Today's revenue
      prisma.financialRecord.aggregate({
        where: { gymId: { in: gymIds }, type: 'income', recordedAt: { gte: todayStart, lt: todayEnd } },
        _sum: { amount: true },
      }),
    ]);

    // Get gym count
    const gymsCount = myGyms.length;

    const dashboardPayload = {
      stats: {
        usersCount,
        coachesCount,
        traineesCount,
        exercisesCount,
        plansCount,
        activeSubscriptions,
        pendingPayments,
        pendingRefunds,
        supportTickets,
        gymsCount,
        totalRevenue: totalRevenue._sum.amount || 0,
        todayRevenue: todayRevenue._sum.amount || 0,
      },
    };
    await cacheService.set(dashboardCacheKey, dashboardPayload, cacheService.DASHBOARD_TTL);

    return success(res, dashboardPayload, 'Owner dashboard loaded');
  }

  // Super owner / admin (global access)
  // Phase 2 — global dashboard cache (60s): m3dl:user:{userId}:dashboard
  const globalCacheKey = cacheService.keys.userDashboard(req.user.id);
  const cachedGlobal = await cacheService.get(globalCacheKey);
  if (cachedGlobal) return success(res, cachedGlobal, 'Owner dashboard loaded');

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 86400000);

  const [usersCount, coachesCount, traineesCount, exercisesCount, plansCount, activeSubscriptions, pendingPayments, pendingRefunds, supportTickets, gymsCount, totalRevenue, todayRevenue] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'coach' } }),
    prisma.user.count({ where: { role: 'trainee' } }),
    prisma.exercise.count(),
    prisma.plan.count(),
    prisma.subscription.count({ where: { isActive: true } }),
    prisma.paymentRequest.count({ where: { status: 'pending' } }),
    prisma.refundRequest.count({ where: { status: 'pending' } }),
    prisma.coachRequest.count({ where: { status: 'pending' } }),
    prisma.gym.count(),
    prisma.financialRecord.aggregate({
      where: { type: 'income' },
      _sum: { amount: true },
    }),
    prisma.financialRecord.aggregate({
      where: { type: 'income', recordedAt: { gte: todayStart, lt: todayEnd } },
      _sum: { amount: true },
    }),
  ]);

  // Super-owner dashboard extras: the home/charts pages read these as FLAT
  // fields (snapshot.gymsCount, snapshot.grossRevenue, ...), while the legacy
  // payload only exposed nested `stats`, so every KPI rendered as 0.
  let extras = {};
  try {
    const [ownersCount, superOwnersCount, paymentRequestsCount, expenseAggregate, storeDiscountSum, gymTraineeCount, coachPackageSubs, assignedPlans, gymsForRank] = await Promise.all([
      prisma.user.count({ where: { role: 'owner' } }),
      prisma.user.count({ where: { role: 'super_owner' } }),
      prisma.paymentRequest.count(),
      prisma.financialRecord.aggregate({ where: { type: 'expense' }, _sum: { amount: true } }),
      prisma.storeOrder.aggregate({ _sum: { couponDiscountAmount: true } }),
      prisma.gymTrainee.count(),
      prisma.subscription.count({ where: { isActive: true, package: { hasCoach: true } } }),
      prisma.assignedPlan.groupBy({
        by: ['planId'],
        _count: { _all: true },
        orderBy: { _count: { planId: 'desc' } },
        take: 5,
      }),
      prisma.gym.findMany({ select: { id: true, name: true, _count: { select: { trainees: true } } } }),
    ]);

    const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const monthlyGrowth = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const count = await prisma.user.count({ where: { createdAt: { gte: start, lt: end } } });
      monthlyGrowth.push({ label: monthNames[start.getMonth()], month: start.getMonth() + 1, count });
    }

    const planIds = assignedPlans.map((p) => p.planId);
    const planRows = planIds.length
      ? await prisma.plan.findMany({ where: { id: { in: planIds } }, select: { id: true, title: true } })
      : [];
    const planTitle = new Map(planRows.map((p) => [p.id, p.title]));

    const pkgCounts = await prisma.paymentRequest.groupBy({
      by: ['packageId'],
      _count: { _all: true },
      orderBy: { _count: { packageId: 'desc' } },
      take: 5,
    });
    const pkgIds = pkgCounts.map((p) => p.packageId);
    const pkgRows = pkgIds.length
      ? await prisma.subscriptionPackage.findMany({ where: { id: { in: pkgIds } }, select: { id: true, name: true } })
      : [];
    const pkgName = new Map(pkgRows.map((p) => [p.id, p.name]));

    const gross = totalRevenue._sum.amount || 0;
    const expenses = expenseAggregate._sum.amount || 0;

    extras = {
      usersCount,
      coachesCount,
      traineesCount,
      exercisesCount,
      plansCount,
      activeSubscriptions,
      pendingPayments,
      pendingRefunds,
      supportTickets,
      gymsCount,
      totalRevenue: gross,
      todayRevenue: todayRevenue._sum.amount || 0,
      ownersCount,
      superOwnersCount,
      paymentRequestsCount,
      grossRevenue: gross,
      netRevenue: gross - expenses,
      discountsTotal: storeDiscountSum._sum.couponDiscountAmount || 0,
      partnerGymTrainees: gymTraineeCount,
      smartSoloTrainees: Math.max(0, traineesCount - gymTraineeCount),
      coachPackageTrainees: coachPackageSubs,
      monthlyGrowth,
      topPlans: assignedPlans.map((p) => ({
        id: p.planId,
        name: planTitle.get(p.planId) || 'خطة',
        count: p._count?._all || 0,
      })),
      topPackages: pkgCounts.map((p) => ({
        id: p.packageId,
        name: pkgName.get(p.packageId) || 'باقة',
        count: p._count?._all || 0,
      })),
      topGyms: gymsForRank
        .map((g) => ({ id: g.id, name: g.name, count: g._count.trainees || 0 }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
    };
  } catch (extraErr) {
    console.error('[owner dashboard] super-owner extras failed:', extraErr.message);
  }

  const globalPayload = {
    stats: {
      usersCount,
      coachesCount,
      traineesCount,
      exercisesCount,
      plansCount,
      activeSubscriptions,
      pendingPayments,
      pendingRefunds,
      supportTickets,
      gymsCount,
      totalRevenue: totalRevenue._sum.amount || 0,
      todayRevenue: todayRevenue._sum.amount || 0,
    },
    ...extras,
  };
  await cacheService.set(globalCacheKey, globalPayload, cacheService.DASHBOARD_TTL);

  success(res, globalPayload, 'Owner dashboard loaded');
});

const getUsers = asyncHandler(async (req, res) => {
  // MED-2: read req.roleFilter (set by withRole helper) with fallback to req.query.role
  const role = req.roleFilter || req.query.role;
  const where = {};
  if (role) where.role = role;

  if (req.user.role === 'owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    where.AND = [
      where.AND || {},
      {
        OR: [
          { id: req.user.id },
          { traineeProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } },
          { coachProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } }
        ]
      }
    ];
  }

  const { page, limit, skip, take } = parsePagination(req.query);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        lastLoginAt: true,
        createdAt: true,
        coachProfile: {
          select: { id: true, createdAt: true },
        },
        traineeProfile: {
          select: { id: true, age: true, weightKg: true, goal: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  success(res, users, 'Users loaded', 200, {
    page,
    limit,
    total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

const getUserDetails = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      coachProfile: {
        include: {
          gymLinks: true,
          coachRelations: {
            where: { status: 'active' },
            include: {
              trainee: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
        },
      },
      traineeProfile: {
        include: {
          gymLinks: true,
          coachRelations: {
            where: { status: 'active' },
            include: {
              coach: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { package: true },
          },
          assignedPlans: {
            where: { isActive: true },
            include: { plan: true },
          },
        },
      },
    },
  });

  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  if (req.user.role === 'owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);

    const isMyTrainee = user.traineeProfile?.gymLinks?.some(link => gymIds.includes(link.gymId));
    const isMyCoach = user.coachProfile?.gymLinks?.some(link => gymIds.includes(link.gymId));
    const isMe = user.id === req.user.id;

    if (!isMyTrainee && !isMyCoach && !isMe) {
      throw new AppError('Access denied', 403, 'ACCESS_DENIED');
    }
  }

  success(res, user, 'User details loaded');
});

const getPendingPayments = asyncHandler(async (req, res) => {
  const where = { status: 'pending' };
  if (req.user.role === 'owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    where.trainee = {
      gymLinks: {
        some: {
          gymId: { in: gymIds }
        }
      }
    };
  }

  const { page, limit, skip, take } = parsePagination(req.query);

  const [requests, total] = await Promise.all([
    prisma.paymentRequest.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        trainee: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        package: true,
      },
    }),
    prisma.paymentRequest.count({ where }),
  ]);

  success(res, requests, 'Pending payments loaded', 200, {
    page,
    limit,
    total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

module.exports = { getDashboard, getUsers, getUserDetails, getPendingPayments };