const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

// ==================== DASHBOARD KPIS ====================

const getDashboardKpis = asyncHandler(async (req, res) => {
  // Phase 4 — deterministic global super-owner aggregate. invalidateSuperDashboardV2
  // (gym create/suspend/reactivate, owner create/remove, coach/trainee writes)
  // clears this key together with the super-owner Dashboard V2 key.
  const payload = await cacheService.getOrSet(
    cacheService.keys.superDashboardKpis(),
    async () => {
      const [
        totalGyms, activeGyms, suspendedGyms,
        totalRevenue, totalCoaches, totalTrainees,
        volunteerCoaches, gymCoaches,
      ] = await Promise.all([
        prisma.gym.count(),
        prisma.gym.count({ where: { isActive: true } }),
        prisma.gym.count({ where: { isActive: false } }),
        prisma.financialRecord.aggregate({ where: { type: 'income' }, _sum: { amount: true } }),
        prisma.user.count({ where: { role: 'coach' } }),
        prisma.user.count({ where: { role: 'trainee' } }),
        prisma.coachProfile.count({ where: { gymLinks: { none: {} } } }),
        prisma.coachProfile.count({ where: { gymLinks: { some: {} } } }),
      ]);

      return {
        kpis: {
          totalGyms, activeGyms, suspendedGyms, pendingGyms: 0,
          totalRevenue: totalRevenue._sum.amount || 0,
          totalCoaches, volunteerCoaches, gymCoaches, totalTrainees,
        },
      };
    },
    cacheService.SUPER_DASHBOARD_KPIS_TTL
  );

  success(res, payload, 'Dashboard KPIs loaded');
});

// ==================== GYM LIST ====================

