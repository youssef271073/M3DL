/**
 * Leaderboard Controller
 */
const asyncHandler = require('../middlewares/asyncHandler');
const { success } = require('../utils/response');
const leaderboardService = require('../services/leaderboard.service');

/**
 * GET /leaderboard
 * Get leaderboard for current user.
 * Query: ?category=overall&limit=5
 */
const getLeaderboard = asyncHandler(async (req, res) => {
  const category = req.query.category || 'overall';
  const limit = Math.min(parseInt(req.query.limit) || 5, 100);
  const scope = req.query.scope || null;

  const validCategories = Object.values(leaderboardService.LEADERBOARD_CATEGORIES);
  if (!validCategories.includes(category)) {
    return success(res, { entries: [], category, scope, updatedAt: new Date().toISOString() }, 'Invalid category, using default');
  }

  const entries = await leaderboardService.getLeaderboard(req.user.id, category, limit, scope);
  success(res, { entries, category, scope, updatedAt: new Date().toISOString() }, 'Leaderboard retrieved');
});

/**
 * GET /leaderboard/full
 * Get full leaderboard (more entries) for the dedicated leaderboard page.
 * Query: ?category=overall&limit=50&scope=coach|gym|global&page=1
 * Cursor-style pagination supported via ?cursor=<userId> — the page param
 * stays for compatibility and maps to a slice of the cached ranked list.
 */
const getFullLeaderboard = asyncHandler(async (req, res) => {
  const category = req.query.category || 'overall';
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);
  const scope = req.query.scope || null;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const cursor = req.query.cursor ? String(req.query.cursor) : null;

  const validCategories = Object.values(leaderboardService.LEADERBOARD_CATEGORIES);
  if (!validCategories.includes(category)) {
    return success(res, { entries: [], category, scope, updatedAt: new Date().toISOString() }, 'Invalid category, using default');
  }

  const SAFE_FETCH = 1000; // cached window; keeps full-ranking math bounded
  const entries = await leaderboardService.getLeaderboard(req.user.id, category, SAFE_FETCH, scope);

  let startIdx = (page - 1) * limit;
  if (cursor) {
    const found = entries.findIndex(e => e.userId === cursor);
    if (found >= 0) startIdx = found + 1;
  }
  const slice = entries.slice(startIdx, startIdx + limit);

  success(res, {
    entries: slice,
    category,
    scope,
    updatedAt: new Date().toISOString(),
  }, 'Full leaderboard retrieved', 200, {
    page,
    limit,
    total: entries.length,
    hasMore: startIdx + limit < entries.length,
    nextCursor: startIdx + limit < entries.length ? entries[startIdx + limit - 1].userId : null,
    pages: Math.ceil(entries.length / limit),
  });
});

/**
 * GET /leaderboard/coach
 * Get leaderboard for coach's trainees
 */
const getCoachLeaderboard = asyncHandler(async (req, res) => {
  const category = req.query.category || 'overall';
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);

  // Get the coach profile ID from user
  const prisma = require('../config/prisma');
  const coach = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });

  if (!coach) {
    return success(res, { entries: [], category }, 'No coach profile found');
  }

  const entries = await leaderboardService.getCoachLeaderboard(coach.id, category, limit);
  success(res, { entries, category }, 'Coach leaderboard retrieved');
});

/**
 * GET /leaderboard/scope
 * Get leaderboard scope info (for debugging/info)
 */
const getScope = asyncHandler(async (req, res) => {
  const scope = await leaderboardService.determineScope(req.user.id);
  const availability = await leaderboardService.getUserScopeAvailability(req.user.id);
  success(res, { scope, count: scope.length, ...availability }, 'Leaderboard scope');
});

const getMyRank = asyncHandler(async (req, res) => {
  const prisma = require('../config/prisma');
  const entries = await leaderboardService.getLeaderboard(req.user.id, 'overall', 1000);
  const myEntry = entries.find(e => e.userId === req.user.id);
  
  if (myEntry) {
    success(res, { rank: myEntry.rank, score: myEntry.score }, 'My rank retrieved');
  } else {
    const trainee = await prisma.traineeProfile.findUnique({
      where: { userId: req.user.id }
    });
    success(res, { rank: '--', score: trainee ? 0 : 0 }, 'My rank retrieved');
  }
});

