const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { serializeDietPlan } = require('../utils/serializers');
const { getTraineeProfileForUser, coachCanAccessTrainee } = require('../utils/access');
const { assertOwnerCanAccessTrainee } = require('../middlewares/scopeGuard');
const { normalizeString, normalizeNumber } = require('../utils/helpers');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');
const { getOrCreateDirectChatForPair } = require('../utils/ownerChatAccess');

/**
 * Phase 2 — leaderboard invalidation after a diet-log write (best_diet_compliance
 * depends on meal completion ratios). Never throws away cache failures; only
 * called AFTER a successful DB commit.
 */
async function invalidateTraineeLeaderboards(traineeId) {
  try {
    await cacheService.invalidateLeaderboardForTrainee(traineeId);
  } catch (err) {
    console.error('[Phase 2] leaderboard invalidation failed:', err.message);
  }
}

/**
 * Phase 3 — diet/water writes alter the trainee progress payload. Never throws;
 * only called AFTER the DB commit.
 */
async function invalidateTraineeProgressCaches(traineeProfile) {
  try {
    if (!traineeProfile || !traineeProfile.userId) return;
    await cacheService.invalidateTraineeProgress(traineeProfile.userId);
  } catch (err) {
    console.error('[Phase 3] progress invalidation failed:', err.message);
  }
}

/** Task 2: gym-scope the owner/super_owner role on a trainee resource. */
async function scopeOwnerToTrainee(user, traineeId) {
  if (!user || traineeId === undefined || traineeId === null) return;
  if (user.role === 'owner' || user.role === 'super_owner') {
    await assertOwnerCanAccessTrainee({ ownerUserId: user.id, role: user.role, traineeId });
  }
}