const getGymsList = asyncHandler(async (req, res) => {
  const {
    search, status, city, governorate, owner,
    dateFrom, dateTo, revenueMin, revenueMax,
    coachesMin, coachesMax, traineesMin, traineesMax,
    sortBy = 'createdAt', sortOrder = 'desc',
  } = req.query;

  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { owner: { name: { contains: search, mode: 'insensitive' } } },
      { owner: { email: { contains: search, mode: 'insensitive' } } },
      { phone: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (status === 'active') where.isActive = true;
  else if (status === 'inactive') where.isActive = false;
  if (city) where.city = { contains: city, mode: 'insensitive' };
  if (governorate) where.governorate = { contains: governorate, mode: 'insensitive' };
  if (owner) where.owner = { name: { contains: owner, mode: 'insensitive' } };
  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) where.createdAt.gte = new Date(dateFrom);
    if (dateTo) where.createdAt.lte = new Date(dateTo);
  }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };

  const [gyms, total] = await Promise.all([
    prisma.gym.findMany({
      where, skip, take, orderBy,
      select: {
        id: true, name: true, code: true, address: true, phone: true,
        logoUrl: true, city: true, governorate: true, websiteVisible: true,
        isActive: true, createdAt: true,
        owner: { select: { id: true, name: true, email: true, phone: true } },
        _count: { select: { coaches: true, trainees: true } },
        financialRecords: { where: { type: 'income' }, select: { amount: true } },
      },
    }),
    prisma.gym.count({ where }),
  ]);

  let data = gyms.map(g => ({
    id: g.id, name: g.name, code: g.code, address: g.address, phone: g.phone,
    logoUrl: g.logoUrl, city: g.city, governorate: g.governorate,
    websiteVisible: g.websiteVisible, isActive: g.isActive, createdAt: g.createdAt,
    owner: g.owner,
    coachCount: g._count.coaches, traineeCount: g._count.trainees,
    revenue: g.financialRecords.reduce((sum, r) => sum + (r.amount || 0), 0),
  }));

  if (revenueMin) data = data.filter(g => g.revenue >= parseFloat(revenueMin));
  if (revenueMax) data = data.filter(g => g.revenue <= parseFloat(revenueMax));
  if (coachesMin) data = data.filter(g => g.coachCount >= parseInt(coachesMin));
  if (coachesMax) data = data.filter(g => g.coachCount <= parseInt(coachesMax));
  if (traineesMin) data = data.filter(g => g.traineeCount >= parseInt(traineesMin));
  if (traineesMax) data = data.filter(g => g.traineeCount <= parseInt(traineesMax));

  if (sortBy === 'revenue') data.sort((a, b) => sortOrder === 'asc' ? a.revenue - b.revenue : b.revenue - a.revenue);
  else if (sortBy === 'trainees') data.sort((a, b) => sortOrder === 'asc' ? a.traineeCount - b.traineeCount : b.traineeCount - a.traineeCount);
  else if (sortBy === 'coaches') data.sort((a, b) => sortOrder === 'asc' ? a.coachCount - b.coachCount : b.coachCount - a.coachCount);

  success(res, data, 'Gyms loaded', 200, {
    page, limit, total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

// ==================== GYM PROFILE — OVERVIEW TAB ====================

const getGymProfileOverview = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const gym = await prisma.gym.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, createdAt: true, lastLoginAt: true } },
      branches: { where: { isActive: true }, select: { id: true, name: true, address: true, phone: true } },
      _count: { select: { coaches: true, trainees: true, branches: true } },
    },
  });

  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const [totalIncome, totalExpense] = await Promise.all([
    prisma.financialRecord.aggregate({ where: { gymId: id, type: 'income' }, _sum: { amount: true } }),
    prisma.financialRecord.aggregate({ where: { gymId: id, type: 'expense' }, _sum: { amount: true } }),
  ]);

  const totalRevenue = totalIncome._sum.amount || 0;
  const totalExpenses = totalExpense._sum.amount || 0;
  const netProfit = totalRevenue - totalExpenses;
  const activePackages = await prisma.subscriptionPackage.count({ where: { isActive: true } });

  const traineeIds = (await prisma.gymTrainee.findMany({ where: { gymId: id }, select: { traineeId: true } })).map(t => t.traineeId);
  const now = new Date();
  const [activeTrainees, frozenTrainees, suspendedTrainees] = await Promise.all([
    traineeIds.length ? prisma.traineeProfile.count({ where: { id: { in: traineeIds }, isSuspended: false, subscriptions: { some: { isActive: true, endsAt: { gte: now } } } } }) : 0,
    traineeIds.length ? prisma.subscriptionFreeze.count({ where: { traineeId: { in: traineeIds }, status: 'frozen' } }) : 0,
    traineeIds.length ? prisma.traineeProfile.count({ where: { id: { in: traineeIds }, isSuspended: true } }) : 0,
  ]);

  const coachIds = (await prisma.gymCoach.findMany({ where: { gymId: id }, select: { coachId: true } })).map(c => c.coachId);
  const [volunteerCoaches, gymCoaches] = coachIds.length
    ? await Promise.all([
        prisma.coachProfile.count({ where: { id: { in: coachIds }, gymLinks: { none: {} } } }),
        prisma.coachProfile.count({ where: { id: { in: coachIds }, gymLinks: { some: {} } } }),
      ])
    : [0, 0];

  success(res, {
    id: gym.id, name: gym.name, code: gym.code, address: gym.address,
    phone: gym.phone, city: gym.city, governorate: gym.governorate,
    websiteVisible: gym.websiteVisible, isActive: gym.isActive,
    createdAt: gym.createdAt, owner: gym.owner,
    revenue: totalRevenue, expenses: totalExpenses, netProfit,
    coachesCount: gym._count.coaches, traineesCount: gym._count.trainees,
    branchesCount: gym._count.branches, activePackages,
    branches: gym.branches,
    traineeStats: {
      active: activeTrainees, frozen: frozenTrainees,
      suspended: suspendedTrainees,
      expired: Math.max(0, gym._count.trainees - activeTrainees - frozenTrainees - suspendedTrainees),
    },
    coachStats: { volunteer: volunteerCoaches, gym: gymCoaches },
  }, 'Overview loaded');
});

// ==================== GYM PROFILE — COACHES TAB ====================

