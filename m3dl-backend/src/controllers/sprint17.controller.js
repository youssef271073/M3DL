const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

// ==================== OWNER DASHBOARD V2 ====================

/**
 * Phase 3 — build the owner dashboard V2 PAYLOAD ONLY (no response envelope).
 * Contained entirely in the DB factory of getOrSet, so it executes once per
 * cache miss and the cached value is a pure JSON-safe aggregate (no Prisma
 * records, no Date objects, no authorization decisions).
 */
async function buildOwnerDashboardV2Payload(gymIds) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    totalRevenue, totalExpenses, activeMembers, expiringSubscriptions,
    pendingPayments, pendingCoachRequests, newMembersThisMonth,
    revenueTrend, membershipGrowth, paymentDistribution,
  ] = await Promise.all([
    prisma.financialRecord.aggregate({ where: { gymId: { in: gymIds }, type: 'income' }, _sum: { amount: true } }),
    prisma.financialRecord.aggregate({ where: { gymId: { in: gymIds }, type: 'expense' }, _sum: { amount: true } }),
    prisma.traineeProfile.count({ where: { gymLinks: { some: { gymId: { in: gymIds } } }, subscriptions: { some: { isActive: true, endsAt: { gte: now } } } } }),
    prisma.subscription.count({ where: { isActive: true, endsAt: { gte: now, lte: thirtyDaysFromNow }, trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
    prisma.paymentRequest.count({ where: { status: 'pending', trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
    prisma.coachRequest.count({ where: { status: 'pending', trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
    prisma.gymTrainee.count({ where: { gymId: { in: gymIds }, createdAt: { gte: startOfMonth, lt: startOfNextMonth } } }),
    getRevenueTrend(gymIds, 6),
    getMembershipGrowth(gymIds, 6),
    getPaymentDistribution(gymIds),
  ]);

  const revenue = totalRevenue._sum.amount || 0;
  const expenses = totalExpenses._sum.amount || 0;

  return {
    kpi: {
      totalRevenue: revenue, totalExpenses: expenses, netProfit: revenue - expenses,
      activeMembers, expiringSubscriptions, pendingPayments, pendingCoachRequests, newMembersThisMonth,
    },
    charts: { revenueTrend, membershipGrowth, paymentDistribution },
  };
}

const getOwnerDashboardV2 = asyncHandler(async (req, res) => {
  // Authorization (authMiddleware + requireApprovedOwner + allowRoles) has already
  // run. Scope resolution below MUST stay before any cache read: the cache key is
  // derived ONLY from these authorized gym ids.
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);

  const payload = await cacheService.getOrSet(
    cacheService.keys.dashboardV2(gymIds),
    () => buildOwnerDashboardV2Payload(gymIds),
    cacheService.DASHBOARD_V2_TTL
  );

  success(res, payload, 'Owner dashboard V2 loaded');
});

// ==================== SUPER OWNER DASHBOARD V2 ====================

/**
 * Phase 3 — build the super-owner dashboard V2 payload (global scope). Single
 * global key `m3dl:super:dashboardV2`; only super_owner can reach this endpoint
 * (authorization middleware runs before any cache read).
 */
async function buildSuperOwnerDashboardV2Payload() {
  const [
    totalRevenue, totalExpenses, totalGyms, totalTrainees, totalCoaches, totalOwners,
    traineeSubscriptionRevenue, coachSubscriptionRevenue,
    platformRevenueChart, monthlyGrowthChart, gymGrowthChart, userGrowthChart,
  ] = await Promise.all([
    prisma.financialRecord.aggregate({ where: { type: 'income' }, _sum: { amount: true } }),
    prisma.financialRecord.aggregate({ where: { type: 'expense' }, _sum: { amount: true } }),
    prisma.gym.count(),
    prisma.user.count({ where: { role: 'trainee' } }),
    prisma.user.count({ where: { role: 'coach' } }),
    prisma.user.count({ where: { role: 'owner' } }),
    getTraineeSubscriptionRevenue(),
    getCoachSubscriptionRevenue(),
    getPlatformRevenueChart(12),
    getMonthlyGrowth(12),
    getGymGrowth(12),
    getUserGrowth(12),
  ]);

  const revenue = totalRevenue._sum.amount || 0;
  const expenses = totalExpenses._sum.amount || 0;

  return {
    kpi: {
      platformRevenue: revenue - expenses, totalGymRevenue: revenue,
      traineeSubscriptionRevenue, coachSubscriptionRevenue,
      totalGyms, totalTrainees, totalCoaches, totalOwners,
    },
    charts: { platformRevenue: platformRevenueChart, monthlyGrowth: monthlyGrowthChart, gymGrowth: gymGrowthChart, userGrowth: userGrowthChart },
  };
}

const getSuperOwnerDashboardV2 = asyncHandler(async (req, res) => {
  const payload = await cacheService.getOrSet(
    cacheService.keys.superDashboardV2(),
    () => buildSuperOwnerDashboardV2Payload(),
    cacheService.DASHBOARD_V2_TTL
  );

  success(res, payload, 'Super owner dashboard V2 loaded');
});

// ==================== GLOBAL DRILL-DOWN ENDPOINTS (Sprint 17.0) ====================

const getGlobalTrainees = asyncHandler(async (req, res) => {
  const { search, phone, email, gender, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { role: 'trainee' };
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }]; }
  if (phone) where.phone = { contains: phone, mode: 'insensitive' };
  if (email) where.email = { contains: email, mode: 'insensitive' };
  if (gender) where.gender = gender;

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };
  else if (sortBy === 'lastLoginAt') orderBy = { lastLoginAt: sortOrder };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where, skip, take, orderBy,
      select: {
        id: true, name: true, email: true, phone: true, gender: true, lastLoginAt: true, createdAt: true,
        traineeProfile: {
          select: {
            id: true, age: true, weightKg: true, goal: true,
            gymLinks: { select: { gym: { select: { id: true, name: true } } } },
            subscriptions: { where: { isActive: true }, select: { id: true, package: { select: { id: true, name: true, nameAr: true } }, endsAt: true, isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);
  success(res, users, 'Global trainees loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getGlobalCoaches = asyncHandler(async (req, res) => {
  const { search, specialization, gender, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { role: 'coach' };
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }]; }
  if (gender) where.gender = gender;
  if (specialization) { where.coachProfile = { specialization: { contains: specialization, mode: 'insensitive' } }; }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };
  else if (sortBy === 'lastLoginAt') orderBy = { lastLoginAt: sortOrder };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where, skip, take, orderBy,
      select: {
        id: true, name: true, email: true, phone: true, gender: true, lastLoginAt: true, createdAt: true,
        coachProfile: { select: { id: true, specialization: true, yearsOfExperience: true, verifiedCoach: true, gymLinks: { select: { gym: { select: { id: true, name: true } } } } } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  success(res, users, 'Global coaches loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getGlobalOwners = asyncHandler(async (req, res) => {
  const { search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { role: 'owner' };
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }, { phone: { contains: search, mode: 'insensitive' } }]; }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };
  else if (sortBy === 'email') orderBy = { email: sortOrder };

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, skip, take, orderBy, select: { id: true, name: true, email: true, phone: true, lastLoginAt: true, createdAt: true, gyms: { select: { id: true, name: true } } } }),
    prisma.user.count({ where }),
  ]);
  success(res, users, 'Global owners loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getGlobalGyms = asyncHandler(async (req, res) => {
  const { search, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {};
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { address: { contains: search, mode: 'insensitive' } }, { code: { contains: search, mode: 'insensitive' } }]; }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };

  const [gyms, total] = await Promise.all([
    prisma.gym.findMany({ where, skip, take, orderBy, select: { id: true, name: true, code: true, address: true, phone: true, isActive: true, createdAt: true, owner: { select: { id: true, name: true } }, _count: { select: { coaches: true, trainees: true } } } }),
    prisma.gym.count({ where }),
  ]);
  success(res, gyms, 'Global gyms loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

// ==================== CHART DATA HELPERS ====================

async function getRevenueTrend(gymIds, months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const income = await prisma.financialRecord.aggregate({ where: { gymId: { in: gymIds }, type: 'income', recordedAt: { gte: start, lt: end } }, _sum: { amount: true } });
    const expense = await prisma.financialRecord.aggregate({ where: { gymId: { in: gymIds }, type: 'expense', recordedAt: { gte: start, lt: end } }, _sum: { amount: true } });
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), income: income._sum.amount || 0, expense: expense._sum.amount || 0, profit: (income._sum.amount || 0) - (expense._sum.amount || 0) });
  }
  return results;
}

