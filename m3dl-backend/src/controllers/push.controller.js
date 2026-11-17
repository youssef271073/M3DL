const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const pushService = require('../services/push.service');

/**
 * GET /push/vapid-public-key
 * The browser needs this before PushManager.subscribe() to set
 * applicationServerKey. Public by design (it is a public key).
 */
const getVapidPublicKey = asyncHandler(async (req, res) => {
  const publicKey = await pushService.getPublicKey();
  success(res, { publicKey }, 'VAPID public key loaded');
});

/**
 * POST /push/register
 * Register a push token/subscription for the authenticated user.
 *
 * Web:  { subscription: { endpoint, keys:{p256dh, auth} } }  (preferred)
 * Any:  { token: '<string>', platform: 'web'|'android' }     (legacy shape)
 */
const registerToken = asyncHandler(async (req, res) => {
  const { token, platform, subscription } = req.body || {};

  if (subscription && subscription.endpoint) {
    await pushService.registerSubscription(req.user.id, subscription, platform || 'web');
    return success(res, { registered: true }, 'Push subscription registered');
  }

  if (!token) {
    throw new AppError('Push token or subscription is required', 400, 'VALIDATION_ERROR');
  }

  // Raw string token (FCM / legacy clients): store as-is.
  await pushService.registerSubscription(
    req.user.id,
    { endpoint: token, keys: null },
    platform || 'web'
  );
  // registerSubscription requires endpoint — for raw tokens we store the token
  // itself as the endpoint field of a minimal object via the service's JSON
  // shape; keys:null marks it non-Web-Push (skipped by sendToUser).
  success(res, { registered: true }, 'Push token registered');
});

/**
 * DELETE /push/unregister
 * Body: { token } (raw endpoint or full subscription JSON) — both accepted.
 */
const unregisterToken = asyncHandler(async (req, res) => {
  const { token, endpoint, subscription } = req.body || {};
  const target = endpoint || token ||
    (subscription && subscription.endpoint);
  if (!target) {
    throw new AppError('Push token is required', 400, 'VALIDATION_ERROR');
  }
  const removed = await pushService.unregisterSubscription(req.user.id, target);
  success(res, { unregistered: true, removed }, 'Push token unregistered');
});

/**
 * GET /push/tokens
 */
const getMyTokens = asyncHandler(async (req, res) => {
  const prisma = require('../config/prisma');
  const tokens = await prisma.pushToken.findMany({
    where: { userId: req.user.id },
    select: { token: true, platform: true, createdAt: true },
  });
  success(res, tokens, 'Push tokens loaded');
});

module.exports = { getVapidPublicKey, registerToken, unregisterToken, getMyTokens };
