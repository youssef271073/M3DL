/**
 * Workout Reminder Service
 * Handles reminder scheduling, logging, analytics, AI suggestions
 */
const prisma = require('../config/prisma');
const { getWeekRange } = require('./overall-score.service');

/**
 * Get or create a workout reminder for a trainee
 */
async function getOrCreateReminder(traineeId) {
  let reminder = await prisma.workoutReminder.findUnique({
    where: { traineeId },
  });

  if (!reminder) {
    reminder = await prisma.workoutReminder.create({
      data: { traineeId },
    });
  }

  return reminder;
}

/**
 * Save reminder (set preferred time/days, enable/disable)
 */
async function saveReminder(traineeId, data) {
  const { preferredTime, preferredDays, reminderEnabled, notificationSound, vibration } = data;

  // Calculate next reminder time
  let nextReminder = null;
  if (preferredTime && (reminderEnabled !== false)) {
    nextReminder = calculateNextReminderTime(preferredTime, preferredDays);
  }

  const reminder = await prisma.workoutReminder.upsert({
    where: { traineeId },
    update: {
      ...(preferredTime !== undefined && { preferredTime }),
      ...(preferredDays !== undefined && { preferredDays }),
      ...(reminderEnabled !== undefined && { reminderEnabled }),
      ...(notificationSound !== undefined && { notificationSound }),
      ...(vibration !== undefined && { vibration }),
      nextReminder,
    },
    create: {
      traineeId,
      preferredTime: preferredTime || '18:00',
      preferredDays: preferredDays || '1,2,3,4,5,6,0',
      reminderEnabled: reminderEnabled !== undefined ? reminderEnabled : true,
      nextReminder,
    },
  });

  return reminder;
}

/**
 * Calculate next reminder date based on preferred time and active days
 */
function calculateNextReminderTime(preferredTime, preferredDaysStr) {
  const [hours, minutes] = (preferredTime || '18:00').split(':').map(Number);
  const days = (preferredDaysStr || '1,2,3,4,5,6,0').split(',').map(Number);
  
  const now = new Date();
  const today = now.getDay(); // 0=Sunday

  // Check if today is a preferred day and time hasn't passed
  if (days.includes(today)) {
    const todayReminder = new Date(now);
    todayReminder.setHours(hours, minutes, 0, 0);
    if (todayReminder > now) {
      return todayReminder;
    }
  }

  // Find next day
  for (let offset = 1; offset <= 7; offset++) {
    const nextDay = (today + offset) % 7;
    if (days.includes(nextDay)) {
      const nextDate = new Date(now);
      nextDate.setDate(nextDate.getDate() + offset);
      nextDate.setHours(hours, minutes, 0, 0);
      return nextDate;
    }
  }

  return null;
}

/**
 * Log that a reminder was sent
 */
async function logReminderSent(traineeId, scheduledTime) {
  // Update the reminder record
  await prisma.workoutReminder.update({
    where: { traineeId },
    data: {
      lastReminderSent: new Date(),
      notificationCount: { increment: 1 },
    },
  });

  // Create detail log
  await prisma.reminderLog.create({
    data: {
      traineeId,
      scheduledTime,
      reminderSent: true,
      reminderSentAt: new Date(),
      reminderType: 'scheduled',
    },
  });
}

/**
 * Log that a workout was started (check if it was after a reminder)
 */
async function logWorkoutStarted(traineeId) {
  const now = new Date();

  // Update reminder record
  await prisma.workoutReminder.update({
    where: { traineeId },
    data: {
      lastWorkoutStarted: now,
      notificationCount: 0, // Reset today's count
    },
  });

  // Find the most recent unscheduled reminder log within the last hour
  const recentLog = await prisma.reminderLog.findFirst({
    where: {
      traineeId,
      reminderSent: true,
      workoutStarted: false,
      scheduledTime: {
        gte: new Date(now.getTime() - 60 * 60 * 1000), // within 1 hour
      },
    },
    orderBy: { scheduledTime: 'desc' },
  });

  if (recentLog) {
    await prisma.reminderLog.update({
      where: { id: recentLog.id },
      data: {
        workoutStarted: true,
        workoutStartedAt: now,
        startedOnTime: now.getTime() - recentLog.scheduledTime.getTime() <= 60 * 60 * 1000,
      },
    });
  }

  // Also check for missed reminder window
  const missedLog = await prisma.reminderLog.findFirst({
    where: {
      traineeId,
      reminderType: 'missed',
      reminderSent: true,
      workoutStarted: false,
      scheduledTime: {
        gte: new Date(now.getTime() - 60 * 60 * 1000),
      },
    },
    orderBy: { scheduledTime: 'desc' },
  });

  if (missedLog) {
    await prisma.reminderLog.update({
      where: { id: missedLog.id },
      data: {
        workoutStarted: true,
        workoutStartedAt: now,
        startedOnTime: false,
      },
    });
  }
}

/**
 * Get reminder analytics for a specific trainee (used by coach)
 */
