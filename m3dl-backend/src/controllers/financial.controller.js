/**
 * Financial Controller
 * 
 * Owner: Sees HIS gym's financial data
 * Super Owner: Can see ALL gyms OR a specific gym's financial data
 * 
 * No duplicated logic — delegates all calculations to financial.service.js
 * 
 * Phase 3 — read-path caching:
 *   - getDashboard: caches the AGGREGATE dashboard payload per effective scope
 *     (owner gym set / super-owner explicit gym / super-owner global). Date-range
 *     params participate in the key, so a narrow range can never be served for a
 *     wide range (and vice versa). No individual financial rows are cached.
 *   - getAnalytics: caches the super-owner aggregate payload (global scope).
 *   - Invalidation is centralized in cache.service (financial gym/global
 *     prefixes) and fires AFTER financial/payment/subscription writes.
 */

const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const financialService = require('../services/financial.service');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — normalized date-range hash so cache keys can never collide between
 * different `from`/`to` windows. Absent params normalize to 'default'.
 */
function rangeHash(from, to) {
  const payload = JSON.stringify({ from: from || 'default', to: to || 'default' });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 8);
}

/**
 * Phase 3 — build the scope-safe financial dashboard cache key.
 * `gymIds` is the AUTHORIZED scope (null = super-owner global, [] = no gyms,
 * [ids] = owner or explicit super-owner gym scope). Gym scopes use the STABLE
 * SORTED id list so multi-gym owners and single-gym owners can never collide,
 * and a gym-scoped request can never reuse the global key.
 */
function financialDashboardKey(gymIds, from, to) {
  const rh = rangeHash(from, to);
  if (gymIds === null) return cacheService.keys.financialDashboard('global', 'all', rh);
  return cacheService.keys.financialDashboard('gym', gymIds.map(String).sort().join(','), rh);
}

/**
 * GET /owner/financial/dashboard
 * 
 * Returns full financial dashboard for the owner's gym(s)
 * Super owner can pass ?gymId=xxx to view a specific gym
 * 
 * Query params: from, to (optional date range)
 */
const getDashboard = asyncHandler(async (req, res) => {
  const gymIds = await financialService.getGymIds(
    req.user.id,
    req.user.role,
    req.query.gymId || null
  );

  if (Array.isArray(gymIds) && gymIds.length === 0) {
    return success(res, {
      ownerRevenue: 0, platformRevenue: 0, coachRevenue: 0,
      periodRevenue: 0, periodExpenses: 0, lifetimeRevenue: 0,
      subscriptionFee: {
        branchCount: 0, monthlyFee: 0, freeBranches: 0, paidBranches: 0,
        currentBillingCycle: financialService.getCurrentBillingCycle(),
        nextBillingDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toISOString(),
        paymentStatus: 'free',
      },
      pendingPayout: 0,
      transactions: { items: [], total: 0, page: 1, limit: 50, pages: 0 },
      revenueBreakdown: { gymMemberships: 0, digitalServices: 0, other: 0 },
      monthlyTrend: [],
      monthlyIncomeExpense: [],
      coachEarnings: 0, platformEarnings: 0,
    }, 'Financial dashboard loaded');
  }

  const dashboard = await cacheService.getOrSet(
    financialDashboardKey(gymIds, req.query.from, req.query.to),
    () => financialService.getFinancialDashboard(gymIds, {
      from: req.query.from,
      to: req.query.to,
    }),
    cacheService.FINANCIAL_TTL
  );
  success(res, dashboard, 'Financial dashboard loaded');
});

/**
 * GET /owner/financial/transactions
 * 
 * Returns paginated transactions with search support
 * 
 * Query params: page, limit, search, category, from, to
 * NOTE (Phase 3): individual transaction ROWS are deliberately NOT cached —
 * only aggregate/dashboard payloads are eligible.
 */
const getTransactions = asyncHandler(async (req, res) => {
  const gymIds = await financialService.getGymIds(
    req.user.id,
    req.user.role,
    req.query.gymId || null
  );

  const { search = '', category = '', from, to } = req.query;
  const { page, limit } = parsePagination(req.query);

  const result = await financialService.getTransactions(gymIds, {
    page,
    limit,
    search,
    category,
    from,
    to,
  });

  success(res, result.items, 'Transactions loaded', 200, {
    page: result.page,
    limit: result.limit,
    total: result.total,
    hasMore: result.page * result.limit < result.total,
    pages: result.pages,
  });
});

/**
 * GET /owner/financial/transactions/:id
 * 
 * Returns full transaction details by ID
 */
const getTransactionDetails = asyncHandler(async (req, res) => {
  // Verify access: user must be owner/super_owner with access to this gym
  const gymIds = await financialService.getGymIds(
    req.user.id,
    req.user.role,
    req.query.gymId || null
  );

  // First get the record to check gym access
  const record = await prisma.financialRecord.findUnique({
    where: { id: req.params.id },
    select: { gymId: true },
  });

  if (!record) {
    throw new AppError('Transaction not found', 404, 'NOT_FOUND');
  }

  // Check access
  if (gymIds !== null && !gymIds.includes(record.gymId)) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  const details = await financialService.getTransactionById(req.params.id);
  if (!details) {
    throw new AppError('Transaction not found', 404, 'NOT_FOUND');
  }

  success(res, details, 'Transaction details loaded');
});

/**
 * GET /super-owner/financial/analytics
 * 
 * Returns super owner analytics data (global scope — ONE cached aggregate;
 * a super-owner role check runs before this handler, and this endpoint has no
 * per-gym parameter, so gym-scoped data can never be served here).
 */
const getAnalytics = asyncHandler(async (req, res) => {
  const analytics = await cacheService.getOrSet(
    cacheService.keys.financialAnalytics(),
    () => financialService.getSuperOwnerAnalytics(),
    cacheService.FINANCIAL_TTL
  );
  success(res, analytics, 'Analytics loaded');
});

module.exports = {
  getDashboard,
  getTransactions,
  getTransactionDetails,
  getAnalytics,
};