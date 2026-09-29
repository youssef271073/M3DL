/**
 * Settings Controller - manages trainee settings (water tracking, reminders, etc.)
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');

const getMySettings = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  let settings = await prisma.traineeSettings.findUnique({
    where: { traineeId: traineeProfile.id },
  });

  if (!settings) {
    settings = await prisma.traineeSettings.create({
      data: { traineeId: traineeProfile.id },
    });
  }

  success(res, settings, 'Settings loaded');
});

const updateSettings = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const { waterTrackingEnabled, waterGoalL, reminderEnabled } = req.body;

  const settings = await prisma.traineeSettings.upsert({
    where: { traineeId: traineeProfile.id },
    create: {
      traineeId: traineeProfile.id,
      waterTrackingEnabled: waterTrackingEnabled !== undefined ? waterTrackingEnabled : true,
      waterGoalL: waterGoalL || 3.0,
      reminderEnabled: reminderEnabled !== undefined ? reminderEnabled : true,
    },
    update: {
      ...(waterTrackingEnabled !== undefined && { waterTrackingEnabled }),
      ...(waterGoalL !== undefined && { waterGoalL }),
      ...(reminderEnabled !== undefined && { reminderEnabled }),
    },
  });

  // Phase 3 — water tracking/goal changes the progress payload
  // (waterEnabled + goalLiters + overall water score). Invalidate AFTER commit.
  try {
    await cacheService.invalidateTraineeProgress(req.user.id);
  } catch (cacheErr) {
    console.error('[Phase 3] progress invalidation failed:', cacheErr.message);
  }

  // Phase 4 — water settings feed the daily water status snapshot.
  try {
    await cacheService.invalidateUserSummaryCaches(req.user.id);
  } catch (cacheErr) {
    console.error('[Phase 4] water status invalidation failed:', cacheErr.message);
  }

  success(res, settings, 'Settings updated');
});

const getWaterStatus = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  // Phase 4 — short-TTL per-user summary (auth user id scope; water writes and
  // settings updates invalidate it AFTER the DB commit).
  const payload = await cacheService.getOrSet(
    cacheService.keys.waterStatus(req.user.id),
    async () => {
      const settings = await prisma.traineeSettings.findUnique({
        where: { traineeId: traineeProfile.id },
      });

      const waterEnabled = settings ? settings.waterTrackingEnabled : true;

      return { waterTrackingEnabled: waterEnabled, waterGoalL: settings?.waterGoalL || 3.0 };
    },
    cacheService.WATER_STATUS_TTL
  );

  success(res, payload, 'Water status');
});

module.exports = {
  getMySettings,
  updateSettings,
  getWaterStatus,
};