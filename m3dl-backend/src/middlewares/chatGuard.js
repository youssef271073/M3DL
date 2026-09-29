/**
 * Chat Participant Validation Middleware
 *
 * Fix #1 (CRITICAL) — Ensures an authenticated user can only access
 * conversations they are a participant of. Without this, any logged-in user
 * could read/send messages in any conversation by guessing the conversation id.
 *
 * Apply as middleware on every conversation REST route BEFORE the controller:
 *
 *   router.get('/conversations/:id', authMiddleware, requireConversationParticipant('READ'), handler);
 *   router.post('/conversations/:id/messages', authMiddleware, requireConversationParticipant('WRITE'), handler);
 *   router.put('/conversations/:id/read', authMiddleware, requireConversationParticipant('READ'), handler);
 */
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

// Permission hierarchy (higher = more privilege)
const PERMISSION_LEVELS = { READ: 0, READ_ONLY: 0, WRITE: 1, SYSTEM: 2 };

/**
 * Verify that `userId` is a participant of `conversationId` and that their
 * permission meets (>=) `requiredPermission`.
 *
 * Throws AppError 403 when not authorised, 404 when the conversation does not
 * exist. Returns the participant row on success.
 *
 * @param {string} conversationId
 * @param {string} userId
 * @param {string} [requiredPermission='READ']  one of READ | READ_ONLY | WRITE | SYSTEM
 * @returns {Promise<object>} participant
 */
async function verifyParticipant(conversationId, userId, requiredPermission = 'READ') {
  if (!conversationId || !userId) {
    throw new AppError('Conversation and user are required', 400, 'VALIDATION_ERROR');
  }

  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId },
    },
  });

  if (!participant) {
    // Do not reveal the conversation exists when the caller is not a member.
    throw new AppError('Access denied', 403, 'NOT_CONVERSATION_PARTICIPANT');
  }

  const userLevel = PERMISSION_LEVELS[participant.permission] ?? -1;
  const requiredLevel = PERMISSION_LEVELS[requiredPermission] ?? 0;
  if (userLevel < requiredLevel) {
    throw new AppError('Insufficient permissions for this conversation', 403, 'INSUFFICIENT_PERMISSION');
  }

  return participant;
}

/**
 * Express middleware factory.
 * `requiredPermission` defaults to READ.
 * Reads the conversation id from `req.params.id`.
 */
function requireConversationParticipant(requiredPermission = 'READ') {
  return async (req, res, next) => {
    try {
      const conversationId = req.params?.id;
      if (!conversationId) {
        // Some routes place the conversation id elsewhere (e.g. body.message.conversationId)
        return next(new AppError('Conversation id is required', 400, 'VALIDATION_ERROR'));
      }
      req.conversationParticipant = await verifyParticipant(
        conversationId,
        req.user.id,
        requiredPermission,
      );
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Socket.IO-style guard (for reuse in socket handlers, which are not Express
 * middleware but still need the same participant check before acting).
 * Returns the participant or null (does not throw).
 */
async function isParticipant(conversationId, userId) {
  if (!conversationId || !userId) return false;
  try {
    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { id: true },
    });
    return !!participant;
  } catch (err) {
    return false;
  }
}

module.exports = {
  verifyParticipant,
  requireConversationParticipant,
  isParticipant,
};