async function getReminderAnalytics(traineeId, weekStart, weekEnd) {
  const reminder = await prisma.workoutReminder.findUnique({
    where: { traineeId },
  });

  const reminderLogs = await prisma.reminderLog.findMany({
    where: {
      traineeId,
      scheduledTime: { gte: weekStart, lte: weekEnd },
    },
    orderBy: { scheduledTime: 'asc' },
  });

  const totalReminders = reminderLogs.filter(l => l.reminderSent).length;
  const startedAfterReminder = reminderLogs.filter(l => l.reminderSent && l.workoutStarted).length;
  const startedOnTime = reminderLogs.filter(l => l.startedOnTime).length;
  const ignoredReminder = reminderLogs.filter(l => l.reminderSent && !l.workoutStarted).length;

  // Calculate average start time from workout sessions
  const sessions = await prisma.workoutSession.findMany({
    where: {
      traineeId,
      startedAt: { gte: weekStart, lte: weekEnd },
      status: 'completed',
    },
    orderBy: { startedAt: 'asc' },
  });

  let avgStartHour = null;
  if (sessions.length > 0) {
    const totalHours = sessions.reduce((sum, s) => {
      return sum + s.startedAt.getHours() + s.startedAt.getMinutes() / 60;
    }, 0);
    avgStartHour = totalHours / sessions.length;
  }

  const lateStart = sessions.filter(s => {
    if (!reminder) return false;
    const [h, m] = reminder.preferredTime.split(':').map(Number);
    const preferredMinutes = h * 60 + m;
    const startedMinutes = s.startedAt.getHours() * 60 + s.startedAt.getMinutes();
    return startedMinutes > preferredMinutes + 60; // more than 1 hour late
  }).length;

  return {
    preferredTime: reminder?.preferredTime || '--',
    preferredDays: reminder?.preferredDays || '--',
    reminderEnabled: reminder?.reminderEnabled ?? true,
    totalReminders,
    startedAfterReminder,
    startedOnTime,
    ignoredReminder,
    lateStart,
    averageWorkoutStartTime: avgStartHour !== null
      ? `${Math.floor(avgStartHour)}:${String(Math.round((avgStartHour % 1) * 60)).padStart(2, '0')}`
      : '--',
    adherence: totalReminders > 0 ? Math.round((startedAfterReminder / totalReminders) * 100) : 0,
  };
}

/**
 * AI Suggestion: Check if user consistently trains at a different time
 * and suggest changing the reminder. Never change automatically.
 */
async function getAISuggestion(traineeId) {
  const reminder = await prisma.workoutReminder.findUnique({
    where: { traineeId },
  });
  if (!reminder || !reminder.reminderEnabled) return null;

  // Get last 14 workout sessions
  const sessions = await prisma.workoutSession.findMany({
    where: {
      traineeId,
      status: 'completed',
    },
    orderBy: { startedAt: 'desc' },
    take: 14,
  });

  if (sessions.length < 3) return null; // Not enough data

  // Calculate average actual start time
  const avgActualHour = sessions.reduce((sum, s) => {
    return sum + s.startedAt.getHours() + s.startedAt.getMinutes() / 60;
  }, 0) / sessions.length;

  // Parse preferred time
  const [prefH, prefM] = reminder.preferredTime.split(':').map(Number);
  const prefMinutes = prefH * 60 + prefM;
  const avgActualMinutes = avgActualHour * 60;

  // If consistently more than 2 hours off, suggest change
  const diff = Math.abs(avgActualMinutes - prefMinutes);
  if (diff > 120) {
    const suggestedHour = Math.floor(avgActualHour);
    const suggestedMin = Math.round((avgActualHour % 1) * 60);
    const suggestedTime = `${String(suggestedHour).padStart(2, '0')}:${String(suggestedMin).padStart(2, '0')}`;

    return {
      suggested: true,
      currentTime: reminder.preferredTime,
      suggestedTime,
      reason: `أنت تتمرن عادة في ${suggestedTime} وليس ${reminder.preferredTime}. هل تريد تحديث التذكير؟`,
      reasonEn: `You typically train at ${suggestedTime} not ${reminder.preferredTime}. Would you like to update your reminder?`,
      sessionsAnalyzed: sessions.length,
    };
  }

  return { suggested: false };
}

/**
 * Get reminder adherence for consistency score
 */
async function getReminderAdherence(traineeId, weekStart, weekEnd) {
  const logs = await prisma.reminderLog.findMany({
    where: {
      traineeId,
      scheduledTime: { gte: weekStart, lte: weekEnd },
      reminderSent: true,
    },
  });

  if (logs.length === 0) return null; // No data

  const started = logs.filter(l => l.workoutStarted).length;
  return logs.length > 0 ? started / logs.length : 0;
}

module.exports = {
  getOrCreateReminder,
  saveReminder,
  calculateNextReminderTime,
  logReminderSent,
  logWorkoutStarted,
  getReminderAnalytics,
  getAISuggestion,
  getReminderAdherence,
};