async function getMembershipGrowth(gymIds, months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const count = await prisma.gymTrainee.count({ where: { gymId: { in: gymIds }, createdAt: { gte: start, lt: end } } });
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), count });
  }
  return results;
}

async function getPaymentDistribution(gymIds) {
  const [approved, pending, rejected] = await Promise.all([
    prisma.paymentRequest.count({ where: { status: 'approved', trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
    prisma.paymentRequest.count({ where: { status: 'pending', trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
    prisma.paymentRequest.count({ where: { status: 'rejected', trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } } }),
  ]);
  return { approved, pending, rejected, labels: ['مقبول', 'معلق', 'مرفوض'] };
}

async function getTraineeSubscriptionRevenue() {
  const payments = await prisma.paymentRequest.findMany({ where: { status: 'approved' }, select: { amount: true } });
  return payments.reduce((sum, p) => sum + (p.amount || 0), 0);
}

async function getCoachSubscriptionRevenue() {
  const coachPkgs = await prisma.subscriptionPackage.findMany({ where: { hasCoach: true }, select: { id: true } });
  const ids = coachPkgs.map(p => p.id);
  const payments = await prisma.paymentRequest.findMany({ where: { status: 'approved', packageId: { in: ids } }, select: { amount: true } });
  return payments.reduce((sum, p) => sum + (p.amount || 0), 0);
}

async function getPlatformRevenueChart(months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const income = await prisma.financialRecord.aggregate({ where: { type: 'income', recordedAt: { gte: start, lt: end } }, _sum: { amount: true } });
    const expense = await prisma.financialRecord.aggregate({ where: { type: 'expense', recordedAt: { gte: start, lt: end } }, _sum: { amount: true } });
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), income: income._sum.amount || 0, expense: expense._sum.amount || 0, profit: (income._sum.amount || 0) - (expense._sum.amount || 0) });
  }
  return results;
}

async function getMonthlyGrowth(months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const count = await prisma.user.count({ where: { role: 'trainee', createdAt: { gte: start, lt: end } } });
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), count });
  }
  return results;
}