const getGymProfileCoaches = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);

  const gym = await prisma.gym.findUnique({ where: { id }, select: { id: true } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const [coachLinks, total] = await Promise.all([
    prisma.gymCoach.findMany({
      where: { gymId: id },
      skip, take,
      include: {
        coach: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true, lastLoginAt: true } },
            certificates: { where: { status: 'approved' }, select: { id: true, name: true, issuer: true } },
            _count: { select: { coachRelations: { where: { status: 'active' } } } },
          },
        },
        gym: { select: { id: true, name: true } },
      },
    }),
    prisma.gymCoach.count({ where: { gymId: id } }),
  ]);

  const coachTypeMap = {
    volunteer: 'متطوع',
    gym_coach: 'مدرب صالة',
    freelance: 'مستقل',
  };

  const data = coachLinks.map(({ coach, gym: linkGym }) => ({
    id: coach.id, userId: coach.userId,
    name: coach.user?.name, email: coach.user?.email,
    avatarUrl: coach.user?.avatarUrl,
    specialization: coach.specialization,
    yearsOfExperience: coach.yearsOfExperience,
    verifiedCoach: coach.verifiedCoach,
    coachSource: coachTypeMap[coach.coachType] || coach.coachType || '--',
    coachType: coach.coachType,
    status: coach.verifiedCoach ? 'verified' : 'pending',
    currentGym: linkGym?.name,
    certificates: coach.certificates.map(c => ({ name: c.name, issuer: c.issuer })),
    certificatesCount: coach.certificates.length,
    assignedTrainees: coach._count?.coachRelations || 0,
    lastActivity: coach.user?.lastLoginAt,
  }));

  success(res, data, 'Coaches loaded', 200, {
    page, limit, total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

// ==================== GYM PROFILE — TRAINEES TAB ====================

const getGymProfileTrainees = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);

  const gym = await prisma.gym.findUnique({ where: { id }, select: { id: true } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const [traineeLinks, total] = await Promise.all([
    prisma.gymTrainee.findMany({
      where: { gymId: id },
      skip, take, orderBy: { createdAt: 'desc' },
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true, lastLoginAt: true } },
            subscriptions: { where: { isActive: true }, select: { id: true, endsAt: true, package: { select: { name: true, nameAr: true } } }, orderBy: { createdAt: 'desc' }, take: 1 },
            coachRelations: { where: { status: 'active' }, select: { coach: { select: { id: true, user: { select: { name: true } } } } }, take: 1 },
            subscriptionFreezes: { where: { status: 'frozen' }, select: { id: true }, take: 1 },
          },
        },
      },
    }),
    prisma.gymTrainee.count({ where: { gymId: id } }),
  ]);

  const now = new Date();
  const data = traineeLinks.map(({ trainee, createdAt }) => {
    const activeSub = trainee.subscriptions?.[0] || null;
    const activeCoach = trainee.coachRelations?.[0]?.coach || null;
    const isFrozen = trainee.subscriptionFreezes?.length > 0;
    let status = 'no_subscription';
    if (trainee.isSuspended) status = 'suspended';
    else if (isFrozen) status = 'frozen';
    else if (activeSub && activeSub.isActive && new Date(activeSub.endsAt) >= now) status = 'active';
    else if (activeSub && !activeSub.isActive) status = 'expired';

    return {
      id: trainee.id, userId: trainee.userId,
      name: trainee.user?.name, email: trainee.user?.email,
      avatarUrl: trainee.user?.avatarUrl,
      age: trainee.age, goal: trainee.goal,
      isSuspended: trainee.isSuspended,
      status,
      subscriptionEndsAt: activeSub?.endsAt,
      packageName: activeSub?.package?.nameAr || activeSub?.package?.name,
      coachName: activeCoach?.user?.name,
      joinedAt: createdAt,
      createdAt: trainee.user?.createdAt,
      lastLoginAt: trainee.user?.lastLoginAt,
    };
  });

  success(res, data, 'Trainees loaded', 200, {
    page, limit, total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

// ==================== GYM PROFILE — FINANCIAL TAB ====================

const getGymProfileFinancial = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);

  const gym = await prisma.gym.findUnique({ where: { id }, select: { id: true } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const [totalIncome, totalExpense, records, recordsTotal, pendingPayments, refunds] = await Promise.all([
    prisma.financialRecord.aggregate({ where: { gymId: id, type: 'income' }, _sum: { amount: true } }),
    prisma.financialRecord.aggregate({ where: { gymId: id, type: 'expense' }, _sum: { amount: true } }),
    prisma.financialRecord.findMany({ where: { gymId: id }, skip, take, orderBy: { recordedAt: 'desc' } }),
    prisma.financialRecord.count({ where: { gymId: id } }),
    prisma.paymentRequest.count({ where: { trainee: { gymLinks: { some: { gymId: id } } }, status: 'pending' } }),
    prisma.refundRequest.count({ where: { trainee: { gymLinks: { some: { gymId: id } } } } }),
  ]);

  const totalRevenue = totalIncome._sum.amount || 0;
  const totalExpenses = totalExpense._sum.amount || 0;
  const netProfit = totalRevenue - totalExpenses;

  // Monthly revenue
  const allIncome = await prisma.financialRecord.findMany({
    where: { gymId: id, type: 'income' },
    select: { amount: true, recordedAt: true },
    orderBy: { recordedAt: 'asc' },
  });
  const monthlyMap = {};
  allIncome.forEach(r => {
    const key = r.recordedAt.getFullYear() + '-' + String(r.recordedAt.getMonth() + 1).padStart(2, '0');
    monthlyMap[key] = (monthlyMap[key] || 0) + (r.amount || 0);
  });
  const monthlyRevenue = Object.entries(monthlyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({ month, amount }));

  success(res, {
    totalRevenue, totalExpenses, netProfit,
    pendingPayments, refunds,
    monthlyRevenue, lifetimeRevenue: totalRevenue,
    records: records.map(r => ({
      id: r.id, type: r.type, amount: r.amount,
      category: r.category, description: r.description,
      reference: r.reference, recordedAt: r.recordedAt,
    })),
  }, 'Financial tab loaded', 200, {
    page, limit,
    total: recordsTotal, hasMore: page * take < recordsTotal, pages: Math.ceil(recordsTotal / take),
  });
});

// ==================== GYM PROFILE — ACTIVITY TAB ====================

const getGymProfileActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);

  const gym = await prisma.gym.findUnique({ where: { id }, select: { id: true, createdAt: true } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      where: { gymId: id },
      skip, take, orderBy: { createdAt: 'desc' },
    }),
    prisma.activityLog.count({ where: { gymId: id } }),
  ]);

  const timeline = logs.map(a => ({
    id: a.id, action: a.action, details: a.details, createdAt: a.createdAt,
  }));

  // Include gym creation event only on page 1
  if (page === 1) {
    timeline.unshift({
      id: 'created', action: 'Gym Created',
      details: 'تم إنشاء الصالة', createdAt: gym.createdAt,
    });
  }

  success(res, timeline, 'Activity loaded', 200, {
    page, limit, total: total + 1, hasMore: page * take < total + 1,
    pages: Math.ceil((total + 1) / take),
  });
});

