/**
 * Achievement Controller - manages the global achievement system
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cacheService = require('../services/cache.service');

const ACHIEVEMENT_SEEDS = [
  // Workout
  { key: 'first_workout', name: 'First Workout', nameAr: 'أول تمرين', description: 'Complete your first workout', descriptionAr: 'أكمل أول تمرين لك', category: 'workout', icon: '🏋️', svgIcon: 'achievement-workout', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 1 },
  { key: 'workouts_10', name: '10 Workouts', nameAr: '10 تمارين', description: 'Complete 10 workouts', descriptionAr: 'أكمل 10 تمارين', category: 'workout', icon: '💪', svgIcon: 'achievement-workout', goalValue: 10, xp: 100, rarity: 'common', badge: '🥉', rewardLabel: '100 XP', order: 2 },
  { key: 'workouts_25', name: '25 Workouts', nameAr: '25 تمرين', description: 'Complete 25 workouts', descriptionAr: 'أكمل 25 تمرين', category: 'workout', icon: '💪', svgIcon: 'achievement-workout', goalValue: 25, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 3 },
  { key: 'workouts_50', name: '50 Workouts', nameAr: '50 تمرين', description: 'Complete 50 workouts', descriptionAr: 'أكمل 50 تمرين', category: 'workout', icon: '🔥', svgIcon: 'achievement-workout', goalValue: 50, xp: 300, rarity: 'uncommon', badge: '🥈', rewardLabel: '300 XP', order: 4 },
  { key: 'workouts_100', name: '100 Workouts', nameAr: '100 تمرين', description: 'Complete 100 workouts', descriptionAr: 'أكمل 100 تمرين', category: 'workout', icon: '🏆', svgIcon: 'achievement-workout', goalValue: 100, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 5 },
  { key: 'workouts_250', name: '250 Workouts', nameAr: '250 تمرين', description: 'Complete 250 workouts', descriptionAr: 'أكمل 250 تمرين', category: 'workout', icon: '👑', svgIcon: 'achievement-workout', goalValue: 250, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 6 },
  // Diet
  { key: 'first_meal', name: 'First Meal', nameAr: 'أول وجبة', description: 'Log your first meal', descriptionAr: 'سجل أول وجبة لك', category: 'diet', icon: '🍽️', svgIcon: 'achievement-diet', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 7 },
  { key: 'perfect_diet_day', name: 'Perfect Diet Day', nameAr: 'يوم غذائي مثالي', description: 'Complete all meals in a day', descriptionAr: 'أكمل جميع الوجبات في يوم واحد', category: 'diet', icon: '🥗', svgIcon: 'achievement-diet', goalValue: 1, xp: 100, rarity: 'common', badge: '🥉', rewardLabel: '100 XP', order: 8 },
  { key: 'diet_days_7', name: '7 Diet Days', nameAr: '7 أيام غذائية', description: 'Complete 7 perfect diet days', descriptionAr: 'أكمل 7 أيام غذائية مثالية', category: 'diet', icon: '📊', svgIcon: 'achievement-diet', goalValue: 7, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 9 },
  { key: 'diet_days_30', name: '30 Diet Days', nameAr: '30 يوم غذائي', description: 'Complete 30 perfect diet days', descriptionAr: 'أكمل 30 يوم غذائي مثالي', category: 'diet', icon: '🏆', svgIcon: 'achievement-diet', goalValue: 30, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 10 },
  { key: 'diet_days_100', name: '100 Diet Days', nameAr: '100 يوم غذائي', description: 'Complete 100 perfect diet days', descriptionAr: 'أكمل 100 يوم غذائي مثالي', category: 'diet', icon: '👑', svgIcon: 'achievement-diet', goalValue: 100, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 11 },
  // Water
  { key: 'water_goal', name: 'Water Goal', nameAr: 'هدف الماء', description: 'Reach your daily water goal', descriptionAr: 'حقق هدفك اليومي من الماء', category: 'water', icon: '💧', svgIcon: 'achievement-water', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 12 },
  { key: 'water_goals_7', name: '7 Water Goals', nameAr: '7 أهداف ماء', description: 'Reach water goal 7 days in a row', descriptionAr: 'حقق هدف الماء 7 أيام متتالية', category: 'water', icon: '🚰', svgIcon: 'achievement-water', goalValue: 7, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 13 },
  { key: 'water_goals_30', name: '30 Water Goals', nameAr: '30 هدف ماء', description: 'Reach water goal 30 days', descriptionAr: 'حقق هدف الماء 30 يوم', category: 'water', icon: '🏆', svgIcon: 'achievement-water', goalValue: 30, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 14 },
  { key: 'water_goals_100', name: '100 Water Goals', nameAr: '100 هدف ماء', description: 'Reach water goal 100 days', descriptionAr: 'حقق هدف الماء 100 يوم', category: 'water', icon: '👑', svgIcon: 'achievement-water', goalValue: 100, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 15 },
  // Reminder
  { key: 'reminder_follower', name: 'Reminder Follower', nameAr: 'متابع التذكيرات', description: 'Follow workout reminders for a week', descriptionAr: 'تابع تذكيرات التمرين لمدة أسبوع', category: 'reminder', icon: '⏰', svgIcon: 'achievement-reminder', goalValue: 7, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 16 },
  { key: 'never_missed_workout', name: 'Never Missed Workout', nameAr: 'لم يفوت تمرين', description: 'Never miss a scheduled workout for 30 days', descriptionAr: 'لم تفوت أي تمرين مجدول لمدة 30 يوم', category: 'reminder', icon: '🎯', svgIcon: 'achievement-reminder', goalValue: 30, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 17 },
  // Consistency
  { key: 'streak_3', name: '3 Day Streak', nameAr: '3 أيام متتالية', description: 'Achieve a 3-day streak', descriptionAr: 'حقق 3 أيام متتالية', category: 'consistency', icon: '📅', svgIcon: 'achievement-consistency', goalValue: 3, xp: 100, rarity: 'common', badge: '🥉', rewardLabel: '100 XP', order: 18 },
  { key: 'streak_7', name: '7 Day Streak', nameAr: '7 أيام متتالية', description: 'Achieve a 7-day streak', descriptionAr: 'حقق 7 أيام متتالية', category: 'consistency', icon: '📅', svgIcon: 'achievement-consistency', goalValue: 7, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 19 },
  { key: 'streak_30', name: '30 Day Streak', nameAr: '30 يوم متتالي', description: 'Achieve a 30-day streak', descriptionAr: 'حقق 30 يوم متتالي', category: 'consistency', icon: '🔥', svgIcon: 'achievement-consistency', goalValue: 30, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 20 },
  { key: 'streak_100', name: '100 Day Streak', nameAr: '100 يوم متتالي', description: 'Achieve a 100-day streak', descriptionAr: 'حقق 100 يوم متتالي', category: 'consistency', icon: '👑', svgIcon: 'achievement-consistency', goalValue: 100, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 21 },
  // Strength
  { key: 'first_progressive_overload', name: 'First Progressive Overload', nameAr: 'أول زيادة تدريجية', description: 'Complete your first progressive overload', descriptionAr: 'أكمل أول زيادة تدريجية لك', category: 'strength', icon: '📈', svgIcon: 'achievement-strength', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 22 },
  { key: 'progressive_overloads_10', name: '10 Progressive Overloads', nameAr: '10 زيادات تدريجية', description: 'Complete 10 progressive overloads', descriptionAr: 'أكمل 10 زيادات تدريجية', category: 'strength', icon: '📈', svgIcon: 'achievement-strength', goalValue: 10, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 23 },
  { key: 'volume_1000kg', name: '1000kg Volume', nameAr: '1000 كجم حجم', description: 'Reach 1000kg total volume', descriptionAr: 'حقق 1000 كجم حجم إجمالي', category: 'strength', icon: '🏋️', svgIcon: 'achievement-strength', goalValue: 1000, xp: 300, rarity: 'uncommon', badge: '🥈', rewardLabel: '300 XP', order: 24 },
  { key: 'volume_5000kg', name: '5000kg Volume', nameAr: '5000 كجم حجم', description: 'Reach 5000kg total volume', descriptionAr: 'حقق 5000 كجم حجم إجمالي', category: 'strength', icon: '🏋️', svgIcon: 'achievement-strength', goalValue: 5000, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 25 },
  { key: 'volume_10000kg', name: '10000kg Volume', nameAr: '10000 كجم حجم', description: 'Reach 10000kg total volume', descriptionAr: 'حقق 10000 كجم حجم إجمالي', category: 'strength', icon: '🏆', svgIcon: 'achievement-strength', goalValue: 10000, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 26 },
  // Leaderboard
  { key: 'leaderboard_top10', name: 'Top 10', nameAr: 'أفضل 10', description: 'Reach top 10 on the leaderboard', descriptionAr: 'حقق أفضل 10 في لوحة المتصدرين', category: 'leaderboard', icon: '🏅', svgIcon: 'achievement-leaderboard', goalValue: 10, xp: 200, rarity: 'common', badge: '🥉', rewardLabel: '200 XP', order: 27 },
  { key: 'leaderboard_top5', name: 'Top 5', nameAr: 'أفضل 5', description: 'Reach top 5 on the leaderboard', descriptionAr: 'حقق أفضل 5 في لوحة المتصدرين', category: 'leaderboard', icon: '🏅', svgIcon: 'achievement-leaderboard', goalValue: 5, xp: 500, rarity: 'uncommon', badge: '🥈', rewardLabel: '500 XP', order: 28 },
  { key: 'leaderboard_top3', name: 'Top 3', nameAr: 'أفضل 3', description: 'Reach top 3 on the leaderboard', descriptionAr: 'حقق أفضل 3 في لوحة المتصدرين', category: 'leaderboard', icon: '🥉', svgIcon: 'achievement-leaderboard', goalValue: 3, xp: 1000, rarity: 'rare', badge: '🏅', rewardLabel: '1000 XP', order: 29 },
  { key: 'leaderboard_rank1', name: 'Rank #1', nameAr: 'المركز الأول', description: 'Reach rank #1 on the leaderboard', descriptionAr: 'حقق المركز الأول في لوحة المتصدرين', category: 'leaderboard', icon: '👑', svgIcon: 'achievement-champion', goalValue: 1, xp: 2000, rarity: 'legendary', badge: '👑', rewardLabel: '2000 XP', order: 30 },
  // Coach
  { key: 'first_coach', name: 'First Coach', nameAr: 'أول كوتش', description: 'Get assigned your first coach', descriptionAr: 'احصل على أول كوتش لك', category: 'coach', icon: '👨‍🏫', svgIcon: 'achievement-coach', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 31 },
  { key: 'first_completed_plan', name: 'First Completed Plan', nameAr: 'أول خطة مكتملة', description: 'Complete your first assigned plan', descriptionAr: 'أكمل أول خطة مخصصة لك', category: 'coach', icon: '📋', svgIcon: 'achievement-coach', goalValue: 1, xp: 100, rarity: 'common', badge: '🥉', rewardLabel: '100 XP', order: 32 },
  // Progress
  { key: 'first_progress_photo', name: 'First Progress Photo', nameAr: 'أول صورة تقدم', description: 'Upload your first progress photo', descriptionAr: 'ارفع أول صورة تقدم لك', category: 'progress', icon: '📸', svgIcon: 'achievement-progress', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 33 },
  { key: 'first_body_measurement', name: 'First Body Measurement', nameAr: 'أول قياس جسم', description: 'Record your first body measurement', descriptionAr: 'سجل أول قياس جسم لك', category: 'progress', icon: '📏', svgIcon: 'achievement-progress', goalValue: 1, xp: 50, rarity: 'common', badge: '🥉', rewardLabel: '50 XP', order: 34 },
  { key: 'weight_goal_reached', name: 'Weight Goal Reached', nameAr: 'هدف الوزن', description: 'Reach your weight goal', descriptionAr: 'حقق هدف الوزن الخاص بك', category: 'progress', icon: '🎯', svgIcon: 'achievement-progress', goalValue: 1, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 35 },
  { key: 'body_fat_goal', name: 'Body Fat Goal', nameAr: 'هدف الدهون', description: 'Reach your body fat goal', descriptionAr: 'حقق هدف نسبة الدهون', category: 'progress', icon: '📊', svgIcon: 'achievement-progress', goalValue: 1, xp: 500, rarity: 'rare', badge: '🏅', rewardLabel: '500 XP', order: 36 },
  // Special
  { key: 'first_week', name: 'First Week', nameAr: 'الأسبوع الأول', description: 'Complete your first week in the app', descriptionAr: 'أكمل أسبوعك الأول في التطبيق', category: 'special', icon: '🌟', svgIcon: 'achievement-special', goalValue: 7, xp: 100, rarity: 'common', badge: '🥉', rewardLabel: '100 XP', order: 37 },
  { key: 'first_month', name: 'First Month', nameAr: 'الشهر الأول', description: 'Complete your first month in the app', descriptionAr: 'أكمل شهرك الأول في التطبيق', category: 'special', icon: '🎉', svgIcon: 'achievement-special', goalValue: 30, xp: 300, rarity: 'uncommon', badge: '🥈', rewardLabel: '300 XP', order: 38 },
  { key: 'six_months', name: 'Six Months', nameAr: 'ستة أشهر', description: 'Complete six months in the app', descriptionAr: 'أكمل ستة أشهر في التطبيق', category: 'special', icon: '🎊', svgIcon: 'achievement-milestone', goalValue: 180, xp: 1000, rarity: 'epic', badge: '🎖️', rewardLabel: '1000 XP', order: 39 },
  { key: 'one_year', name: 'One Year', nameAr: 'سنة كاملة', description: 'Complete one year in the app', descriptionAr: 'أكمل سنة كاملة في التطبيق', category: 'special', icon: '🎂', svgIcon: 'achievement-milestone', goalValue: 365, xp: 2000, rarity: 'legendary', badge: '👑', rewardLabel: '2000 XP', order: 40 },
  // Champion
  { key: 'bench_pr', name: 'Bench PR', nameAr: 'رقم قياسي بنش', description: 'Set a new bench press personal record', descriptionAr: 'حقق رقم شخصي جديد في البنش بريس', category: 'champion', icon: '🏆', svgIcon: 'achievement-champion', goalValue: 1, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 41 },
  { key: 'squat_pr', name: 'Squat PR', nameAr: 'رقم قياسي سكوات', description: 'Set a new squat personal record', descriptionAr: 'حقق رقم شخصي جديد في السكوات', category: 'champion', icon: '🏆', svgIcon: 'achievement-champion', goalValue: 1, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 42 },
  { key: 'deadlift_pr', name: 'Deadlift PR', nameAr: 'رقم قياسي ديدليفت', description: 'Set a new deadlift personal record', descriptionAr: 'حقق رقم شخصي جديد في الديدليفت', category: 'champion', icon: '🏆', svgIcon: 'achievement-champion', goalValue: 1, xp: 200, rarity: 'uncommon', badge: '🥈', rewardLabel: '200 XP', order: 43 },
  { key: 'legend', name: 'Legend', nameAr: 'أسطورة', description: 'Unlock all achievements', descriptionAr: 'افتح جميع الإنجازات', category: 'champion', icon: '👑', svgIcon: 'achievement-champion', goalValue: 43, xp: 5000, rarity: 'legendary', badge: '👑', rewardLabel: '5000 XP', order: 44 },
];

const getMyAchievements = asyncHandler(async (req, res) => {
  // Phase 4 — per-user snapshot (auth user id scope). All achievement writes go
  // through checkAndUnlockAchievement, which invalidates this cache AFTER commit.
  const result = await cacheService.getOrSet(
    cacheService.keys.achievements(req.user.id, 'all'),
    async () => {
      const achievements = await prisma.achievement.findMany({
        where: { isActive: true },
        orderBy: { order: 'asc' },
      });

      const userAchievements = await prisma.userAchievement.findMany({
        where: { userId: req.user.id },
      });

      const uaMap = {};
      userAchievements.forEach(ua => { uaMap[ua.achievementId] = ua; });

      return achievements.map(a => {
        const ua = uaMap[a.id];
        return {
          id: a.id,
          key: a.key,
          name: a.name,
          nameAr: a.nameAr,
          description: a.description,
          descriptionAr: a.descriptionAr,
          category: a.category,
          icon: a.icon,
          goalValue: a.goalValue,
          rewardLabel: a.rewardLabel,
          order: a.order,
          progress: ua ? ua.progress : 0,
          unlocked: ua ? ua.unlocked : false,
          unlockedAt: ua ? ua.unlockedAt : null,
        };
      });
    },
    cacheService.ACHIEVEMENTS_TTL
  );

  success(res, result, 'Achievements loaded');
});

const getAchievementStats = asyncHandler(async (req, res) => {
  // Phase 4 — per-user aggregate (auth user id scope), invalidated centrally
  // by checkAndUnlockAchievement AFTER each write.
  const payload = await cacheService.getOrSet(
    cacheService.keys.achievements(req.user.id, 'stats'),
    async () => {
      const totalAchievements = await prisma.achievement.count({ where: { isActive: true } });
      const unlockedAchievements = await prisma.userAchievement.count({
        where: { userId: req.user.id, unlocked: true },
      });

      const categoryStats = await prisma.userAchievement.findMany({
        where: { userId: req.user.id, unlocked: true },
        include: { achievement: { select: { category: true } } },
      });

      const categoryMap = {};
      categoryStats.forEach(ua => {
        const cat = ua.achievement.category;
        if (!categoryMap[cat]) categoryMap[cat] = 0;
        categoryMap[cat]++;
      });

      return {
        total: totalAchievements,
        unlocked: unlockedAchievements,
        percentage: totalAchievements > 0 ? Math.round((unlockedAchievements / totalAchievements) * 100) : 0,
        categories: categoryMap,
      };
    },
    cacheService.ACHIEVEMENTS_TTL
  );

  success(res, payload, 'Achievement stats loaded');
});

const getAchievementById = asyncHandler(async (req, res) => {
  // Support both ID and key lookup
  const where = req.params.id.length > 20 
    ? { id: req.params.id }
    : { OR: [{ id: req.params.id }, { key: req.params.id }] };
  
  let achievement;
  if (where.OR) {
    achievement = await prisma.achievement.findFirst({ where });
  } else {
    achievement = await prisma.achievement.findUnique({ where });
  }

  if (!achievement) throw new AppError('Achievement not found', 404, 'NOT_FOUND');

  const ua = await prisma.userAchievement.findUnique({
    where: {
      userId_achievementId: {
        userId: req.user.id,
        achievementId: achievement.id,
      },
    },
  });

  // Calculate unlock percentage
  const totalUsers = await prisma.user.count({ where: { role: 'trainee' } });
  const unlockedUsers = await prisma.userAchievement.count({
    where: { achievementId: achievement.id, unlocked: true },
  });
  const unlockPercentage = totalUsers > 0 ? Math.round((unlockedUsers / totalUsers) * 100) : 0;

  success(res, {
    id: achievement.id,
    key: achievement.key,
    name: achievement.name,
    nameAr: achievement.nameAr,
    description: achievement.description,
    descriptionAr: achievement.descriptionAr,
    category: achievement.category,
    icon: achievement.icon,
    svgIcon: achievement.svgIcon,
    goalValue: achievement.goalValue,
    rewardLabel: achievement.rewardLabel,
    xp: achievement.xp,
    rarity: achievement.rarity,
    badge: achievement.badge,
    order: achievement.order,
    isActive: achievement.isActive,
    progress: ua ? ua.progress : 0,
    unlocked: ua ? ua.unlocked : false,
    unlockedAt: ua ? ua.unlockedAt : null,
    unlockPercentage,
  }, 'Achievement loaded');
});

const seedAchievements = asyncHandler(async (req, res) => {
  let created = 0;
  let updated = 0;

  for (const seed of ACHIEVEMENT_SEEDS) {
    const existing = await prisma.achievement.findUnique({ where: { key: seed.key } });
    if (existing) {
      await prisma.achievement.update({
        where: { key: seed.key },
        data: seed,
      });
      updated++;
    } else {
      await prisma.achievement.create({ data: seed });
      created++;
    }
  }

  success(res, { created, updated, total: ACHIEVEMENT_SEEDS.length }, 'Achievements seeded');
});

const createAchievement = asyncHandler(async (req, res) => {
  const { key, name, nameAr, description, descriptionAr, category, icon, goalValue, rewardLabel, xp, rarity, badge, order } = req.body;

  if (!key || !name || !category) {
    throw new AppError('Key, name, and category are required', 400, 'VALIDATION_ERROR');
  }

  const existing = await prisma.achievement.findUnique({ where: { key } });
  if (existing) throw new AppError('Achievement with this key already exists', 409, 'DUPLICATE');

  const achievement = await prisma.achievement.create({
    data: { key, name, nameAr, description, descriptionAr, category, icon, goalValue, rewardLabel, xp, rarity, badge, order },
  });

  success(res, achievement, 'Achievement created', 201);
});

/**
 * Check and unlock achievements for a user based on their actions
 * This is called from various services when relevant actions occur
 */
