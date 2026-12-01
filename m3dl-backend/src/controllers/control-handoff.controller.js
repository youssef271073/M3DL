const crypto = require('crypto');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const prisma = require('../config/prisma');

const NONCE_TTL_MS = 5 * 60 * 1000;

function hmac(secret, data) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * POST /super-owner/control-handoff
 * Mints a single-use,5-minute ticket that redeems into a Command Center
 * session at control.m3dl.app (or the local dev origin).
 * Requires: an ACTIVE super-owner session in the main app (authMiddleware +
 * allowRoles already applied at the route) + CONTROL_HANDOFF_SECRET on both
 * sides. The nonce row is the single-use store (deleted on redemption).
 */
const createControlHandoff = asyncHandler(async (req, res) => {
  const secret = process.env.CONTROL_HANDOFF_SECRET;
  if (!secret || secret.length < 16) {
    throw new AppError('Control handoff is not configured on this deployment', 503, 'NOT_CONFIGURED');
  }
  const origin = (process.env.CONTROL_ORIGIN || 'https://control.m3dl.app').replace(/\/$/, '');

  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = { sub: req.user.id, email: req.user.email, exp: Date.now() + NONCE_TTL_MS };
  await prisma.appSettings.upsert({
    where: { key: `control:nonce:${nonce}` },
    create: { key: `control:nonce:${nonce}`, value: JSON.stringify(payload) },
    update: { value: JSON.stringify(payload) },
  });

  const ticket = `${nonce}.${hmac(secret, nonce)}`;
  success(res, { url: `${origin}/api/auth-handoff?ticket=${encodeURIComponent(ticket)}` }, 'Handoff ready');
});

module.exports = { createControlHandoff };
