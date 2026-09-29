/**
 * Weekly Summary Service - generates weekly summaries for trainees and coaches
 */
const prisma = require('../config/prisma');
const scoreService = require('./overall-score.service');

async function generateTraineeWeeklySummary(traineeProfileId, userId, weekStart, weekEnd) {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { id: traineeProfileId },
    include: {
      user: true,
      coachRelations: {
        where: { status: 'active' },
        include: { coach: { include: { user: true } } },
        take: 1,
      },
    },
  });
  if (!traineeProfile) return null;

  // Reminder stats
  const reminderService = require('./reminder.service');
  const reminderAdherence = await reminderService.getReminderAdherence(traineeProfileId, weekStart, weekEnd);
  const reminderAnalytics = await reminderService.getReminderAnalytics(traineeProfileId, weekStart, weekEnd);

  // Workout stats
  const workoutSessions = await prisma.workoutSession.findMany({
    where: {
      traineeId: traineeProfileId,
      startedAt: { gte: weekStart, lte: weekEnd },
    },
  });

  const completedSessions = workoutSessions.filter(s => s.status === 'completed');
  const totalSessions = workoutSessions.length;
  const missedSessions = Math.max(0, 6 - completedSessions.length); // Assuming 6 planned

  const progressiveOverloadCount = await prisma.progressiveOverloadLog.count({
    where: {
      traineeId: traineeProfileId,
      createdAt: { gte: weekStart, lte: weekEnd },
      approved: true,
    },
  });

  const avgDuration = completedSessions.length
    ? Math.round(completedSessions.reduce((s, session) => s + (session.totalTimeSeconds || 0), 0) / completedSessions.length / 60)
    : 0;

  const avgRestTime = 90; // Default placeholder - would need more detailed logging

  // Diet stats
  const mealLogs = await prisma.dietMealLog.findMany({
    where: {
      traineeId: traineeProfileId,
      eatenAt: { gte: weekStart, lte: weekEnd },
    },
  });

  const skippedMeals = await prisma.dietMealSkip.findMany({
    where: {
      traineeId: traineeProfileId,
      skippedAt: { gte: weekStart, lte: weekEnd },
    },
    include: { meal: true },
  });

  const mealsCompleted = mealLogs.filter(m => m.isDone).length;
  const totalMeals = mealLogs.length + skippedMeals.length;

  // Skip reasons summary
  const skipReasons = {};
  skippedMeals.forEach(sm => {
    skipReasons[sm.reason] = (skipReasons[sm.reason] || 0) + 1;
  });

  // Avg macros
  const logsWithMeals = await prisma.dietMealLog.findMany({
    where: {
      traineeId: traineeProfileId,
      eatenAt: { gte: weekStart, lte: weekEnd },
      isDone: true,
    },
    include: { meal: true },
  });

  let totalProtein = 0, totalCalories = 0;
  logsWithMeals.forEach(l => {
    totalProtein += l.meal.protein || 0;
    totalCalories += ((l.meal.protein || 0) * 4) + ((l.meal.carbs || 0) * 4) + ((l.meal.fats || 0) * 9);
  });
  const avgProtein = logsWithMeals.length ? Math.round(totalProtein / 7) : 0;
  const avgCalories = logsWithMeals.length ? Math.round(totalCalories / 7) : 0;

  // Water average
  const waterLogs = await prisma.waterLog.findMany({
    where: {
      traineeId: traineeProfileId,
      loggedAt: { gte: weekStart, lte: weekEnd },
    },
  });
  const totalWater = waterLogs.reduce((s, w) => s + (w.amountLiters || 0), 0);
  const avgWater = Math.round(totalWater / 7 * 100) / 100;

  // Weight & strength
  const firstLog = await prisma.workoutLog.findFirst({
    where: { traineeId: traineeProfileId },
    orderBy: { loggedAt: 'asc' },
  });
  const lastLog = await prisma.workoutLog.findFirst({
    where: { traineeId: traineeProfileId },
    orderBy: { loggedAt: 'desc' },
    include: { exercise: true },
  });

  // Overall score
  const overallScore = await prisma.overallScore.findFirst({
    where: { traineeId: traineeProfileId, weekStart, weekEnd },
    orderBy: { createdAt: 'desc' },
  });

  // Leaderboard rank
  const gymLink = await prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfileId },
    include: { gym: true },
  });

  let leaderboardRank = '—';
  if (gymLink) {
    const scores = await scoreService.getLeaderboardScores(gymLink.gymId, weekStart, weekEnd);
    const idx = scores.findIndex(s => s.userId === userId);
    if (idx >= 0) leaderboardRank = `#${idx + 1}`;
  }

  // Strength increase
  let strengthIncrease = '—';
  if (firstLog && lastLog && firstLog.weightKg && lastLog.weightKg) {
    const diff = lastLog.weightKg - firstLog.weightKg;
    strengthIncrease = diff > 0 ? `+${diff.toFixed(1)}kg` : diff < 0 ? `${diff.toFixed(1)}kg` : '0';
  }

  // Generate personal message
  const messages = [
    'استمر في العمل الجاد! كل أسبوع أنت تقترب أكثر من هدفك. 💪',
    'أنت تبني عادات رائعة! حافظ على هذا الزخم. 🔥',
    'التقدم ليس خطياً، لكنك على الطريق الصحيح! استمر. 🌟',
    'كل تكرار وكل وجبة تقربك من نسختك الأفضل. استمر! ⚡',
    'النجاح هو مجموع الجهود الصغيرة المتكررة يوماً بعد يوم. استمر! 🎯',
    'أنت أقوى مما تعتقد! استمر في دفع حدودك. 🚀',
    'الانضباط هو الجسر بين الأهداف والإنجازات. أنت تصنع الفرق! 👑',
  ];
  const personalMessage = messages[Math.floor(Math.random() * messages.length)];

  // Workout adherence
  const workoutAdherence = totalSessions > 0
    ? Math.round((completedSessions.length / Math.max(6, totalSessions)) * 100)
    : 0;

  const summary = {
    weekStart: weekStart.toISOString().slice(0, 10),
    weekEnd: weekEnd.toISOString().slice(0, 10),
    type: 'trainee_weekly',
    workout: {
      completedWorkouts: completedSessions.length,
      missedWorkouts: missedSessions,
      totalSessions,
      workoutAdherence: `${workoutAdherence}%`,
      progressiveOverloadCount,
      averageWorkoutDuration: `${avgDuration} دقيقة`,
      averageRestTime: `${avgRestTime} ثانية`,
    },
    diet: {
      mealsCompleted,
      mealsSkipped: skippedMeals.length,
      totalMeals,
      skipReasonsSummary: skipReasons,
      proteinAverage: `${avgProtein}g`,
      caloriesAverage: `${avgCalories} kcal`,
      waterAverage: `${avgWater}L`,
    },
    progress: {
      weight: traineeProfile.weightKg ? `${traineeProfile.weightKg}kg` : '—',
      strengthIncrease,
      consistency: `${traineeProfile.user?.streaks?.[0]?.currentStreak || 0} يوم`,
      overallScore: overallScore?.score || 0,
      leaderboardRank,
    },
    reminders: {
      adherence: reminderAdherence !== null ? `${Math.round(reminderAdherence * 100)}%` : '—',
      totalReminders: reminderAnalytics.totalReminders || 0,
      startedAfterReminder: reminderAnalytics.startedAfterReminder || 0,
      ignoredReminder: reminderAnalytics.ignoredReminder || 0,
      punctuality: reminderAnalytics.totalReminders > 0
        ? `${Math.round((reminderAnalytics.startedOnTime / reminderAnalytics.totalReminders) * 100)}%`
        : '—',
    },
    personalMessage,
    traineeName: traineeProfile.user?.name || 'المتدرب',
    coachName: traineeProfile.coachRelations?.[0]?.coach?.user?.name || 'الكوتش',
  };

  return summary;
}

