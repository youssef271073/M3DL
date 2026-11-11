/**
 * Financial Service
 * 
 * Reusable service layer for financial calculations.
 * 
 * Owner: Pass gymIds (array of owner's gym IDs)
 * Super Owner: Pass null/undefined to query ALL gyms
 * 
 * All calculations happen server-side. No frontend calculations.
 */

const prisma = require('../config/prisma');

const PLATFORM_FEE_PER_BRANCH = 7000; // EGP per branch monthly
const FREE_BRANCHES_LIMIT = 1; // First branch is free
const DIGITAL_SERVICE_PLATFORM_SHARE = 0.30; // 30% platform
const DIGITAL_SERVICE_COACH_SHARE = 0.70; // 70% coach

/**
 * Get the gym IDs to query based on user role
 * @param {string} userId - The user's ID
 * @param {string} role - The user's role ('owner' or 'super_owner')
 * @param {string|null} specificGymId - Optional specific gym ID for super_owner
 * @returns {Promise<string[]|null>} Array of gym IDs, or null for all gyms
 */
async function getGymIds(userId, role, specificGymId = null) {
  if (role === 'super_owner') {
    if (specificGymId) {
      return [specificGymId];
    }
    return null; // null means ALL gyms
  }

  // Owner: get their gyms
  const myGyms = await prisma.gym.findMany({
    where: { ownerId: userId },
    select: { id: true },
  });
  return myGyms.map(g => g.id);
}

/**
 * Build a where clause for gym filtering
 * @param {string[]|null} gymIds - Array of gym IDs or null for all
 * @returns {object|null} Prisma where clause or null
 */
function gymWhere(gymIds) {
  if (gymIds === null) return {};
  if (gymIds.length === 0) return { gymId: { in: ['__none__'] } }; // No gyms
  return { gymId: { in: gymIds } };
}

/**
 * Calculate the platform subscription fee based on branch count
 * 1 branch = Free
 * 2+ branches = 7000 EGP PER branch monthly
 * 
 * @param {string[]|null} gymIds - Array of gym IDs or null for all
 * @returns {Promise<{branchCount: number, monthlyFee: number, freeBranches: number, paidBranches: number}>}
 */
async function calculateSubscriptionFee(gymIds) {
  let branchCount = 0;

  if (gymIds === null) {
    // Super owner: count all branches
    branchCount = await prisma.branch.count();
  } else if (gymIds.length > 0) {
    branchCount = await prisma.branch.count({
      where: { gymId: { in: gymIds } },
    });
  }

  const paidBranches = Math.max(0, branchCount - FREE_BRANCHES_LIMIT);
  const monthlyFee = paidBranches * PLATFORM_FEE_PER_BRANCH;

  return {
    branchCount,
    monthlyFee,
    freeBranches: Math.min(branchCount, FREE_BRANCHES_LIMIT),
    paidBranches,
  };
}

/**
 * Get a date range based on optional from/to params, defaulting to current month
 * @param {string|null} from - ISO date string for start
 * @param {string|null} to - ISO date string for end
 * @returns {{startDate: Date, endDate: Date}}
 */
function getDateRange(from, to) {
  if (from && to) {
    return {
      startDate: new Date(from),
      endDate: new Date(to),
    };
  }
  // Default to current month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { startDate: startOfMonth, endDate: endOfMonth };
}

/**
 * Get the current month's date range
 * @returns {{startOfMonth: Date, endOfMonth: Date}}
 */
function getCurrentMonthRange() {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { startOfMonth, endOfMonth };
}

/**
 * Get the next billing date (first day of next month)
 * @returns {Date}
 */
function getNextBillingDate() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

/**
 * Get the current billing cycle label
 * @returns {string}
 */
function getCurrentBillingCycle() {
  const now = new Date();
  const months = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
  ];
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

