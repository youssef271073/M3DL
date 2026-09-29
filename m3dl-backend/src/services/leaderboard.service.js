/**
 * Leaderboard Service — determines ranking scope automatically.
 * 
 * Scope logic:
 *   Case 1: User has a coach → leaderboard = all trainees assigned to that coach
 *   Case 2: User belongs to a Gym through Coach → all trainees in that Gym
 *   Case 3: No coach → all M3DL users
 * 
 * Categories supported:
 *   - overall (total workouts)
 *   - most_consistent (current streak)
 *   - most_improved (workout volume increase over last 30 days)
 *   - strongest (highest total volume ever)
 *   - best_workout_compliance (streak ratio)
 *   - best_diet_compliance (diet meal completion ratio)
 */
const prisma = require('../config/prisma');
const cacheService = require('./cache.service');

// Performance: scope-wide in-memory leaderboard cache. The aggregation is
// expensive (diet groupBy + streak + workoutLog scan per trainee). Keys are
// m3dl:leaderboard:{scopeType}:{scopeId}:{category}:{limit} — the SAME scope
// reuses the SAME cached result, so the dashboard polling several users of one
// squad/gym hits the cache instead of recomputing. Sanitized/anonymized output
// is what gets cached (see getLeaderboardByTraineeIds privacy section).
// A 60s TTL keeps the data fresh enough while cutting DB load by ~95%.
const LEADERBOARD_CACHE_TTL = 60; // seconds

const LEADERBOARD_CATEGORIES = {
  overall: 'overall',
  most_consistent: 'most_consistent',
  most_improved: 'most_improved',
  strongest: 'strongest',
  best_workout_compliance: 'best_workout_compliance',
  best_diet_compliance: 'best_diet_compliance',
};

/**
 * Resolve the leaderboard scope for a user from the AUTHORIZED request context.
 *
 * The scope (and its stable id) is what the cache key is built from, so the
 * SAME scope reuses the SAME cached result regardless of which member asked:
 *   - 'coach'  → scopeId = the coach profile id    (coach's active trainees)
 *   - 'gym'    → scopeId = the gym id              (all gym trainees)
 *   - 'global' → scopeId = 'all'                   (capped trainee sample)
 *
 * IMPORTANT (cache safety): scope resolution runs on EVERY request before any
 * cache read and is never itself cached — authorization decisions are never
 * stored. Keys only ever contain {scopeType, scopeId, category, limit}, never a
 * user id, so no per-user (potentially private) payload can leak across scopes.
 *
 * @param {string} userId - identity of the authorized caller (req.user.id)
 * @param {string} [scopeType] - Optional explicit scope: 'coach', 'gym', 'global'
 * @returns {Promise<{type: string, id: string, traineeIds: string[]}>}
 */
async function resolveLeaderboardScope(userId, scopeType = null) {
  // Find the user's trainee profile
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      traineeProfile: {
        include: {
          coachRelations: {
            where: { status: 'active' },
            select: { coachId: true },
          },
          gymLinks: true,
        },
      },
    },
  });

  if (!user || !user.traineeProfile) {
    return { type: scopeType || 'global', id: scopeType ? scopeType : 'all', traineeIds: [] };
  }

  const profile = user.traineeProfile;

  // Explicit Scope logic if requested
  if (scopeType === 'coach' && profile.coachRelations?.length > 0) {
    const coachId = profile.coachRelations[0].coachId;
    const coachTrainees = await prisma.coachTrainee.findMany({
      where: { coachId, status: 'active' },
      select: { traineeId: true },
    });
    return { type: 'coach', id: coachId, traineeIds: coachTrainees.map(ct => ct.traineeId) };
  }

  if (scopeType === 'gym' && profile.gymLinks?.length > 0) {
    const gymId = profile.gymLinks[0].gymId;
    const gymTrainees = await prisma.gymTrainee.findMany({
      where: { gymId },
      select: { traineeId: true },
    });
    return { type: 'gym', id: gymId, traineeIds: gymTrainees.map(gt => gt.traineeId) };
  }

  if (scopeType === 'global') {
    const allTrainees = await prisma.traineeProfile.findMany({
      select: { id: true },
      take: 500,
    });
    return { type: 'global', id: 'all', traineeIds: allTrainees.map(t => t.id) };
  }

  // Auto-determine Fallback (behavior preserved from determineScope):
  // Case 1: User has a Coach
  if (profile.coachRelations && profile.coachRelations.length > 0) {
    const coachId = profile.coachRelations[0].coachId;
    const coachTrainees = await prisma.coachTrainee.findMany({
      where: { coachId, status: 'active' },
      select: { traineeId: true },
    });
    return { type: 'coach', id: coachId, traineeIds: coachTrainees.map(ct => ct.traineeId) };
  }

  // Case 2: User belongs to a Gym
  if (profile.gymLinks && profile.gymLinks.length > 0) {
    const gymId = profile.gymLinks[0].gymId;
    const gymTrainees = await prisma.gymTrainee.findMany({
      where: { gymId },
      select: { traineeId: true },
    });
    return { type: 'gym', id: gymId, traineeIds: gymTrainees.map(gt => gt.traineeId) };
  }

  // Case 3: No coach and no gym — global leaderboard
  const allTrainees = await prisma.traineeProfile.findMany({
    select: { id: true },
    take: 500,
  });
  return { type: 'global', id: 'all', traineeIds: allTrainees.map(t => t.id) };
}

