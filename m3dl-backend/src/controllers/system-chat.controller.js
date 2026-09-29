/**
 * System Chat Controller - manages the 💪 M3DL system chat
 * System events appear here: weekly summaries, workout reminders, achievements, etc.
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');

const getSystemMessages = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { userId: req.user.id };

  const [messages, total] = await Promise.all([
    prisma.systemMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.systemMessage.count({ where }),
  ]);

  success(res, {
    messages: messages.reverse(),
    total,
    page,
    limit,
    hasMore: page * take < total,
  }, 'System messages loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const markSystemMessagesRead = asyncHandler(async (req, res) => {
  await prisma.systemMessage.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true },
  });

  success(res, null, 'All system messages marked as read');
});

const markSystemMessageRead = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const message = await prisma.systemMessage.findUnique({ where: { id } });
  if (!message) throw new AppError('Message not found', 404, 'NOT_FOUND');
  if (message.userId !== req.user.id) throw new AppError('Access denied', 403, 'ACCESS_DENIED');

  await prisma.systemMessage.update({
    where: { id },
    data: { isRead: true },
  });

  success(res, null, 'Message marked as read');
});

const getSystemUnreadCount = asyncHandler(async (req, res) => {
  const count = await prisma.systemMessage.count({
    where: { userId: req.user.id, isRead: false },
  });

  success(res, { count }, 'Unread count loaded');
});

const sendSystemMessage = asyncHandler(async (req, res) => {
  const { userId, message, type, icon } = req.body;

  if (!userId || !message) {
    throw new AppError('userId and message are required', 400, 'VALIDATION_ERROR');
  }

  const systemMessage = await prisma.systemMessage.create({
    data: {
      userId,
      message,
      type: type || 'system',
      icon: icon || '💪',
    },
  });

  // Emit real-time if socket available
  if (req.io) {
    req.io.to(userId).emit('system_message', systemMessage);
  }

  success(res, systemMessage, 'System message sent', 201);
});

const broadcastSystemMessage = asyncHandler(async (req, res) => {
  const { message, type, icon, role } = req.body;

  if (!message) {
    throw new AppError('Message is required', 400, 'VALIDATION_ERROR');
  }

  const where = {};
  if (role) where.role = role;

  const users = await prisma.user.findMany({
    where,
    select: { id: true },
  });

  const messages = await prisma.systemMessage.createMany({
    data: users.map(u => ({
      userId: u.id,
      message,
      type: type || 'announcement',
      icon: icon || '📢',
    })),
  });

  // Emit to all connected users
  if (req.io) {
    users.forEach(u => {
      req.io.to(u.id).emit('system_message', {
        message,
        type: type || 'announcement',
        icon: icon || '📢',
        createdAt: new Date(),
      });
    });
  }

  success(res, { count: messages.count }, 'System message broadcasted', 201);
});

/**
 * Send a system message to a specific user (used internally by other services)
 */
async function sendSystemMessageToUser(userId, message, type = 'system', icon = '💪') {
  try {
    const systemMessage = await prisma.systemMessage.create({
      data: { userId, message, type, icon },
    });
    return systemMessage;
  } catch (err) {
    console.error('Send system message error:', err.message);
    return null;
  }
}

module.exports = {
  getSystemMessages,
  markSystemMessagesRead,
  markSystemMessageRead,
  getSystemUnreadCount,
  sendSystemMessage,
  broadcastSystemMessage,
  sendSystemMessageToUser,
};