const getTopTrainees = asyncHandler(async (req, res) => {
  const category = req.query.category || 'overall';
  const limit = Math.min(parseInt(req.query.limit) || 10, 100);
  const entries = await leaderboardService.getLeaderboard(req.user.id, category, limit);
  success(res, entries, 'Top trainees retrieved');
});

const getTopCoaches = asyncHandler(async (req, res) => {
  const prisma = require('../config/prisma');
  const limit = Math.min(parseInt(req.query.limit) || 10, 100);
  // Performance: single aggregated count query (no N+1, no unbounded include).
  const counts = await prisma.coachTrainee.groupBy({
    by: ['coachId'],
    where: { status: 'active' },
    _count: { _all: true },
  });

  const profileIds = counts.map(c => c.coachId);
  const coaches = profileIds.length > 0
    ? await prisma.coachProfile.findMany({
        where: { id: { in: profileIds } },
        select: { id: true, userId: true, user: { select: { id: true, name: true, email: true } } },
      })
    : [];
  const coachMap = new Map(coaches.map(c => [c.id, c]));

  const scoredCoaches = counts
    .map((c) => {
      const coach = coachMap.get(c.coachId);
      return {
        id: c.coachId,
        userId: coach?.user?.id || coach?.userId || '',
        name: coach?.user?.name || 'كوتش',
        email: coach?.user?.email || '',
        score: c._count._all || 0,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((c, idx) => ({ ...c, rank: idx + 1 }))
    .slice(0, limit);

  success(res, scoredCoaches, 'Top coaches retrieved');
});

const getTopOwners = asyncHandler(async (req, res) => {
  const prisma = require('../config/prisma');
  const limit = Math.min(parseInt(req.query.limit) || 10, 100);

  // Performance: aggregate trainee membership per gym, fold by ownerId.
  const traineeCounts = await prisma.gymTrainee.groupBy({
    by: ['gymId'],
    _count: { _all: true },
  });
  const gymIds = traineeCounts.map(g => g.gymId);
  const gyms = gymIds.length > 0
    ? await prisma.gym.findMany({ where: { id: { in: gymIds } }, select: { id: true, ownerId: true } })
    : [];

  const ownerTotals = {};
  const countByGym = new Map(traineeCounts.map(t => [t.gymId, t._count._all]));
  gyms.forEach(g => {
    ownerTotals[g.ownerId] = (ownerTotals[g.ownerId] || 0) + (countByGym.get(g.id) || 0);
  });

  const ownerIds = Object.keys(ownerTotals);
  const owners = ownerIds.length > 0
    ? await prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true, email: true } })
    : [];
  const ownerMap = new Map(owners.map(o => [o.id, o]));

  const scoredOwners = Object.entries(ownerTotals)
    .map(([ownerId, totalTrainees]) => ({
      id: ownerId,
      name: ownerMap.get(ownerId)?.name || 'مالك',
      email: ownerMap.get(ownerId)?.email || '',
      score: totalTrainees,
    }))
    .sort((a, b) => b.score - a.score)
    .map((o, idx) => ({ ...o, rank: idx + 1 }))
    .slice(0, limit);

  success(res, scoredOwners, 'Top owners retrieved');
});

const getTopGyms = asyncHandler(async (req, res) => {
  const prisma = require('../config/prisma');
  const limit = Math.min(parseInt(req.query.limit) || 10, 100);

  // Performance: _count instead of loading every trainee/coach row.
  const gyms = await prisma.gym.findMany({
    select: {
      id: true,
      name: true,
      address: true,
      isActive: true,
      owner: { select: { name: true } },
      _count: { select: { trainees: true, coaches: true } },
    },
  });

  const scoredGyms = gyms
    .map((g) => ({
      id: g.id,
      name: g.name,
      location: g.address || '',
      isActive: g.isActive,
      ownerName: g.owner?.name || '--',
      score: g._count.trainees || 0,
      coaches: g._count.coaches || 0,
    }))
    .sort((a, b) => b.score - a.score)
    .map((g, idx) => ({ ...g, rank: idx + 1 }))
    .slice(0, limit);

  success(res, scoredGyms, 'Top gyms retrieved');
});

module.exports = {
  getLeaderboard,
  getFullLeaderboard,
  getCoachLeaderboard,
  getScope,
  getMyRank,
  getTopTrainees,
  getTopCoaches,
  getTopOwners,
  getTopGyms,
};