// ==================== OWNER DETAILS ====================

const getGymOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const gym = await prisma.gym.findUnique({
    where: { id },
    include: { owner: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, ownerApproved: true, ownerApprovedAt: true, createdAt: true, lastLoginAt: true } } },
  });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const ownerId = gym.owner.id;
  const [totalGyms, totalCoaches, totalTrainees, totalRevenue] = await Promise.all([
    prisma.gym.count({ where: { ownerId } }),
    prisma.gymCoach.count({ where: { gym: { ownerId } } }),
    prisma.gymTrainee.count({ where: { gym: { ownerId } } }),
    prisma.financialRecord.aggregate({ where: { gym: { ownerId }, type: 'income' }, _sum: { amount: true } }),
  ]);

  success(res, { ...gym.owner, totalGyms, totalCoaches, totalTrainees, totalRevenue: totalRevenue._sum.amount || 0 }, 'Owner loaded');
});

// ==================== SUSPEND / REACTIVATE ====================

const suspendGym = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const gym = await prisma.gym.findUnique({ where: { id } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');
  if (!gym.isActive) throw new AppError('Already suspended', 400, 'ALREADY_SUSPENDED');
  await prisma.gym.update({ where: { id }, data: { isActive: false } });

  // Phase 4 — super-owner aggregates + public gym catalog are stale (AFTER commit).
  try {
    await cacheService.invalidateSuperDashboardV2();
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] super dashboard/gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, { gymId: id, isActive: false }, 'Gym suspended');
});