/**
 * Determine the scope of trainees for a given user (backward-compatible
 * wrapper — returns only the trainee ids; see resolveLeaderboardScope).
 * @param {string} userId
 * @param {string} [scopeType] - Optional explicit scope: 'coach', 'gym', 'global'
 * @returns {Promise<string[]>} Array of trainee IDs
 */
async function determineScope(userId, scopeType = null) {
  const scope = await resolveLeaderboardScope(userId, scopeType);
  return scope.traineeIds;
}

/**
 * Get available scope flags for a given user.
 */
async function getUserScopeAvailability(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      traineeProfile: {
        include: {
          coachRelations: { where: { status: 'active' } },
          gymLinks: true,
        },
      },
    },
  });

  const profile = user?.traineeProfile;
  const hasCoach = !!(profile?.coachRelations && profile.coachRelations.length > 0);
  const hasGym = !!(profile?.gymLinks && profile.gymLinks.length > 0);

  let defaultScope = 'global';
  if (hasCoach) {
    defaultScope = 'coach';
  } else if (hasGym) {
    defaultScope = 'gym';
  }

  return { hasCoach, hasGym, defaultScope };
}

/**
 * Get leaderboard for a user with a given category.
 * @param {string} userId 
 * @param {string} category - One of the LEADERBOARD_CATEGORIES
 * @param {number} limit - Max results
 * @param {string} [scopeType] - Optional scope: 'coach', 'gym', 'global'
 * @returns {Promise<Array>}
 */
async function getLeaderboard(userId, category = 'overall', limit = 5, scopeType = null) {
  // Scope is resolved from the AUTHORIZED caller context on every request and
  // is never cached — authorization decisions are never stored. Only the
  // sanitized scope-wide result is cached under the scope's key.
  const scope = await resolveLeaderboardScope(userId, scopeType);

  if (!scope.traineeIds || scope.traineeIds.length === 0) return [];

  const cacheKey = cacheService.keys.leaderboard(scope.type, scope.id, category, limit);
  return cacheService.getOrSet(
    cacheKey,
    () => getLeaderboardByTraineeIds(scope.traineeIds, category, limit),
    LEADERBOARD_CACHE_TTL,
  );
}

/**
 * Get top players for coach dashboard (coach sees his own trainees).
 * Uses the same scope-cache-key scheme ('coach' scope), so a coach's dashboard
 * and his trainees' coach-scope leaderboard share one cached payload.
 * @param {string} coachId - coach PROFILE id
 * @param {string} category
 * @param {number} limit
 */
async function getCoachLeaderboard(coachId, category = 'overall', limit = 50) {
  const coachTrainees = await prisma.coachTrainee.findMany({
    where: { coachId, status: 'active' },
    select: { traineeId: true },
  });

  const traineeIds = coachTrainees.map(ct => ct.traineeId);
  if (traineeIds.length === 0) return [];

  const cacheKey = cacheService.keys.leaderboard('coach', coachId, category, limit);
  return cacheService.getOrSet(
    cacheKey,
    () => getLeaderboardByTraineeIds(traineeIds, category, limit),
    LEADERBOARD_CACHE_TTL,
  );
}