async function generateCoachWeeklySummary(coachUserId, coachProfileId, weekStart, weekEnd) {
  const coachRelations = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfileId, status: 'active' },
    include: {
      trainee: {
        include: {
          user: { select: { id: true, name: true } },
          overallScores: {
            where: { weekStart, weekEnd },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          workoutSessions: {
            where: {
              startedAt: { gte: weekStart, lte: weekEnd },
            },
          },
          dietMealLogs: {
            where: { eatenAt: { gte: weekStart, lte: weekEnd } },
          },
          dietMealSkips: {
            where: { skippedAt: { gte: weekStart, lte: weekEnd } },
          },
        },
      },
    },
  });

  const totalTrainees = coachRelations.length;
  let mostConsistent = null;
  let bestProgress = null;
  let mostSkipped = null;
  let inactiveTrainees = [];
  let totalMissedWorkouts = 0;
  let totalAdherence = 0;
  let highestScore = 0;
  let highestSkipCount = 0;

  const traineeStats = coachRelations.map(rel => {
    const t = rel.trainee;
    const completedSessions = t.workoutSessions.filter(s => s.status === 'completed').length;
    const totalSessions = t.workoutSessions.length;
    const skippedCount = t.dietMealSkips?.length || 0;
    const score = t.overallScores[0]?.score || 0;
    const adherence = totalSessions > 0 ? Math.round((completedSessions / Math.max(6, totalSessions)) * 100) : 0;
    const missedWorkouts = Math.max(0, 6 - completedSessions);

    totalMissedWorkouts += missedWorkouts;
    totalAdherence += adherence;

    if (adherence > (mostConsistent?.adherence || 0)) {
      mostConsistent = { name: t.user.name, adherence };
    }
    if (score > highestScore) {
      highestScore = score;
      bestProgress = { name: t.user.name, score };
    }
    if (skippedCount > highestSkipCount) {
      highestSkipCount = skippedCount;
      mostSkipped = { name: t.user.name, count: skippedCount };
    }
    if (completedSessions === 0) {
      inactiveTrainees.push(t.user.name);
    }

    return { name: t.user.name, adherence, score, completedSessions, skippedCount, missedWorkouts };
  });

  const avgAdherence = totalTrainees > 0 ? Math.round(totalAdherence / totalTrainees) : 0;

  // Leaderboard
  const sortedByScore = [...traineeStats].sort((a, b) => b.score - a.score);
  const leaderboard = sortedByScore.map((s, i) => ({
    rank: i + 1,
    name: s.name,
    score: s.score,
  }));

  // Players requiring attention
  const requiringAttention = traineeStats.filter(s => s.adherence < 30 || s.completedSessions === 0);

  const summary = {
    weekStart: weekStart.toISOString().slice(0, 10),
    weekEnd: weekEnd.toISOString().slice(0, 10),
    type: 'coach_weekly',
    totalTrainees,
    mostConsistentTrainee: mostConsistent?.name || '—',
    bestProgressTrainee: bestProgress?.name || '—',
    mostSkippedMealsTrainee: mostSkipped?.name || '—',
    inactiveTrainees: inactiveTrainees.length > 0 ? inactiveTrainees : ['لا يوجد'],
    totalMissedWorkouts,
    averageAdherence: `${avgAdherence}%`,
    leaderboard,
    playersRequiringAttention: requiringAttention.map(s => ({
      name: s.name,
      adherence: `${s.adherence}%`,
      reason: s.completedSessions === 0 ? 'لا يوجد تمارين' : 'التزام ضعيف',
    })),
  };

  return summary;
}

