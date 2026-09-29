const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const prisma = require('../config/prisma');
const storage = require('../services/storage.service');
const cacheService = require('../services/cache.service');
const { success } = require('../utils/response');

/**
 * Upload exercise image
 */
const uploadExerciseImage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const file = req.file;
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  const exercise = await prisma.exercise.findUnique({ where: { id } });
  if (!exercise) throw new AppError('Exercise not found', 404, 'NOT_FOUND');

  const { url } = await storage.upload(file.buffer, file.mimetype, 'exercises');

  await prisma.exercise.update({ where: { id }, data: { imageUrl: url } });

  // Phase 5 — the exercise image is part of the cached public exercise catalog
  // (6h TTL). Invalidate AFTER the DB commit; cache failures never break it.
  try {
    await cacheService.invalidatePublicCatalog('exercises');
  } catch (cacheErr) {
    console.error('[Phase 5] exercise catalog invalidation failed:', cacheErr.message);
  }

  success(res, { imageUrl: url }, 'Exercise image uploaded');
});

/**
 * Upload muscle image
 */
const uploadMuscleImage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const file = req.file;
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  const muscle = await prisma.muscleLibrary.findUnique({ where: { id } });
  if (!muscle) throw new AppError('Muscle not found', 404, 'NOT_FOUND');

  const { url } = await storage.upload(file.buffer, file.mimetype, 'muscles');

  await prisma.muscleLibrary.update({ where: { id }, data: { imageUrl: url } });

  // Phase 5 — the muscle image is part of the cached public muscle library
  // (6h TTL). Invalidate AFTER the DB commit; cache failures never break it.
  try {
    await cacheService.invalidatePublicCatalog('muscles');
  } catch (cacheErr) {
    console.error('[Phase 5] muscle library invalidation failed:', cacheErr.message);
  }

  success(res, { imageUrl: url }, 'Muscle image uploaded');
});

/**
 * Upload gym logo
 */
const uploadGymLogo = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const file = req.file;
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  const gym = await prisma.gym.findUnique({ where: { id } });
  if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');

  const { url } = await storage.upload(file.buffer, file.mimetype, 'gyms');

  await prisma.gym.update({ where: { id }, data: { logoUrl: url } });

  success(res, { logoUrl: url }, 'Gym logo uploaded');
});

/**
 * Upload user avatar
 */
const uploadAvatar = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  const { url } = await storage.upload(file.buffer, file.mimetype, 'avatars');

  await prisma.user.update({ where: { id: req.user.id }, data: { avatarUrl: url } });

  // Phase 5 — the avatar is part of the cached leaderboard payload for trainees.
  // Invalidate AFTER the DB commit; cache failures never break the upload.
  try {
    await cacheService.invalidateLeaderboardForUser(req.user.id);
  } catch (cacheErr) {
    console.error('[Phase 5] leaderboard invalidation failed:', cacheErr.message);
  }

  success(res, { avatarUrl: url }, 'Avatar uploaded');
});

/**
 * Upload certificate image — uses dedicated uploadCertificate middleware
 */
const uploadCertificateImage = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  // File is already saved to disk by multer diskStorage
  const imageUrl = `/uploads/certificates/${file.filename}`;

  success(res, { imageUrl }, 'Certificate image uploaded');
});

module.exports = { uploadExerciseImage, uploadMuscleImage, uploadGymLogo, uploadAvatar, uploadCertificateImage };
