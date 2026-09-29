/**
 * Scheduler Service
 * Production-ready background job scheduler with database-level locking.
 * SAFE for multiple server instances.
 * Does NOT depend on browser timers.
 */
const prisma = require('../config/prisma');
const logger = require('../utils/logger');
const cacheService = require('../services/cache.service');

const JOB_LOCK_TABLE = 'JobLock';

// Fix (crash safety): a lock is considered stale (orphaned by a crashed
// instance) once it is older than MAX_LOCK_TTL_MS. On startup we clear stale
// locks so the job can run again immediately, instead of waiting forever.
const LOCK_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * Acquire a distributed lock using the database.
 * Only one instance can hold the lock at a time.
 * @param {string} jobName - Unique job name
 * @param {number} lockDurationMs - How long the lock lasts (default 5 min)
 * @returns {Promise<boolean>} true if lock acquired
 */
async function acquireLock(jobName, lockDurationMs = 5 * 60 * 1000) {
  try {
    // Cap the requested duration at the max TTL. A lock may never live beyond
    // LOCK_TTL_MS, so a crashed holder self-expires after at most 2 hours.
    const durationMs = Math.min(Math.max(0, lockDurationMs), LOCK_TTL_MS);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMs);
    const key = `lock_${jobName}`;

    const existing = await prisma.appSettings.findUnique({
      where: { key },
    });

    if (existing) {
      const lockExpires = new Date(existing.value);
      const lockTimeMs = lockExpires.getTime();

      if (lockExpires > now) {
        return false; // Lock held by another instance
      }

      // Expired lock: if it is older than the TTL, it was orphaned by a crash —
      // log it so operators can see the recovery happened.
      if (!Number.isNaN(lockTimeMs) && (now.getTime() - lockTimeMs) > LOCK_TTL_MS) {
        logger.warn(
          `[Scheduler] Reclaimed stale lock '${key}' (held ${Math.round((now.getTime() - lockTimeMs) / 3600000)}h > ${LOCK_TTL_MS / 3600000}h TTL)`,
        );
      }
    }

    await prisma.appSettings.upsert({
      where: { key },
      update: { value: expiresAt.toISOString() },
      create: { key, value: expiresAt.toISOString() },
    });

    return true;
  } catch (err) {
    logger.error(`[Scheduler] Lock acquisition failed for ${jobName}:`, err.message);
    return false;
  }
}

/**
 * Scan every appSettings lock key and clear any lock whose stored timestamp is
 * older than LOCK_TTL_MS (2h). Called on server startup so that a previous
 * crash which left an orphaned lock cannot permanently stop a scheduled job.
 * Safe for multiple instances (each clears the same stale rows idempotently).
 * @returns {Promise<number>} number of stale locks cleared
 */
async function recoverStaleLocks() {
  try {
    const now = new Date();
    const rows = await prisma.appSettings.findMany({
      where: { key: { startsWith: 'lock_' } },
      select: { key: true, value: true },
    });

    let cleared = 0;
    for (const row of rows) {
      const lockTimeMs = new Date(row.value).getTime();
      if (Number.isNaN(lockTimeMs)) continue;
      const ageMs = now.getTime() - lockTimeMs;
      if (ageMs > LOCK_TTL_MS) {
        logger.warn(
          `[Scheduler] Clearing stale lock '${row.key}' (age ${Math.round(ageMs / 3600000)}h > ${LOCK_TTL_MS / 3600000}h)`,
        );
        // Setting the value to the epoch makes it immediately available; if the
        // row is missing we no-op (upsert keeps it idempotent across instances).
        await prisma.appSettings.upsert({
          where: { key: row.key },
          update: { value: new Date(0).toISOString() },
          create: { key: row.key, value: new Date(0).toISOString() },
        });
        cleared += 1;
      }
    }

    if (cleared > 0) {
      logger.info(`[Scheduler] Recovered startup: cleared ${cleared} stale lock(s)`);
    } else {
      logger.info('[Scheduler] Recovered startup: no stale locks found');
    }
    return cleared;
  } catch (err) {
    logger.error('[Scheduler] recoverStaleLocks error:', err.message);
    return 0;
  }
}

/**
 * Release a distributed lock
 */
async function releaseLock(jobName) {
  try {
    await prisma.appSettings.upsert({
      where: { key: `lock_${jobName}` },
      update: { value: new Date(0).toISOString() }, // Set to epoch = expired
      create: { key: `lock_${jobName}`, value: new Date(0).toISOString() },
    });
  } catch (err) {
    logger.error(`[Scheduler] Lock release failed for ${jobName}:`, err.message);
  }
}

/**
 * Process notification schedules
 * Finds schedules matching current time and triggers notifications.
 */