const createDietPlan = asyncHandler(async (req, res) => {
  const { traineeId, title, coachNote } = req.body;

  const trainee = await prisma.traineeProfile.findUnique({ where: { id: traineeId } });
  if (!trainee) throw new AppError('Trainee not found', 404, 'NOT_FOUND');

  await scopeOwnerToTrainee(req.user, traineeId);

  if (req.user.role === 'coach') {
    const access = await coachCanAccessTrainee(req.user.id, traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  await prisma.dietPlan.updateMany({
    where: { traineeId, isActive: true },
    data: { isActive: false },
  });

  const plan = await prisma.dietPlan.create({
    data: {
      traineeId,
      title: normalizeString(title),
      coachNote: normalizeString(coachNote),
      isActive: true,
    },
    include: { days: { include: { meals: true } } },
  });

  success(res, serializeDietPlan(plan), 'Diet plan created', 201);
});

const addDietDay = asyncHandler(async (req, res) => {
  const { dietPlanId } = req.params;
  const body = req.body;

  const plan = await prisma.dietPlan.findUnique({ where: { id: dietPlanId } });
  if (!plan) throw new AppError('Diet plan not found', 404, 'NOT_FOUND');

  await scopeOwnerToTrainee(req.user, plan.traineeId);

  if (req.user.role === 'coach') {
    const access = await coachCanAccessTrainee(req.user.id, plan.traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const day = await prisma.dietDay.create({
    data: {
      dietPlanId,
      dayNumber: normalizeNumber(body.dayNumber) || 1,
      title: normalizeString(body.title) || 'Day',
      type: normalizeString(body.type) || 'regular',
      proteinGoal: normalizeNumber(body.proteinGoal),
      carbsGoal: normalizeNumber(body.carbsGoal),
      fatsGoal: normalizeNumber(body.fatsGoal),
      waterGoalL: normalizeNumber(body.waterGoalL),
    },
    include: { meals: true },
  });

  success(res, day, 'Diet day created', 201);
});

const addDietMeal = asyncHandler(async (req, res) => {
  const { dietDayId } = req.params;
  const body = req.body;

  const day = await prisma.dietDay.findUnique({
    where: { id: dietDayId },
    include: { dietPlan: true },
  });

  if (!day) throw new AppError('Diet day not found', 404, 'NOT_FOUND');

  await scopeOwnerToTrainee(req.user, day.dietPlan.traineeId);

  if (req.user.role === 'coach') {
    const access = await coachCanAccessTrainee(req.user.id, day.dietPlan.traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const source = String(body.source || 'regular');
  if (!['regular', 'store'].includes(source)) {
    throw new AppError('Invalid meal source. Must be "regular" or "store"', 400, 'VALIDATION_ERROR');
  }

  const items = Array.isArray(body.items)
    ? body.items.map((item) => String(item).trim()).filter(Boolean)
    : [];

  let storeProductId = null;
  let storeSnapshot = null;

  if (source === 'store') {
    storeProductId = String(body.storeProductId || '').trim() || null;
    if (!storeProductId) {
      throw new AppError('storeProductId is required for store meals', 400, 'VALIDATION_ERROR');
    }

    const product = await prisma.storeProduct.findFirst({
      where: { id: storeProductId, isActive: true, deletedAt: null },
      include: { category: true },
    });
    if (!product) {
      throw new AppError('Store product not found or unavailable', 404, 'NOT_FOUND');
    }

    storeSnapshot = {
      name: product.name,
      nameAr: product.category?.nameAr || product.category?.name,
      price: Number(product.discountedPrice != null ? product.discountedPrice : product.priceBeforeDiscount),
      imageUrl: product.imageUrl || null,
      categoryKey: product.category?.key || null,
      categoryName: product.category?.name || null,
    };
  }

  const meal = await prisma.dietMeal.create({
    data: {
      dietDayId,
      title: normalizeString(body.title),
      time: normalizeString(body.time),
      source,
      storeProductId,
      storeSnapshot,
      items,
      protein: normalizeNumber(body.protein),
      carbs: normalizeNumber(body.carbs),
      fats: normalizeNumber(body.fats),
      waterLiters: normalizeNumber(body.waterLiters),
    },
  });

  success(res, meal, 'Meal created', 201);
});

const getMyDiet = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const plan = await prisma.dietPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: { days: { include: { meals: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (!plan) throw new AppError('No active diet plan', 404, 'NOT_FOUND');

  const mealLogs = await prisma.dietMealLog.findMany({
    where: { traineeId: traineeProfile.id, isDone: true },
  });

  const skippedMeals = await prisma.dietMealSkip.findMany({
    where: { traineeId: traineeProfile.id },
  });

  const waterLogs = await prisma.waterLog.findMany({
    where: { traineeId: traineeProfile.id },
    orderBy: { loggedAt: 'desc' },
  });

  success(res, {
    plan: serializeDietPlan(plan, mealLogs),
    skippedMeals,
    waterLogs,
  }, 'Diet loaded');
});

const markMealDone = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  const { mealId } = req.params;

  const log = await prisma.dietMealLog.upsert({
    where: {
      traineeId_mealId: {
        traineeId: traineeProfile.id,
        mealId,
      },
    },
    update: { isDone: true, eatenAt: new Date() },
    create: {
      traineeId: traineeProfile.id,
      mealId,
      isDone: true,
    },
  });

  // Fire achievement hook
  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onMealCompleted(req.user.id, traineeProfile.id);
  } catch (err) {
    console.error('Meal achievement hook error:', err.message);
  }

  // Phase 2 — diet log changed -> best_diet_compliance leaderboards affected
  await invalidateTraineeLeaderboards(traineeProfile.id);

  // Phase 3 — meal completion changes the progress payload.
  await invalidateTraineeProgressCaches(traineeProfile);

  // Phase 5 — a meal completion changes the coach dashboard counters
  // (todayMeals) for every active coach of this trainee (AFTER the commit).
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, log, 'Meal marked as done');
});

const markMealUndo = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  const { mealId } = req.params;

  const log = await prisma.dietMealLog.updateMany({
    where: { traineeId: traineeProfile.id, mealId },
    data: { isDone: false },
  });

  // Phase 2 — diet log changed -> best_diet_compliance leaderboards affected
  await invalidateTraineeLeaderboards(traineeProfile.id);

  // Phase 3 — meal completion changes the progress payload.
  await invalidateTraineeProgressCaches(traineeProfile);

  // Phase 5 — an undone meal changes the coach dashboard counters
  // (todayMeals) for every active coach of this trainee (AFTER the commit).
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, log, 'Meal marked as not done');
});

