/**
 * Achievement Service - Integrates achievement checks into all relevant events
 * Called from controllers when actions occur
 */
const prisma = require('../config/prisma');
const cacheService = require('../services/cache.service');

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

    // Phase 5 — the achievement snapshot/list changed for this user. Invalidate
    // AFTER the successful DB write (never throws; a cache failure must never
    // break an achievement check).
    try {
      await cacheService.invalidateAchievements(userId);
    } catch (cacheErr) {
      console.error('Achievement cache invalidation error:', cacheErr.message);
    }

    if (unlocked) {
      await _notifyAchievementUnlock(userId, achievement);
    }

    return ua;
  } catch (err) {
    console.error('Achievement check error:', err.message);
    return null;
  }
}

async function _notifyAchievementUnlock(userId, achievement) {
  try {
    // Send system message
    const systemChatService = require('./system-chat.service');
    await systemChatService.sendToUser(
      userId,
      `🏆 **${achievement.nameAr || achievement.name}**\n${achievement.descriptionAr || achievement.description}`,
      'achievement',
      achievement.icon
    );

    // Sprint 17.11: create a modern per-user Notification via NotificationService.
    // The previous notificationBroadcast write used target `user:${userId}` which
    // is NEVER readable by the legacy /notifications/mine endpoint, so the
    // achievement notification was effectively dead. Now it flows into the
    // Notification Center.
    const notificationService = require('./notification.service');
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
}

// ================= INTEGRATION HOOKS =================

async function onWorkoutCompleted(traineeUserId, traineeProfileId, sessionData = {}) {
  // Count total completed workouts
  const completedCount = await prisma.workoutSession.count({
    where: { traineeId: traineeProfileId, status: 'completed' },
  });

  // Workout milestones
  await checkAndUnlockAchievement(traineeUserId, 'first_workout', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_5', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_10', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_25', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_50', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_100', completedCount);
  await checkAndUnlockAchievement(traineeUserId, 'workouts_250', completedCount);

  // Finish all exercises check
  if (sessionData.allExercisesCompleted) {
    await checkAndUnlockAchievement(traineeUserId, 'finish_all_exercises', 1);
  }

  // No skipped sets check
  if (sessionData.noSkippedSets) {
    await checkAndUnlockAchievement(traineeUserId, 'no_skipped_sets', 1);
  }

  // Workout under time goal
  if (sessionData.underTimeGoal) {
    await checkAndUnlockAchievement(traineeUserId, 'workout_under_time', 1);
  }

  // Check volume achievement (Heavy Lifter)
  const session = await prisma.workoutSession.findFirst({
    where: { traineeId: traineeProfileId, status: 'completed' },
    orderBy: { completedAt: 'desc' },
  });
  if (session && session.totalVolume >= 1000) {
    await checkAndUnlockAchievement(traineeUserId, 'heavy_lifter', 1000);
  }

  // Check workout hour for Early Bird / Night Owl
  const now = new Date();
  const hour = now.getHours();
  if (hour < 7 && hour >= 0) {
    await checkAndUnlockAchievement(traineeUserId, 'early_bird', 1);
  }
  if (hour >= 22 || hour < 4) {
    await checkAndUnlockAchievement(traineeUserId, 'night_owl', 1);
  }

  // Check holiday
  const dayOfWeek = now.getDay();
  if (dayOfWeek === 5 || dayOfWeek === 6) { // Fri/Sat in Egypt
    await checkAndUnlockAchievement(traineeUserId, 'weekend_warrior', 1);
  }

  // Send system message for workout completion
  const systemChatService = require('./system-chat.service');
  await systemChatService.sendToUser(
    traineeUserId,
    `💪 **تم التمرين بنجاح!**\nالتمرين رقم ${completedCount} مكتمل. استمر في التقدم! 🔥`,
    'workout_reminder',
    '💪'
  );
}

async function onMealCompleted(traineeUserId, traineeProfileId) {
  // First Meal
  const mealCount = await prisma.dietMealLog.count({
    where: { traineeId: traineeProfileId, isDone: true },
  });
  await checkAndUnlockAchievement(traineeUserId, 'first_meal', mealCount);

  // Check perfect diet day (all meals completed today)
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);
  
  const todayMeals = await prisma.dietMealLog.findMany({
    where: {
      traineeId: traineeProfileId,
      eatenAt: { gte: todayStart, lte: todayEnd },
    },
  });

  if (todayMeals.length > 0 && todayMeals.every(m => m.isDone)) {
    await checkAndUnlockAchievement(traineeUserId, 'perfect_diet_day', 1);
    
    // Count perfect diet days
    const perfectDays = await _countPerfectDietDays(traineeProfileId);
    await checkAndUnlockAchievement(traineeUserId, 'diet_days_7', perfectDays);
  }
}

async function onWaterLogged(traineeUserId, traineeProfileId) {
  const settings = await prisma.traineeSettings.findUnique({
    where: { traineeId: traineeProfileId },
  });
  const waterGoal = settings?.waterGoalL || 3.0;

  // Check if water goal reached today
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

  const todayWater = await prisma.waterLog.findMany({
    where: {
      traineeId: traineeProfileId,
      loggedAt: { gte: todayStart, lte: todayEnd },
    },
  });

  const totalToday = todayWater.reduce((s, w) => s + (w.amountLiters || 0), 0);
  if (totalToday >= waterGoal) {
    await checkAndUnlockAchievement(traineeUserId, 'water_goal', 1);

    // Count consecutive water goals
    const waterGoalDays = await _countConsecutiveWaterGoals(traineeProfileId, waterGoal);
    await checkAndUnlockAchievement(traineeUserId, 'water_goals_7', waterGoalDays);
  }
}

async function onProgressiveOverload(traineeUserId, traineeProfileId) {
  const overloadCount = await prisma.progressiveOverloadLog.count({
    where: { traineeId: traineeProfileId, approved: true },
  });
  await checkAndUnlockAchievement(traineeUserId, 'first_progressive_overload', overloadCount);
}

async function onStreakUpdated(traineeUserId, traineeProfileId, currentStreak) {
  await checkAndUnlockAchievement(traineeUserId, 'streak_3', currentStreak);
  await checkAndUnlockAchievement(traineeUserId, 'streak_7', currentStreak);
  await checkAndUnlockAchievement(traineeUserId, 'streak_30', currentStreak);
}

async function onLeaderboardRanked(traineeUserId, rank) {
  await checkAndUnlockAchievement(traineeUserId, 'leaderboard_top10', rank <= 10 ? 10 : 0);
  await checkAndUnlockAchievement(traineeUserId, 'leaderboard_top3', rank <= 3 ? 3 : 0);
  await checkAndUnlockAchievement(traineeUserId, 'leaderboard_rank1', rank === 1 ? 1 : 0);
}

async function onCoachAssigned(traineeUserId) {
  await checkAndUnlockAchievement(traineeUserId, 'first_coach', 1);
}

async function onPlanCompleted(traineeUserId, traineeProfileId) {
  const completedPlans = await prisma.assignedPlan.count({
    where: { traineeId: traineeProfileId, isActive: false },
  });
  await checkAndUnlockAchievement(traineeUserId, 'first_completed_plan', completedPlans + 1);
}

async function onProgressPhotoAdded(traineeUserId) {
  await checkAndUnlockAchievement(traineeUserId, 'first_progress_photo', 1);
}

async function onBodyMeasurementAdded(traineeUserId) {
  await checkAndUnlockAchievement(traineeUserId, 'first_body_measurement', 1);
}

async function onUserAge(traineeUserId, daysSinceRegistration) {
  await checkAndUnlockAchievement(traineeUserId, 'first_week', daysSinceRegistration);
  await checkAndUnlockAchievement(traineeUserId, 'first_month', daysSinceRegistration);
  await checkAndUnlockAchievement(traineeUserId, 'six_months', daysSinceRegistration);
  await checkAndUnlockAchievement(traineeUserId, 'one_year', daysSinceRegistration);
}

async function onReminderFollowed(traineeUserId, traineeProfileId) {
  const reminderLogs = await prisma.reminderLog.count({
    where: {
      traineeId: traineeProfileId,
      workoutStarted: true,
    },
  });
  await checkAndUnlockAchievement(traineeUserId, 'reminder_follower', reminderLogs);

  const neverMissed = await prisma.reminderLog.count({
    where: {
      traineeId: traineeProfileId,
      reminderSent: true,
      workoutStarted: true,
    },
  });
  await checkAndUnlockAchievement(traineeUserId, 'never_missed_workout', neverMissed);
}

// ================= HELPERS =================

async function _countPerfectDietDays(traineeProfileId) {
  const logs = await prisma.dietMealLog.findMany({
    where: { traineeId: traineeProfileId },
    orderBy: { eatenAt: 'desc' },
  });

  const dayMap = {};
  logs.forEach(l => {
    if (!l.eatenAt) return;
    const day = l.eatenAt.toISOString().slice(0, 10);
    if (!dayMap[day]) dayMap[day] = { total: 0, done: 0 };
    dayMap[day].total++;
    if (l.isDone) dayMap[day].done++;
  });

  let perfectDays = 0;
  Object.values(dayMap).forEach(d => {
    if (d.total > 0 && d.done === d.total) perfectDays++;
  });

  return perfectDays;
}

async function _countConsecutiveWaterGoals(traineeProfileId, goal) {
  const logs = await prisma.waterLog.findMany({
    where: { traineeId: traineeProfileId },
    orderBy: { loggedAt: 'desc' },
  });

  const dayMap = {};
  logs.forEach(l => {
    const day = l.loggedAt.toISOString().slice(0, 10);
    if (!dayMap[day]) dayMap[day] = 0;
    dayMap[day] += l.amountLiters || 0;
  });

  let consecutive = 0;
  const sortedDays = Object.keys(dayMap).sort().reverse();
  for (const day of sortedDays) {
    if (dayMap[day] >= goal) consecutive++;
    else break;
  }

  return consecutive;
}

module.exports = {
  checkAndUnlockAchievement,
  onWorkoutCompleted,
  onMealCompleted,
  onWaterLogged,
  onProgressiveOverload,
  onStreakUpdated,
  onLeaderboardRanked,
  onCoachAssigned,
  onPlanCompleted,
  onProgressPhotoAdded,
  onBodyMeasurementAdded,
  onUserAge,
  onReminderFollowed,
};