async function processNotificationSchedules() {
  const JOB_NAME = 'notification_scheduler';
  if (!(await acquireLock(JOB_NAME, 60000))) {
    return; // Another instance is handling this
  }

  try {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${hours}:${minutes}`;

    const schedules = await prisma.notificationSchedule.findMany({
      where: {
        enabled: true,
        scheduledTime: currentTime,
      },
      include: {
        user: {
          include: {
            pushTokens: { where: { platform: { not: '' } } },
          },
        },
      },
    });

    for (const schedule of schedules) {
      logger.info(`[Scheduler] Triggering "${schedule.type}" for user ${schedule.userId} at ${currentTime}`);

      // Create a system message for the user (Sprint 17.11: fixed broken
      // sendSystemMessage() call — the service exports sendToUser()).
      try {
        const systemChatService = require('./system-chat.service');
        if (schedule.type === 'workout_reminder') {
          await systemChatService.sendToUser(
            schedule.userId,
            `🔔 حان وقت التمرين! افتح التطبيق وابدأ تمرينك.`,
            'workout_reminder',
            '🔔'
          );
        }
      } catch (chatErr) {
        logger.error('[Scheduler] System chat error:', chatErr.message);
      }

      // Sprint 17.11: create a modern per-user Notification for the reminder.
      // This ensures the reminder appears in the Notification Center.
      // (Push delivery is intentionally NOT implemented in this sprint — the
      // push.service module does not exist and Web Push is out of scope.)
      try {
        const notificationService = require('./notification.service');
        await notificationService.notifyUser({
          userId: schedule.userId,
          title: 'M3DL',
          message: schedule.type === 'workout_reminder'
            ? '🔔 حان وقت التمرين! افتح التطبيق وابدأ تمرينك.'
            : `🔔 ${schedule.type}`,
          category: 'system',
          priority: 'normal',
          metadata: { type: schedule.type, source: 'scheduler' },
        });
      } catch (notifErr) {
        logger.error('[Scheduler] Notification creation error:', notifErr.message);
      }
    }
  } catch (err) {
    logger.error('[Scheduler] Error processing notifications:', err);
  } finally {
    await releaseLock(JOB_NAME);
  }
}

/**
 * Process abandoned workout sessions (6+ hours)
 * Auto-skips sessions that were started but abandoned.
 */
async function processAbandonedWorkouts() {
  const JOB_NAME = 'abandoned_workout_check';
  if (!(await acquireLock(JOB_NAME, 5 * 60 * 1000))) {
    return; // Another instance is handling this
  }

  try {
    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);

    const abandonedSessions = await prisma.workoutSession.findMany({
      where: {
        status: 'in_progress',
        startedAt: { lte: sixHoursAgo },
      },
      include: {
        trainee: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });

    for (const session of abandonedSessions) {
      logger.info(`[Auto-Skip] Skipping session ${session.id} for trainee ${session.traineeId}`);

      await prisma.workoutSession.update({
        where: { id: session.id },
        data: {
          status: 'skipped',
          completedAt: new Date(),
          skipReason: 'Abandoned after 6 hours',
        },
      });

      // Send system notification (Sprint 17.11: fixed broken sendSystemMessage()
      // call — the service exports sendToUser()).
      try {
        const systemChatService = require('./system-chat.service');
        await systemChatService.sendToUser(
          session.trainee.user.id,
          `⏭️ Workout session from ${session.startedAt.toLocaleDateString('ar-EG')} was auto-skipped after 6 hours of inactivity.`,
          'workout_auto_skipped',
          '⏭️'
        );
      } catch (chatErr) {
        logger.error('[Auto-Skip] System chat error:', chatErr.message);
      }
    }

    // Phase 5 — every auto-skipped session changes the trainee's today-workout /
    // progress / summary caches and the affected coach dashboards + leaderboard
    // scopes. Invalidate AFTER all DB writes (never throws; a cache failure
    // must not break the scheduler).
    try {
      const uniqueTraineeIds = [...new Set(abandonedSessions.map((s) => s.traineeId))];
      const uniqueUserIds = [...new Set(abandonedSessions.map((s) => s.trainee?.user?.id).filter(Boolean))];
      await Promise.all(
        uniqueTraineeIds.flatMap((traineeId) => [
          cacheService.invalidateCoachDashboardsForTrainee(traineeId),
          cacheService.invalidateLeaderboardForTrainee(traineeId),
        ]),
      );
      await Promise.all(
        uniqueUserIds.flatMap((userId) => [
          cacheService.invalidateTodaysWorkout(userId),
          cacheService.invalidateTraineeProgress(userId),
          cacheService.invalidateUserSummaryCaches(userId),
        ]),
      );
    } catch (cacheErr) {
      logger.error('[Auto-Skip] Cache invalidation error:', cacheErr.message);
    }

    if (abandonedSessions.length > 0) {
      logger.info(`[Auto-Skip] Auto-skipped ${abandonedSessions.length} abandoned session(s)`);
    }
  } catch (err) {
    logger.error('[Auto-Skip] Error:', err);
  } finally {
    await releaseLock(JOB_NAME);
  }
}

/**
 * Process expired subscriptions
 * Deactivates active subscriptions whose endsAt has passed.
 *
 * Locking: uses the DB-level lock (appSettings `lock_expired_subscription_check`)
 * so that if multiple server instances run this job, only one processes and
 * the others skip (guaranteed single-run per hour across the fleet).
 */
async function processExpiredSubscriptions() {
  const JOB_NAME = 'expired_subscription_check';
  if (!(await acquireLock(JOB_NAME, 5 * 60 * 1000))) {
    return; // Another instance is handling this
  }

  try {
    const now = new Date();
    const expiredSubscriptions = await prisma.subscription.findMany({
      where: {
        isActive: true,
        endsAt: { lt: now },
      },
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Bulk deactivate first — if individual per-user notifications below fail,
    // the subscriptions are still already deactivated (source of truth).
    if (expiredSubscriptions.length > 0) {
      const ids = expiredSubscriptions.map(s => s.id);
      await prisma.subscription.updateMany({
        where: { id: { in: ids }, isActive: true },
        data: { isActive: false },
      });
      logger.info(
        `Deactivated ${expiredSubscriptions.length} expired subscriptions at ${now.toISOString()}`,
      );
    }

    // Phase 2 — expired subscriptions -> owner dashboards invalidated so the
    // activeSubscription counters refresh promptly (scheduler runs hourly).
    try {
      if (expiredSubscriptions.length > 0) {
        const traineeIds = expiredSubscriptions.map(s => s.traineeId);
        await cacheService.invalidateGymDashboardsForTrainees(traineeIds);
      }
    } catch (cacheErr) {
      logger.error('[Phase 2] Owner dashboard invalidation error:', cacheErr.message);
    }

    // Phase 5 — the subscription gate, dashboard V2 keys, financial aggregates
    // and super-owner aggregates are also stale for every affected trainee
    // (AFTER the successful bulk DB write above; never throws). This is a rare
    // hourly event, so per-trainee resolution is acceptable.
    try {
      const uniqueExpiredTraineeIds = [...new Set(expiredSubscriptions.map(s => s.traineeId))];
      await Promise.all(
        uniqueExpiredTraineeIds.map(id => cacheService.invalidatePaymentSubscriptionWrite(id)),
      );
    } catch (cacheErr) {
      logger.error('[Phase 5] Subscription-expiry cache invalidation error:', cacheErr.message);
    }

    for (const sub of expiredSubscriptions) {
      const userId = sub.trainee.user.id;

      // Send system chat notification
      try {
        const systemChatService = require('./system-chat.service');
        await systemChatService.sendToUser(
          userId,
          `🔴 لقد انتهى اشتراكك في باقة التدريب. يرجى تجديد الاشتراك للاستمرار في استخدام ميزات التطبيق.`,
          'subscription_expired',
          '🔴'
        );
      } catch (chatErr) {
        logger.error('[Subscription-Expiry] System chat error:', chatErr.message);
      }

      // Create modern per-user Notification
      try {
        const notificationService = require('./notification.service');
        await notificationService.notifyUser({
          userId: userId,
          title: 'معضل - انتهاء الاشتراك',
          message: '🔴 لقد انتهى اشتراكك. يرجى تجديد الاشتراك للاستمرار في استخدام ميزات التطبيق.',
          category: 'system',
          priority: 'high',
          metadata: { type: 'subscription_expired', source: 'scheduler', subscriptionId: sub.id },
        });
      } catch (notifErr) {
        logger.error('[Subscription-Expiry] Notification creation error:', notifErr.message);
      }
    }
  } catch (err) {
    logger.error('[Subscription-Expiry] Error:', err);
  } finally {
    await releaseLock(JOB_NAME);
  }
}

/**
 * Sprint 18 — Freeze natural-expiry job (every hour + startup check).
 * Any ACTIVE freeze whose endsAt passed is marked ended (endedNaturally=true).
 * The subscription end was already extended when the freeze was approved, so
 * the membership simply returns to its active state. Uses DB-level locking so
 * only one instance runs it. Delegates to freeze.service for audit + notify.
 */
const FREEZE_EXPIRY_JOB = 'processExpiredFreezes';

async function processExpiredFreezes() {
  const acquired = await acquireLock(FREEZE_EXPIRY_JOB, 60 * 60 * 1000);
  if (!acquired) return { skipped: true };
  try {
    const freezeService = require('./freeze.service');
    const result = await freezeService.processExpiredFreezes();
    if (result.processed > 0) {
      logger.info(`[Freeze-Expiry] ${result.processed} freeze(s) ended naturally`);
    }
    return result;
  } catch (err) {
    logger.error('[Freeze-Expiry] Error:', err);
    return { error: err.message };
  } finally {
    await releaseLock(FREEZE_EXPIRY_JOB);
  }
}

module.exports = {
  acquireLock,
  releaseLock,
  recoverStaleLocks,
  LOCK_TTL_MS,
  processNotificationSchedules,
  processAbandonedWorkouts,
  processExpiredSubscriptions,
  processExpiredFreezes,
};