const skipMeal = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  const { mealId } = req.params;
  const { reason, customReason } = req.body;

  if (!reason) throw new AppError('Reason is required to skip a meal', 400, 'VALIDATION_ERROR');

  const validReasons = ['not_hungry', 'no_time', 'food_unavailable', 'travelling', 'forgot', 'other'];
  if (!validReasons.includes(reason)) throw new AppError('Invalid skip reason', 400, 'VALIDATION_ERROR');

  if (reason === 'other' && !customReason) {
    throw new AppError('Custom reason required when selecting "Other"', 400, 'VALIDATION_ERROR');
  }

  const skip = await prisma.dietMealSkip.upsert({
    where: {
      traineeId_mealId: {
        traineeId: traineeProfile.id,
        mealId,
      },
    },
    update: { reason, customReason: customReason || null, skippedAt: new Date() },
    create: {
      traineeId: traineeProfile.id,
      mealId,
      reason,
      customReason: customReason || null,
    },
    include: {
      meal: {
        include: {
          dietDay: {
            include: { dietPlan: true }
          }
        }
      }
    },
  });

  // Notify coach about skipped meal
  const coachRelation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: { coach: { include: { user: true } } },
  });

  if (coachRelation) {
    const skipCount = await prisma.dietMealSkip.count({
      where: { traineeId: traineeProfile.id },
    });
    
    const reasonLabels = {
      not_hungry: 'Not Hungry',
      no_time: 'No Time',
      travelling: 'Travelling',
      food_unavailable: 'Food Unavailable',
      forgot: 'Forgot',
      other: customReason || 'Other'
    };

    // Sprint 17.11: create a modern per-user Notification via NotificationService.
    // The previous notificationBroadcast write used target `user:${coachId}` which
    // is NEVER readable by the legacy /notifications/mine endpoint, so the coach
    // never saw the meal-skip notification. Now it flows into the Notification Center.
    try {
      const notificationService = require('../services/notification.service');
      await notificationService.notifyUser({
        userId: coachRelation.coach.user.id,
        title: `⏭ Meal Skipped - ${req.user.name}`,
        message: `Skipped: ${skip.meal?.title || 'Meal'} | Reason: ${reasonLabels[reason] || reason} | Time: ${new Date().toLocaleTimeString('ar-EG')} | Repeated skips: ${skipCount}`,
        category: 'trainees',
        priority: 'normal',
        metadata: { type: 'meal_skipped', traineeId: req.user.id, mealId: skip.mealId },
      });
    } catch (notifErr) {
      console.error('[Sprint 17.11] Meal-skip notification error:', notifErr.message);
    }
  }

  // Phase 2 — skipped meal changes the diet compliance ratio -> invalidate
  await invalidateTraineeLeaderboards(traineeProfile.id);

  // Phase 3 — skipped meal changes the progress payload.
  await invalidateTraineeProgressCaches(traineeProfile);

  // Phase 5 — a skipped meal changes the coach dashboard counters
  // (skippedMeals) for every active coach of this trainee (AFTER the commit).
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, skip, 'Meal skipped - coach notified', 201);
});

/**
 * POST /diet/plans/meal-check/:mealId  (trainee)
 * Daily meal-check popup answer "عكيت" (cheated):
 *  - logs the meal as done (same DietMealLog path as markMealDone),
 *  - sends the ACTIVE coach a chat message from this trainee:
 *    "🚨 عكفت في وجبة X وكلت: Y".
 * Part of the optional meal-check feature — gated per trainee by
 * TraineeProfile.mealCheckEnabled (package/subscription driven, default ON).
 */