/**
 * Get financial dashboard data
 * 
 * @param {string[]|null} gymIds - Array of gym IDs or null for all
 * @param {object} options - { from, to } optional date range
 * @returns {Promise<object>} Financial dashboard data
 */
async function getFinancialDashboard(gymIds, options = {}) {
  const where = gymWhere(gymIds);
  const { startDate, endDate } = getDateRange(options.from || null, options.to || null);

  // ============================================================
  // 1. Period Revenue (income from all sources in date range)
  // ============================================================
  const periodIncomeAgg = await prisma.financialRecord.aggregate({
    where: {
      ...where,
      type: 'income',
      recordedAt: { gte: startDate, lte: endDate },
    },
    _sum: { amount: true },
  });
  const periodRevenue = periodIncomeAgg._sum.amount || 0;

  // ============================================================
  // 2. Lifetime Revenue (all-time income)
  // ============================================================
  const lifetimeIncomeAgg = await prisma.financialRecord.aggregate({
    where: {
      ...where,
      type: 'income',
    },
    _sum: { amount: true },
  });
  const lifetimeRevenue = lifetimeIncomeAgg._sum.amount || 0;

  // ============================================================
  // 3. Revenue by Source (in date range)
  // ============================================================
  const periodRecords = await prisma.financialRecord.findMany({
    where: {
      ...where,
      type: 'income',
      recordedAt: { gte: startDate, lte: endDate },
    },
    select: {
      amount: true,
      category: true,
      description: true,
    },
  });

  let gymMembershipsRevenue = 0;
  let digitalServicesRevenue = 0;
  let otherRevenue = 0;

  for (const record of periodRecords) {
    if (record.category === 'gym_membership') {
      gymMembershipsRevenue += record.amount;
    } else if (record.category === 'digital_service') {
      digitalServicesRevenue += record.amount;
    } else {
      otherRevenue += record.amount;
    }
  }

  // ============================================================
  // 4. Revenue Splits (Digital Services: 70% coach, 30% platform)
  // ============================================================
  const platformShareFromDigital = digitalServicesRevenue * DIGITAL_SERVICE_PLATFORM_SHARE;
  const coachShareFromDigital = digitalServicesRevenue * DIGITAL_SERVICE_COACH_SHARE;

  // ============================================================
  // 5. Period Expenses
  // ============================================================
  const periodExpenseAgg = await prisma.financialRecord.aggregate({
    where: {
      ...where,
      type: 'expense',
      recordedAt: { gte: startDate, lte: endDate },
    },
    _sum: { amount: true },
  });
  const periodExpenses = periodExpenseAgg._sum.amount || 0;

  // ============================================================
  // 6. Platform Subscription Fee
  // ============================================================
  const subscriptionFee = await calculateSubscriptionFee(gymIds);

  // ============================================================
  // 7. Owner Revenue (what owner gets to keep)
  //    = gym_memberships + other + (digital_services * 70%) - subscription_fee
  // ============================================================
  const ownerRevenue = gymMembershipsRevenue + otherRevenue + coachShareFromDigital - subscriptionFee.monthlyFee;

  // ============================================================
  // 8. Platform Revenue (what platform earns)
  //    = subscription_fee + (digital_services * 30%)
  // ============================================================
  const platformRevenue = subscriptionFee.monthlyFee + platformShareFromDigital;

  // ============================================================
  // 9. Pending Payouts (pending payment requests)
  // ============================================================
  // PaymentRequest has NO gymId column — filter by the trainee's gyms only.
  // (Spreading `where` here injected `gymId` and Prisma rejected it → 500.)
  const pendingPayoutWhere = { status: 'pending' };
  if (gymIds === null) {
    pendingPayoutWhere.trainee = { gymLinks: { some: {} } };
  } else if (gymIds.length > 0) {
    pendingPayoutWhere.trainee = { gymLinks: { some: { gymId: { in: gymIds } } } };
  } else {
    // No gyms owned → no payouts to show.
    pendingPayoutWhere.traineeId = '__none__';
  }

  const pendingPayoutAgg = await prisma.paymentRequest.aggregate({
    where: pendingPayoutWhere,
    _sum: { amount: true },
  });
  const pendingPayout = pendingPayoutAgg._sum.amount || 0;

  // ============================================================
  // 10. Monthly Revenue Trend (last 12 months)
  // ============================================================
  const trendData = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
    const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);

    const monthAgg = await prisma.financialRecord.aggregate({
      where: {
        ...where,
        type: 'income',
        recordedAt: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    });

    const monthLabels = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
    ];

    trendData.push({
      month: monthLabels[d.getMonth()],
      year: d.getFullYear(),
      revenue: monthAgg._sum.amount || 0,
    });
  }

  // ============================================================
  // 11. Monthly Income vs Expenses Trend (last 12 months)
  // ============================================================
  const trendIncomeExpense = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
    const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);

    const [incomeAgg, expenseAgg] = await Promise.all([
      prisma.financialRecord.aggregate({
        where: { ...where, type: 'income', recordedAt: { gte: monthStart, lte: monthEnd } },
        _sum: { amount: true },
      }),
      prisma.financialRecord.aggregate({
        where: { ...where, type: 'expense', recordedAt: { gte: monthStart, lte: monthEnd } },
        _sum: { amount: true },
      }),
    ]);

    const monthLabels = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
    ];

    trendIncomeExpense.push({
      month: monthLabels[d.getMonth()],
      year: d.getFullYear(),
      income: incomeAgg._sum.amount || 0,
      expense: expenseAgg._sum.amount || 0,
    });
  }

  // ============================================================
  // 12. Transactions (paginated, in date range)
  // ============================================================
  const transactionsWhere = {
    ...where,
    type: 'income',
    recordedAt: { gte: startDate, lte: endDate },
  };

  const [transactions, transactionsTotal] = await Promise.all([
    prisma.financialRecord.findMany({
      where: transactionsWhere,
      orderBy: { recordedAt: 'desc' },
      take: 50,
      skip: 0,
      select: {
        id: true,
        amount: true,
        category: true,
        description: true,
        recordedAt: true,
        recordedBy: {
          select: { id: true, name: true },
        },
        branch: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.financialRecord.count({ where: transactionsWhere }),
  ]);

  // ============================================================
  // 13. Coach Earnings
  // ============================================================
  const coachEarnings = coachShareFromDigital;

  // ============================================================
  // 14. Platform Earnings
  // ============================================================
  const platformEarnings = platformRevenue;

  // ============================================================
  // Build response
  // ============================================================
  return {
    ownerRevenue: Math.round(ownerRevenue * 100) / 100,
    platformRevenue: Math.round(platformRevenue * 100) / 100,
    coachRevenue: Math.round(coachEarnings * 100) / 100,
    periodRevenue: Math.round(periodRevenue * 100) / 100,
    periodExpenses: Math.round(periodExpenses * 100) / 100,
    lifetimeRevenue: Math.round(lifetimeRevenue * 100) / 100,
    subscriptionFee: {
      branchCount: subscriptionFee.branchCount,
      monthlyFee: subscriptionFee.monthlyFee,
      freeBranches: subscriptionFee.freeBranches,
      paidBranches: subscriptionFee.paidBranches,
      currentBillingCycle: getCurrentBillingCycle(),
      nextBillingDate: getNextBillingDate().toISOString(),
      paymentStatus: subscriptionFee.monthlyFee > 0 ? 'pending' : 'free',
    },
    pendingPayout: Math.round(pendingPayout * 100) / 100,
    transactions: {
      items: transactions.map(t => ({
        id: t.id,
        date: t.recordedAt.toISOString(),
        trainee: t.recordedBy?.name || '—',
        service: t.description || t.category,
        amount: t.amount,
        coachShare: t.category === 'digital_service'
          ? Math.round(t.amount * DIGITAL_SERVICE_COACH_SHARE * 100) / 100
          : 0,
        platformShare: t.category === 'digital_service'
          ? Math.round(t.amount * DIGITAL_SERVICE_PLATFORM_SHARE * 100) / 100
          : 0,
        status: 'completed',
        category: t.category,
      })),
      total: transactionsTotal,
      page: 1,
      limit: 50,
      pages: Math.ceil(transactionsTotal / 50),
    },
    revenueBreakdown: {
      gymMemberships: Math.round(gymMembershipsRevenue * 100) / 100,
      digitalServices: Math.round(digitalServicesRevenue * 100) / 100,
      other: Math.round(otherRevenue * 100) / 100,
    },
    monthlyTrend: trendData,
    monthlyIncomeExpense: trendIncomeExpense,
    coachEarnings: Math.round(coachEarnings * 100) / 100,
    platformEarnings: Math.round(platformEarnings * 100) / 100,
  };
}

/**
 * Get paginated transactions
 * 
 * @param {string[]|null} gymIds - Array of gym IDs or null for all
 * @param {object} options - { page, limit, search, category, from, to }
 * @returns {Promise<object>} Paginated transactions
 */
async function getTransactions(gymIds, options = {}) {
  const { page = 1, limit = 50, search = '', category = '', from, to } = options;
  const skip = (page - 1) * limit;
  const where = { ...gymWhere(gymIds), type: 'income' };

  if (from && to) {
    where.recordedAt = { gte: new Date(from), lte: new Date(to) };
  }

  if (category) {
    where.category = category;
  }

  if (search) {
    where.OR = [
      { description: { contains: search, mode: 'insensitive' } },
      { recordedBy: { name: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.financialRecord.findMany({
      where,
      orderBy: { recordedAt: 'desc' },
      take: limit,
      skip,
      select: {
        id: true,
        amount: true,
        category: true,
        description: true,
        recordedAt: true,
        recordedBy: {
          select: { id: true, name: true },
        },
        branch: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.financialRecord.count({ where }),
  ]);

  return {
    items: items.map(t => ({
      id: t.id,
      date: t.recordedAt.toISOString(),
      trainee: t.recordedBy?.name || '—',
      service: t.description || t.category,
      amount: t.amount,
      coachShare: t.category === 'digital_service'
        ? Math.round(t.amount * DIGITAL_SERVICE_COACH_SHARE * 100) / 100
        : 0,
      platformShare: t.category === 'digital_service'
        ? Math.round(t.amount * DIGITAL_SERVICE_PLATFORM_SHARE * 100) / 100
        : 0,
      status: 'completed',
      category: t.category,
    })),
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}

/**
 * Get transaction details by ID
 * 
 * @param {string} transactionId - The transaction ID
 * @returns {Promise<object|null>} Full transaction details
 */
async function getTransactionById(transactionId) {
  const record = await prisma.financialRecord.findUnique({
    where: { id: transactionId },
    include: {
      recordedBy: {
        select: { id: true, name: true, email: true },
      },
      branch: {
        select: { id: true, name: true },
      },
      gym: {
        select: { id: true, name: true },
      },
    },
  });

  if (!record) return null;

  // Try to find coach info if this is a digital_service record
  // Look up the trainee's assigned coach via CoachTrainee
  let coachInfo = null;
  if (record.recordedBy && record.category === 'digital_service') {
    try {
      const traineeProfile = await prisma.traineeProfile.findUnique({
        where: { userId: record.recordedById },
        select: { id: true },
      });
      if (traineeProfile) {
        const coachRelation = await prisma.coachTrainee.findFirst({
          where: { traineeId: traineeProfile.id },
          select: {
            coach: {
              select: {
                user: {
                  select: { id: true, name: true, email: true },
                },
              },
            },
          },
        });
        if (coachRelation?.coach?.user) {
          coachInfo = {
            id: coachRelation.coach.user.id,
            name: coachRelation.coach.user.name,
            email: coachRelation.coach.user.email,
          };
        }
      }
    } catch (e) {
      console.warn('[financial] Coach lookup failed:', e.message);
    }
  }

  // Try to find payment info from PaymentRequest linked to this transaction
  let paymentMethod = '—';
  let paymentGateway = '—';
  try {
    const paymentRequest = await prisma.paymentRequest.findFirst({
      where: { userId: record.recordedById },
      orderBy: { createdAt: 'desc' },
      select: { paymentMethod: true, paymentGateway: true },
    });
    if (paymentRequest) {
      if (paymentRequest.paymentMethod) paymentMethod = paymentRequest.paymentMethod;
      if (paymentRequest.paymentGateway) paymentGateway = paymentRequest.paymentGateway;
    }
  } catch (e) {
    console.warn('[financial] Payment lookup failed:', e.message);
  }

  return {
    id: record.id,
    invoiceNumber: record.reference || null,
    type: record.type,
    category: record.category,
    amount: record.amount,
    description: record.description,
    reference: record.reference,
    recordedAt: record.recordedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    status: 'completed',
    member: {
      id: record.recordedBy?.id || null,
      name: record.recordedBy?.name || '—',
      email: record.recordedBy?.email || '—',
    },
    coach: coachInfo,
    gym: {
      name: record.gym?.name || '—',
    },
    branch: {
      name: record.branch?.name || '—',
    },
    payment: {
      method: paymentMethod,
      gateway: paymentGateway,
      reference: record.reference || '—',
    },
    notes: {
      description: record.description || '—',
      internalNotes: '—',
    },
  };
}

/**
 * Get super owner analytics
 * 
 * @returns {Promise<object>} Super owner analytics data
 */
async function getSuperOwnerAnalytics() {
  // Top 10 gyms by revenue (all time)
  const gyms = await prisma.gym.findMany({
    select: {
      id: true,
      name: true,
      isActive: true,
      _count: {
        select: {
          branches: true,
          coaches: true,
          trainees: true,
          financialRecords: true,
        },
      },
    },
  });

  // Get revenue per gym
  const gymRevenuePromises = gyms.map(async (gym) => {
    const incomeAgg = await prisma.financialRecord.aggregate({
      where: { gymId: gym.id, type: 'income' },
      _sum: { amount: true },
    });
    const expenseAgg = await prisma.financialRecord.aggregate({
      where: { gymId: gym.id, type: 'expense' },
      _sum: { amount: true },
    });
    return {
      id: gym.id,
      name: gym.name,
      isActive: gym.isActive,
      revenue: incomeAgg._sum.amount || 0,
      expenses: expenseAgg._sum.amount || 0,
      branches: gym._count.branches,
      coaches: gym._count.coaches,
      trainees: gym._count.trainees,
    };
  });

  const gymsWithRevenue = await Promise.all(gymRevenuePromises);

  // Sort by revenue
  const sortedByRevenue = [...gymsWithRevenue].sort((a, b) => b.revenue - a.revenue);
  const top10Gyms = sortedByRevenue.slice(0, 10);
  const lowestRevenueGyms = [...sortedByRevenue].filter(g => g.revenue > 0).reverse().slice(0, 10);

  // Active/inactive counts
  const activeGyms = gyms.filter(g => g.isActive).length;
  const inactiveGyms = gyms.filter(g => !g.isActive).length;

  // Aggregate revenue
  const totalRevenue = gymsWithRevenue.reduce((sum, g) => sum + g.revenue, 0);
  const totalExpenses = gymsWithRevenue.reduce((sum, g) => sum + g.expenses, 0);
  const totalGyms = gyms.length;
  const avgRevenue = totalGyms > 0 ? totalRevenue / totalGyms : 0;
  const avgMembers = gyms.length > 0
    ? gyms.reduce((sum, g) => sum + g._count.trainees, 0) / gyms.length
    : 0;

  const highestMonthlyRevenue = Math.max(...gymsWithRevenue.map(g => g.revenue), 0);

  // Platform income breakdown (all time)
  const allIncomeRecords = await prisma.financialRecord.findMany({
    where: { type: 'income' },
    select: { amount: true, category: true },
  });
  const totalPlatformIncome = allIncomeRecords.reduce((s, r) => s + r.amount, 0);
  const digitalServiceIncome = allIncomeRecords
    .filter(r => r.category === 'digital_service')
    .reduce((s, r) => s + r.amount, 0);
  const subscriptionIncome = allIncomeRecords
    .filter(r => r.category === 'gym_membership')
    .reduce((s, r) => s + r.amount, 0);

  // Fastest growing (by branch count)
  const fastestGrowing = [...gymsWithRevenue].sort((a, b) => b.branches - a.branches).slice(0, 10);

  // Most/least members
  const mostMembers = [...gymsWithRevenue].sort((a, b) => b.trainees - a.trainees).slice(0, 10);
  const leastMembers = [...gymsWithRevenue].filter(g => g.trainees > 0).sort((a, b) => a.trainees - b.trainees).slice(0, 10);

  return {
    summaryCards: {
      totalGyms,
      activeGyms,
      inactiveGyms,
      averageRevenue: Math.round(avgRevenue * 100) / 100,
      averageMembers: Math.round(avgMembers * 100) / 100,
      highestMonthlyRevenue: Math.round(highestMonthlyRevenue * 100) / 100,
    },
    top10GymsByRevenue: top10Gyms.map(g => ({
      name: g.name,
      revenue: Math.round(g.revenue * 100) / 100,
      expenses: Math.round(g.expenses * 100) / 100,
      branches: g.branches,
      coaches: g.coaches,
      trainees: g.trainees,
      isActive: g.isActive,
    })),
    lowestRevenueGyms: lowestRevenueGyms.map(g => ({
      name: g.name,
      revenue: Math.round(g.revenue * 100) / 100,
      expenses: Math.round(g.expenses * 100) / 100,
      branches: g.branches,
      trainees: g.trainees,
      isActive: g.isActive,
    })),
    fastestGrowingGyms: fastestGrowing.map(g => ({
      name: g.name,
      branches: g.branches,
      revenue: Math.round(g.revenue * 100) / 100,
      trainees: g.trainees,
      isActive: g.isActive,
    })),
    mostMembers: mostMembers.map(g => ({
      name: g.name,
      trainees: g.trainees,
      revenue: Math.round(g.revenue * 100) / 100,
      isActive: g.isActive,
    })),
    leastMembers: leastMembers.map(g => ({
      name: g.name,
      trainees: g.trainees,
      revenue: Math.round(g.revenue * 100) / 100,
      isActive: g.isActive,
    })),
    revenueDistribution: {
      totalPlatformIncome: Math.round(totalPlatformIncome * 100) / 100,
      subscriptionIncome: Math.round(subscriptionIncome * 100) / 100,
      digitalServiceIncome: Math.round(digitalServiceIncome * 100) / 100,
      platformShare: Math.round(digitalServiceIncome * DIGITAL_SERVICE_PLATFORM_SHARE * 100) / 100,
      coachShare: Math.round(digitalServiceIncome * DIGITAL_SERVICE_COACH_SHARE * 100) / 100,
    },
  };
}

module.exports = {
  getGymIds,
  getFinancialDashboard,
  getTransactions,
  getTransactionById,
  getSuperOwnerAnalytics,
  calculateSubscriptionFee,
  getDateRange,
  getCurrentMonthRange,
  getCurrentBillingCycle,
  getNextBillingDate,
  PLATFORM_FEE_PER_BRANCH,
  FREE_BRANCHES_LIMIT,
  DIGITAL_SERVICE_PLATFORM_SHARE,
  DIGITAL_SERVICE_COACH_SHARE,
};