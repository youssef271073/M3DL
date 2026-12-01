const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const logger = require('../utils/logger');
const crypto = require('crypto');

// ---------------------------------------------------------------------------
// Chat moderation (Play Store requirement: users can report & block).
// Stored in AppSettings (string key/value) so NO schema migration is needed -
// the repo's migration history is broken and production cannot take one.
//   block:<blockerId>:<blockedId>   -> value = ISO timestamp
//   report:<createdAt>-<rand>       -> value = JSON report payload
// ---------------------------------------------------------------------------
const blockKey = (blockerId, blockedId) => `block:${blockerId}:${blockedId}`;
const REPORT_PREFIX = 'report:';
const BLOCK_PREFIX = 'block:';

async function readJson(key) {
  const row = await prisma.appSettings.findUnique({ where: { key } });
  if (!row) return null;
  try { return JSON.parse(row.value); } catch (e) { return null; }
}

/** True when EITHER user has blocked the other (used by sendMessage). */
async function isBlockedEitherWay(userA, userB) {
  const rows = await prisma.appSettings.findMany({
    where: {
      key: {
        in: [blockKey(userA, userB), blockKey(userB, userA)],
      },
    },
    select: { key: true },
  });
  return rows.length > 0;
}

/**
 * POST /chat/blocks  { blockedId }
 * Block a user (idempotent-ish:409 when already blocked).
 */
const blockUser = asyncHandler(async (req, res) => {
  const blockedId = String(req.body && req.body.blockedId || '');
  if (!blockedId) throw new AppError('blockedId is required', 400, 'VALIDATION');
  if (blockedId === req.user.id) throw new AppError('You cannot block yourself', 400, 'VALIDATION');

  const target = await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true, name: true } });
  if (!target) throw new AppError('User not found', 404, 'NOT_FOUND');

  const key = blockKey(req.user.id, blockedId);
  const existing = await prisma.appSettings.findUnique({ where: { key } });
  if (existing) throw new AppError('Already blocked', 409, 'ALREADY_BLOCKED');

  await prisma.appSettings.create({
    data: { key, value: new Date().toISOString() },
  });
  logger.info('[moderation] user blocked', { by: req.user.id, target: blockedId });
  success(res, { blockedId, name: target.name }, 'User blocked');
});

/**
 * DELETE /chat/blocks/:userId
 */
const unblockUser = asyncHandler(async (req, res) => {
  const blockedId = String(req.params.userId);
  const key = blockKey(req.user.id, blockedId);
  const deleted = await prisma.appSettings.deleteMany({ where: { key } });
  if (!deleted.count) throw new AppError('Not blocked', 404, 'NOT_FOUND');
  logger.info('[moderation] user unblocked', { by: req.user.id, target: blockedId });
  success(res, { blockedId }, 'User unblocked');
});

/**
 * GET /chat/blocks - my blocked list (with names).
 */
const getMyBlocks = asyncHandler(async (req, res) => {
  const rows = await prisma.appSettings.findMany({
    where: { key: { startsWith: `${BLOCK_PREFIX}${req.user.id}:` } },
    select: { key: true, value: true },
  });
  const ids = rows.map((r) => r.key.split(':')[2]);
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, role: true } })
    : [];
  const blockedAt = {};
  rows.forEach((r) => { blockedAt[r.key.split(':')[2]] = r.value; });
  success(res, users.map((u) => ({ ...u, blockedAt: blockedAt[u.id] })), 'Blocks loaded');
});

/**
 * POST /chat/reports  { reportedId, reason, category?, messageId? }
 * File a report against a user or a specific message.
 */
const createReport = asyncHandler(async (req, res) => {
  const { reportedId, reason, category, messageId } = req.body || {};
  if (!reportedId || !reason || !String(reason).trim()) {
    throw new AppError('reportedId and reason are required', 400, 'VALIDATION');
  }
  if (String(reportedId) === req.user.id) {
    throw new AppError('You cannot report yourself', 400, 'VALIDATION');
  }
  const target = await prisma.user.findUnique({ where: { id: String(reportedId) }, select: { id: true, name: true } });
  if (!target) throw new AppError('User not found', 404, 'NOT_FOUND');

  const id = `${REPORT_PREFIX}${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const payload = {
    reporterId: req.user.id,
    reporterName: req.user.name,
    reportedId: String(reportedId),
    reportedName: target.name,
    reason: String(reason).trim().slice(0, 1000),
    category: category ? String(category).slice(0, 60) : 'chat',
    messageId: messageId ? String(messageId) : null,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  await prisma.appSettings.create({ data: { key: id, value: JSON.stringify(payload) } });
  logger.warn('[moderation] report filed', { by: req.user.id, target: reportedId, id });
  success(res, { id, ...payload }, 'Report submitted', 201);
});

/**
 * GET /super-owner/reports?status=open|resolved|all&page&limit
 */
const listReports = asyncHandler(async (req, res) => {
  const status = req.query.status || 'open';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

  const rows = await prisma.appSettings.findMany({
    where: { key: { startsWith: REPORT_PREFIX } },
    select: { key: true, value: true },
  });

  const reports = rows
    .map((r) => { try { return { id: r.key, ...JSON.parse(r.value) }; } catch (e) { return null; } })
    .filter(Boolean)
    .filter((r) => (status === 'all' ? true : (r.status || 'open') === status))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const total = reports.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const slice = reports.slice((page - 1) * limit, page * limit);

  success(res, slice, 'Reports loaded', 200, { page, limit, total, pages, hasMore: page * pages < total });
});

/**
 * PATCH /super-owner/reports/:id  { status: 'open'|'reviewed'|'resolved' }
 * :id is the full AppSettings key (report:<ts>-<rand>) URL-encoded.
 */
const resolveReport = asyncHandler(async (req, res) => {
  const id = decodeURIComponent(String(req.params.id));
  if (!id.startsWith(REPORT_PREFIX)) throw new AppError('Invalid report id', 400, 'VALIDATION');
  const status = req.body && req.body.status;
  if (!['open', 'reviewed', 'resolved'].includes(status)) {
    throw new AppError('status must be open|reviewed|resolved', 400, 'VALIDATION');
  }
  const report = await readJson(id);
  if (!report) throw new AppError('Report not found', 404, 'NOT_FOUND');
  report.status = status;
  report.updatedAt = new Date().toISOString();
  report.reviewedBy = req.user.id;
  await prisma.appSettings.update({ where: { key: id }, data: { value: JSON.stringify(report) } });
  success(res, { id, status }, 'Report updated');
});

/**
 * GET /chat/conversations/:id/peer
 * The OTHER participant's user id/name for a conversation. Needed by the
 * owner-chat UI (its selectedConv stores only the conversation id, and
 * block/report operate on USERS). Only a participant may ask.
 */
const getConversationPeer = asyncHandler(async (req, res) => {
  const convId = String(req.params.id);
  const conv = await prisma.conversation.findUnique({
    where: { id: convId },
    select: { id: true, participants: { select: { userId: true } } },
  });
  if (!conv) throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  const mine = conv.participants.some((p) => p.userId === req.user.id);
  if (!mine) throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  const otherId = conv.participants.map((p) => p.userId).find((id) => id !== req.user.id);
  if (!otherId) throw new AppError('No peer in this conversation', 404, 'NOT_FOUND');
  const user = await prisma.user.findUnique({
    where: { id: otherId },
    select: { id: true, name: true, role: true },
  });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  success(res, user, 'Peer loaded');
});

module.exports = { blockUser, unblockUser, getMyBlocks, createReport, listReports, resolveReport, isBlockedEitherWay, getConversationPeer };
