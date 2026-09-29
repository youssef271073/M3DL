const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

/**
 * Register a push notification token for the authenticated user
 */
const registerToken = asyncHandler(async (req, res) => {
  const { token, platform } = req.body;
  
  if (!token) {
    throw new AppError('Push token is required', 400, 'VALIDATION_ERROR');
  }

  const existing = await prisma.pushToken.findFirst({
    where: { userId: req.user.id, token }
  });

  if (existing) {
    await prisma.pushToken.update({
      where: { id: existing.id },
      data: { platform: platform || 'web' }
    });
  } else {
    await prisma.pushToken.create({
      data: {
        userId: req.user.id,
        token,
        platform: platform || 'web'
      }
    });
  }

  success(res, { registered: true }, 'Push token registered');
});

/**
 * Unregister (remove) a push notification token
 */
const unregisterToken = asyncHandler(async (req, res) => {
  const { token } = req.body;
  
  if (!token) {
    throw new AppError('Push token is required', 400, 'VALIDATION_ERROR');
  }

  await prisma.pushToken.deleteMany({
    where: { userId: req.user.id, token }
  });

  success(res, { unregistered: true }, 'Push token unregistered');
});

/**
 * Get all push tokens for the authenticated user
 */
const getMyTokens = asyncHandler(async (req, res) => {
  const tokens = await prisma.pushToken.findMany({
    where: { userId: req.user.id },
    select: { token: true, platform: true, createdAt: true }
  });

  success(res, tokens, 'Push tokens loaded');
});

module.exports = { registerToken, unregisterToken, getMyTokens };