async function checkAndUnlockAchievement(userId, achievementKey, progressValue) {
  try {
    const achievement = await prisma.achievement.findUnique({ where: { key: achievementKey } });
    if (!achievement || !achievement.isActive) return null;

    let ua = await prisma.userAchievement.findUnique({
      where: {
        userId_achievementId: {
          userId,
          achievementId: achievement.id,
        },
      },
    });

    if (ua && ua.unlocked) return ua;

    const newProgress = Math.min(progressValue || 1, achievement.goalValue);
    const unlocked = newProgress >= achievement.goalValue;

    if (ua) {
      ua = await prisma.userAchievement.update({
        where: { id: ua.id },
        data: {
          progress: newProgress,
          unlocked,
          unlockedAt: unlocked ? new Date() : ua.unlockedAt,
        },
      });
    } else {
      ua = await prisma.userAchievement.create({
        data: {
          userId,
          achievementId: achievement.id,
          progress: newProgress,
          unlocked,
          unlockedAt: unlocked ? new Date() : null,
        },
      });
    }

    // Phase 4 — the user's achievements snapshot changed (AFTER the DB commit).
    try {
      await cacheService.invalidateAchievements(userId);
    } catch (cacheErr) {
      console.error('[Phase 4] achievements invalidation failed:', cacheErr.message);
    }

    // If newly unlocked, send notification and system message
    if (unlocked && (!ua.unlockedAt || new Date(ua.unlockedAt).getTime() >= new Date(Date.now() - 10000))) {
      try {
        // Sprint 17.11: create a modern per-user Notification via NotificationService.
        // The previous notificationBroadcast write used target 'trainees' which
        // broadcast the achievement to ALL trainees — a privacy bug. Now it flows
        // only to the specific user who unlocked it.
        const notificationService = require('../services/notification.service');
        try {
          await notificationService.notifyUser({
            userId,
            title: `🏆 ${achievement.nameAr || achievement.name}`,
            message: achievement.descriptionAr || achievement.description,
            category: 'system',
            priority: 'normal',
            actionUrl: `trainee-achievement-details.html?key=${encodeURIComponent(achievement.key)}`,
            metadata: { type: 'achievement', achievementKey: achievement.key, icon: achievement.icon },
          });
        } catch (err) {
          console.error('Achievement notification error:', err.message);
        }

        // Send system message
        const systemChatController = require('./system-chat.controller');
        try {
          if (systemChatController.sendSystemMessageToUser) {
            await systemChatController.sendSystemMessageToUser(
              userId,
              `🏆 **${achievement.nameAr || achievement.name}**\n${achievement.descriptionAr || achievement.description}`,
              'achievement',
              achievement.icon
            );
          }
        } catch (err) {
          console.error('Achievement system message error:', err.message);
        }
      } catch (err) {
        console.error('Achievement notification error:', err.message);
      }
    }

    return ua;
  } catch (err) {
    console.error('Achievement check error:', err.message);
    return null;
  }
}

module.exports = {
  getMyAchievements,
  getAchievementStats,
  getAchievementById,
  seedAchievements,
  createAchievement,
  checkAndUnlockAchievement,
};