async function getGymGrowth(months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const count = await prisma.gym.count({ where: { createdAt: { gte: start, lt: end } } });
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), count });
  }
  return results;
}

async function getUserGrowth(months) {
  const results = []; const now = new Date();
  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const [trainees, coaches, owners] = await Promise.all([
      prisma.user.count({ where: { role: 'trainee', createdAt: { gte: start, lt: end } } }),
      prisma.user.count({ where: { role: 'coach', createdAt: { gte: start, lt: end } } }),
      prisma.user.count({ where: { role: 'owner', createdAt: { gte: start, lt: end } } }),
    ]);
    results.push({ month: monthNames[start.getMonth()], label: start.getMonth() + 1 + '/' + start.getFullYear(), trainees, coaches, owners, total: trainees + coaches + owners });
  }
  return results;
}

// ==================== OWNER DRILL-DOWN ENDPOINTS (Sprint 17.1) ====================

const getOwnerFinancialTransactions = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);
  const { dateFrom, dateTo, type, search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { gymId: { in: gymIds } };
  if (type) where.type = type;
  if (dateFrom || dateTo) { where.recordedAt = {}; if (dateFrom) where.recordedAt.gte = new Date(dateFrom); if (dateTo) where.recordedAt.lte = new Date(dateTo); }
  const [records, total] = await Promise.all([
    prisma.financialRecord.findMany({ where, skip, take, orderBy: { recordedAt: 'desc' }, include: { gym: { select: { id: true, name: true } }, createdBy: { select: { id: true, name: true } } } }),
    prisma.financialRecord.count({ where }),
  ]);
  success(res, records, 'Financial transactions loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getOwnerExpenses = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);
  const { dateFrom, dateTo, category, search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { gymId: { in: gymIds }, type: 'expense' };
  if (category) where.category = category;
  if (dateFrom || dateTo) { where.recordedAt = {}; if (dateFrom) where.recordedAt.gte = new Date(dateFrom); if (dateTo) where.recordedAt.lte = new Date(dateTo); }
  const [records, total] = await Promise.all([
    prisma.financialRecord.findMany({ where, skip, take, orderBy: { recordedAt: 'desc' }, include: { createdBy: { select: { id: true, name: true } } } }),
    prisma.financialRecord.count({ where }),
  ]);
  success(res, records, 'Expenses loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getOwnerMembers = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);
  const { status, search, filter, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { traineeProfile: { gymLinks: { some: { gymId: { in: gymIds } } } } };
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }, { phone: { contains: search, mode: 'insensitive' } }]; }

  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  if (filter === 'expiring' || status === 'expiring') {
    where.traineeProfile.subscriptions = { some: { isActive: true, endsAt: { gte: now, lte: sevenDaysFromNow } } };
  } else if (filter === 'new' || status === 'new') {
    where.createdAt = { gte: startOfMonth };
  } else if (status === 'active') {
    where.traineeProfile.subscriptions = { some: { isActive: true, endsAt: { gte: now } } };
  }

  let orderBy = { createdAt: 'desc' };
  if (sortBy === 'name') orderBy = { name: sortOrder };
  else if (sortBy === 'lastLoginAt') orderBy = { lastLoginAt: sortOrder };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where, skip, take, orderBy,
      select: {
        id: true, name: true, email: true, phone: true, gender: true, lastLoginAt: true, createdAt: true,
        traineeProfile: {
          select: {
            id: true, age: true, weightKg: true, goal: true,
            subscriptions: { where: { isActive: true }, select: { id: true, package: { select: { name: true, nameAr: true } }, endsAt: true, isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);
  success(res, users, 'Members loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getOwnerPayments = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);
  const { status = 'pending', search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { status, trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } };
  const [payments, total] = await Promise.all([
    prisma.paymentRequest.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { trainee: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } }, package: { select: { id: true, name: true, nameAr: true, price: true } } } }),
    prisma.paymentRequest.count({ where }),
  ]);
  success(res, payments, 'Payments loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getOwnerCoachRequests = asyncHandler(async (req, res) => {
  const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
  const gymIds = myGyms.map(g => g.id);
  const { status = 'pending', search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { status, trainee: { gymLinks: { some: { gymId: { in: gymIds } } } } };
  const [requests, total] = await Promise.all([
    prisma.coachRequest.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { trainee: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } }, coach: { include: { user: { select: { id: true, name: true, email: true } } } } } }),
    prisma.coachRequest.count({ where }),
  ]);
  success(res, requests, 'Coach requests loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

// ==================== SUPER OWNER DRILL-DOWN (Sprint 17.1) ====================

const getSuperOwnerGymRevenue = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {};
  if (search) { where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { code: { contains: search, mode: 'insensitive' } }]; }
  const [gyms, total] = await Promise.all([
    prisma.gym.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, code: true, createdAt: true, owner: { select: { id: true, name: true } }, _count: { select: { trainees: true, coaches: true } }, financialRecords: { where: { type: 'income' }, select: { amount: true } } } }),
    prisma.gym.count({ where }),
  ]);
  const gymsWithRevenue = gyms.map(g => ({ ...g, totalRevenue: g.financialRecords.reduce((sum, r) => sum + (r.amount || 0), 0) }));
  gymsWithRevenue.sort((a, b) => b.totalRevenue - a.totalRevenue);
  success(res, gymsWithRevenue, 'Gym revenue loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getSuperOwnerTraineePayments = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { status: status || 'approved' };
  const [payments, total] = await Promise.all([
    prisma.paymentRequest.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { trainee: { include: { user: { select: { id: true, name: true, email: true } } } }, package: { select: { id: true, name: true, nameAr: true, price: true, hasCoach: true } } } }),
    prisma.paymentRequest.count({ where }),
  ]);
  success(res, payments, 'Trainee payments loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getSuperOwnerCoachPayments = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const coachPkgs = await prisma.subscriptionPackage.findMany({ where: { hasCoach: true }, select: { id: true } });
  const where = { packageId: { in: coachPkgs.map(p => p.id) }, status: status || 'approved' };
  const [payments, total] = await Promise.all([
    prisma.paymentRequest.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { trainee: { include: { user: { select: { id: true, name: true, email: true } } } }, package: { select: { id: true, name: true, nameAr: true, price: true, hasCoach: true } } } }),
    prisma.paymentRequest.count({ where }),
  ]);
  success(res, payments, 'Coach payments loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getSuperOwnerPlatformFinancial = asyncHandler(async (req, res) => {
  const months = parseInt(req.query.months) || 12;

  // Phase 4 — global super-owner aggregate; key lives under the
  // m3dl:financial:global: prefix so every financial/payment/subscription write
  // already invalidates it. No raw transaction rows are cached.
  const payload = await cacheService.getOrSet(
    cacheService.keys.superPlatformFinancial() + ':months:' + months,
    async () => {
      const [revenueTrend, totalIncome, totalExpense, totalGyms, totalTrainees, totalCoaches, totalOwners, activeSubs, pendingPayments] = await Promise.all([
        getPlatformRevenueChart(months),
        prisma.financialRecord.aggregate({ where: { type: 'income' }, _sum: { amount: true } }),
        prisma.financialRecord.aggregate({ where: { type: 'expense' }, _sum: { amount: true } }),
        prisma.gym.count(),
        prisma.user.count({ where: { role: 'trainee' } }),
        prisma.user.count({ where: { role: 'coach' } }),
        prisma.user.count({ where: { role: 'owner' } }),
        prisma.subscription.count({ where: { isActive: true } }),
        prisma.paymentRequest.count({ where: { status: 'pending' } }),
      ]);
      return {
        totalIncome: totalIncome._sum.amount || 0, totalExpense: totalExpense._sum.amount || 0,
        netProfit: (totalIncome._sum.amount || 0) - (totalExpense._sum.amount || 0),
        totalGyms, totalTrainees, totalCoaches, totalOwners,
        activeSubscriptions: activeSubs, pendingPayments, revenueTrend,
      };
    },
    cacheService.FINANCIAL_TTL
  );

  success(res, payload, 'Platform financial report loaded');
});

// ==================== EXPORTS ====================

module.exports = {
  getOwnerDashboardV2,
  getSuperOwnerDashboardV2,
  getGlobalTrainees,
  getGlobalCoaches,
  getGlobalOwners,
  getGlobalGyms,
  getOwnerFinancialTransactions,
  getOwnerExpenses,
  getOwnerMembers,
  getOwnerPayments,
  getOwnerCoachRequests,
  getSuperOwnerGymRevenue,
  getSuperOwnerTraineePayments,
  getSuperOwnerCoachPayments,
  getSuperOwnerPlatformFinancial,
};