async function saveAndDeliverSummary(userId, role, summary, weekStart, weekEnd) {
  const existing = await prisma.weeklySummary.findFirst({
    where: { userId, weekStart, weekEnd, role },
  });

  let record;
  if (existing) {
    record = await prisma.weeklySummary.update({
      where: { id: existing.id },
      data: {
        summaryData: JSON.stringify(summary),
        isDelivered: true,
        deliveredAt: new Date(),
      },
    });
  } else {
    record = await prisma.weeklySummary.create({
      data: {
        userId,
        role,
        summaryData: JSON.stringify(summary),
        weekStart,
        weekEnd,
        isDelivered: true,
        deliveredAt: new Date(),
      },
    });
  }

  // Sprint 17.11: create a modern per-user Notification via NotificationService.
  // The previous notificationBroadcast write used target `user:${userId}` which
  // is NEVER readable by the legacy /notifications/mine endpoint (it only matches
  // role targets), so the summary notification was effectively dead. Now it flows
  // into the Notification Center.
  const weekLabel = `${weekStart.toISOString().slice(0, 10)} إلى ${weekEnd.toISOString().slice(0, 10)}`;
  const title = role === 'coach' ? '📊 الملخص الأسبوعي للكوتش' : '📊 الملخص الأسبوعي';
  const body = role === 'coach'
    ? `الملخص الأسبوعي للفترة ${weekLabel} جاهز. تصفح أداء متدربيك.`
    : `الملخص الأسبوعي للفترة ${weekLabel} جاهز. تعرف على تقدمك!`;

  try {
    const notificationService = require('./notification.service');
    await notificationService.notifyUser({
      userId,
      title,
      message: body,
      category: 'reports',
      priority: 'normal',
      actionUrl: role === 'coach' ? 'coach-home.html' : 'trainee-progress.html',
      metadata: { type: 'weekly_summary', weekStart: weekStart.toISOString(), weekEnd: weekEnd.toISOString() },
    });
  } catch (err) {
    console.error('Failed to create summary notification:', err.message);
  }

  return record;
}

async function getSummaryHistory(userId, role, limit = 10) {
  return prisma.weeklySummary.findMany({
    where: { userId, role },
    orderBy: { weekStart: 'desc' },
    take: limit,
  });
}

module.exports = {
  generateTraineeWeeklySummary,
  generateCoachWeeklySummary,
  saveAndDeliverSummary,
  getSummaryHistory,
};