const reactivateGym = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const gym = await prisma.gym.findUnique({ where: { id } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');
  if (gym.isActive) throw new AppError('Already active', 400, 'ALREADY_ACTIVE');
  await prisma.gym.update({ where: { id }, data: { isActive: true } });

  // Phase 4 — super-owner aggregates + public gym catalog are stale (AFTER commit).
  try {
    await cacheService.invalidateSuperDashboardV2();
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] super dashboard/gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, { gymId: id, isActive: true }, 'Gym reactivated');
});

// ==================== BULK ACTIONS ====================

const bulkSuspendGyms = asyncHandler(async (req, res) => {
  const { ids } = req.body;
  if (!ids || !Array.isArray(ids) || ids.length === 0) throw new AppError('Gym IDs array required', 400, 'VALIDATION_ERROR');
  await prisma.gym.updateMany({ where: { id: { in: ids }, isActive: true }, data: { isActive: false } });

  // Phase 4 — aggregates + public catalog stale (AFTER commit).
  try {
    await cacheService.invalidateSuperDashboardV2();
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] super dashboard/gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, { count: ids.length }, 'Gyms suspended');
});

const bulkReactivateGyms = asyncHandler(async (req, res) => {
  const { ids } = req.body;
  if (!ids || !Array.isArray(ids) || ids.length === 0) throw new AppError('Gym IDs array required', 400, 'VALIDATION_ERROR');
  await prisma.gym.updateMany({ where: { id: { in: ids }, isActive: false }, data: { isActive: true } });

  // Phase 4 — aggregates + public catalog stale (AFTER commit).
  try {
    await cacheService.invalidateSuperDashboardV2();
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] super dashboard/gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, { count: ids.length }, 'Gyms reactivated');
});

// ==================== WEBSITE VISIBILITY ====================

const toggleWebsiteVisibility = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const gym = await prisma.gym.findUnique({ where: { id } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');
  const updated = await prisma.gym.update({ where: { id }, data: { websiteVisible: !gym.websiteVisible } });
  success(res, { gymId: id, websiteVisible: updated.websiteVisible }, 'Visibility toggled');
});

// ==================== FILTER OPTIONS ====================

const getFilterOptions = asyncHandler(async (req, res) => {
  // Phase 4 — near-static super-owner filter lists (city/governorate), derived
  // from public-ish gym metadata. Invalidate via the public gym-catalog domain.
  const payload = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('gyms', 'filters'),
    async () => {
      const [cities, governorates] = await Promise.all([
        prisma.gym.findMany({ where: { city: { not: null } }, distinct: ['city'], select: { city: true } }),
        prisma.gym.findMany({ where: { governorate: { not: null } }, distinct: ['governorate'], select: { governorate: true } }),
      ]);
      return {
        cities: cities.map(c => c.city).filter(Boolean),
        governorates: governorates.map(g => g.governorate).filter(Boolean),
      };
    },
    cacheService.GYM_CATALOG_TTL
  );

  success(res, payload, 'Filter options loaded');
});

module.exports = {
  getDashboardKpis,
  getGymsList,
  getGymProfileOverview,
  getGymProfileCoaches,
  getGymProfileTrainees,
  getGymProfileFinancial,
  getGymProfileActivity,
  getGymOwner,
  suspendGym,
  reactivateGym,
  bulkSuspendGyms,
  bulkReactivateGyms,
  toggleWebsiteVisibility,
  getFilterOptions,
};