const mealCheck = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  if (traineeProfile.mealCheckEnabled === false) {
    throw new AppError('Meal check is disabled for this package', 403, 'MEAL_CHECK_DISABLED');
  }

  const { mealId } = req.params;
  const cheatedWith = String(req.body?.cheatedWith || '').trim();
  if (!cheatedWith || cheatedWith.length < 2 || cheatedWith.length > 500) {
    throw new AppError('Tell us what you ate (2-500 characters)', 400, 'VALIDATION_ERROR');
  }

  // The meal must belong to THIS trainee's active plan.
  const meal = await prisma.dietMeal.findFirst({
    where: { id: mealId, dietDay: { dietPlan: { traineeId: traineeProfile.id, isActive: true } } },
  });
  if (!meal) throw new AppError('Meal not found', 404, 'NOT_FOUND');

  // Same completion path as "إكمال الوجبة" so stats/achievements stay consistent.
  const log = await prisma.dietMealLog.upsert({
    where: { traineeId_mealId: { traineeId: traineeProfile.id, mealId } },
    update: { isDone: true, eatenAt: new Date() },
    create: { traineeId: traineeProfile.id, mealId, isDone: true },
  });

  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onMealCompleted(req.user.id, traineeProfile.id);
  } catch (err) {
    console.error('Meal achievement hook error:', err.message);
  }
  await invalidateTraineeLeaderboards(traineeProfile.id);
  await invalidateTraineeProgressCaches(traineeProfile);
  try {
    await cacheService.invalidateCoachDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

  // Notify the active coach in the trainee <-> coach DIRECT chat.
  let coachNotified = false;
  const relation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: { coach: { include: { user: true } } },
  });

  if (relation) {
    try {
      const coachUserId = relation.coach.user.id;
      const traineeUserId = req.user.id;
      const conversation = await getOrCreateDirectChatForPair(coachUserId, traineeUserId);
      const messageText = `🚨 عكفت في وجبة "${meal.title || 'وجبة'}" وكلت: ${cheatedWith}`;

      await prisma.$transaction(async (tx) => {
        const msg = await tx.chatMessage.create({
          data: {
            conversationId: conversation.id,
            senderId: traineeUserId,
            receiverId: coachUserId,
            message: messageText,
            messageType: 'text',
            isRead: false,
          },
        });
        await tx.conversation.update({
          where: { id: conversation.id },
          data: { lastMessageAt: msg.createdAt },
        });
      });
      coachNotified = true;
    } catch (chatErr) {
      console.error('[meal-check] coach chat message failed:', chatErr.message);
    }
  }

  success(res, { logged: true, coachNotified },
    coachNotified ? 'Cheat logged - coach notified' : 'Cheat logged (no active coach)', 201);
});

const getSkippedMeals = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  if (req.user.role === 'coach') {
    const access = await coachCanAccessTrainee(req.user.id, traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const { page, limit, skip, take } = parsePagination(req.query);

  const [skippedMeals, total] = await Promise.all([
    prisma.dietMealSkip.findMany({
      where: { traineeId },
      skip,
      take,
      include: {
        meal: {
          include: {
            dietDay: {
              include: { dietPlan: true }
            }
          }
        }
      },
      orderBy: { skippedAt: 'desc' },
    }),
    prisma.dietMealSkip.count({ where: { traineeId } }),
  ]);

  success(res, skippedMeals, 'Skipped meals loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

const logWater = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');
  const { amountLiters } = req.body;

  const log = await prisma.waterLog.create({
    data: {
      traineeId: traineeProfile.id,
      amountLiters: normalizeNumber(amountLiters) || 0.25,
    },
  });

  // Fire achievement hook
  try {
    const achievementService = require('../services/achievement.service');
    await achievementService.onWaterLogged(req.user.id, traineeProfile.id);
  } catch (err) {
    console.error('Water achievement hook error:', err.message);
  }

  // Phase 3 — water changes the progress payload.
  await invalidateTraineeProgressCaches(traineeProfile);

  // Phase 4 — water log changed -> daily water status snapshot stale.
  try {
    await cacheService.invalidateUserSummaryCaches(traineeProfile.userId);
  } catch (cacheErr) {
    console.error('[Phase 4] water status invalidation failed:', cacheErr.message);
  }

  success(res, log, 'Water logged', 201);
});

const getTraineeDiet = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  if (req.user.role === 'coach') {
    const access = await coachCanAccessTrainee(req.user.id, traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const plan = await prisma.dietPlan.findFirst({
    where: { traineeId, isActive: true },
    include: { days: { include: { meals: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (!plan) throw new AppError('No diet plan', 404, 'NOT_FOUND');

  const mealLogs = await prisma.dietMealLog.findMany({
    where: { traineeId, isDone: true },
  });

  const skippedMeals = await prisma.dietMealSkip.findMany({
    where: { traineeId },
    orderBy: { skippedAt: 'desc' },
  });

  const waterLogs = await prisma.waterLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
  });

  success(res, {
    plan: serializeDietPlan(plan, mealLogs),
    skippedMeals,
    waterLogs,
  }, 'Trainee diet loaded');
});

module.exports = {
  createDietPlan,
  addDietDay,
  addDietMeal,
  getMyDiet,
  markMealDone,
  markMealUndo,
  skipMeal,
  mealCheck,
  getSkippedMeals,
  logWater,
  getTraineeDiet,
};