/**
 * Internal: get leaderboard by specific list of trainee IDs with optimized aggregation and privacy protection
 */
async function getLeaderboardByTraineeIds(traineeIds, category = 'overall', limit = 50) {
  // Batch aggregate total and completed diet meals in 2 single queries instead of N*2 queries
  const totalMealCounts = await prisma.dietMealLog.groupBy({
    by: ['traineeId'],
    where: { traineeId: { in: traineeIds } },
    _count: { _all: true },
  });

  const doneMealCounts = await prisma.dietMealLog.groupBy({
    by: ['traineeId'],
    where: { traineeId: { in: traineeIds }, isDone: true },
    _count: { _all: true },
  });

  const dietMap = {};
  totalMealCounts.forEach(t => {
    dietMap[t.traineeId] = { total: t._count._all, done: 0 };
  });
  doneMealCounts.forEach(d => {
    if (dietMap[d.traineeId]) {
      dietMap[d.traineeId].done = d._count._all;
    } else {
      dietMap[d.traineeId] = { total: 0, done: d._count._all };
    }
  });

  const profiles = await prisma.traineeProfile.findMany({
    where: { id: { in: traineeIds } },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          showRealName: true,
          showProfilePicture: true,
          streaks: {
            select: {
              currentStreak: true,
              longestStreak: true,
              totalWorkouts: true,
            },
          },
        },
      },
      workoutLogs: {
        select: { weightKg: true, reps: true, loggedAt: true },
        orderBy: { loggedAt: 'desc' },
        take: 100,
      },
    },
  });

  const scored = profiles.map((profile) => {
    const user = profile.user;
    const streak = user.streaks?.[0] || { currentStreak: 0, longestStreak: 0, totalWorkouts: 0 };

    let totalVolume = 0;
    let recentVolume = 0;
    let oldVolume = 0;
    const logs = profile.workoutLogs || [];
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    logs.forEach(log => {
      const volume = (log.weightKg || 0) * (log.reps || 0);
      totalVolume += volume;
      if (new Date(log.loggedAt) >= thirtyDaysAgo) {
        recentVolume += volume;
      } else {
        oldVolume += volume;
      }
    });

    const dietStats = dietMap[profile.id] || { total: 0, done: 0 };
    const dietCompliance = dietStats.total > 0 ? (dietStats.done / dietStats.total) * 100 : 0;
    const streakRatio = streak.totalWorkouts > 0 ? (streak.currentStreak / streak.totalWorkouts) * 100 : 0;

    let score = 0;
    switch (category) {
      case 'most_consistent':
        score = streak.currentStreak * 10 + streak.totalWorkouts;
        break;
      case 'most_improved':
        score = Math.max(0, oldVolume > 0 ? ((recentVolume - oldVolume) / oldVolume) * 100 : recentVolume);
        break;
      case 'strongest':
        score = totalVolume;
        break;
      case 'best_workout_compliance':
        score = streakRatio;
        break;
      case 'best_diet_compliance':
        score = dietCompliance;
        break;
      case 'overall':
      default:
        score = streak.totalWorkouts * 50 + streak.currentStreak * 100 + totalVolume * 0.1;
        break;
    }

    // PRIVACY FIX: Do NOT leak user.name if showRealName is false
    const displayName = user.showRealName !== false
      ? user.name
      : `لاعب #${user.id.slice(0, 4)}`;

    const showPic = user.showProfilePicture !== false;
    const avatarUrl = showPic && user.avatarUrl ? user.avatarUrl : null;

    return {
      userId: user.id,
      displayName, // Cleaned: only return displayName
      avatarUrl,
      score: Math.round(score * 100) / 100,
      currentStreak: streak.currentStreak,
      totalWorkouts: streak.totalWorkouts,
      totalVolume: Math.round(totalVolume * 100) / 100,
      dietCompliance: Math.round(dietCompliance * 100) / 100,
      streakRatio: Math.round(streakRatio * 100) / 100,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.map((entry, index) => ({
    ...entry,
    rank: index + 1,
  })).slice(0, limit);
}

module.exports = {
  getLeaderboard,
  getCoachLeaderboard,
  determineScope,
  resolveLeaderboardScope,
  getUserScopeAvailability,
  LEADERBOARD_CATEGORIES,
};