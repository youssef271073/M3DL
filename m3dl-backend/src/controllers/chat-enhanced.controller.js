/**
 * Chat Enhanced Controller - Adds typing indicator, read receipts, search, file upload
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const storage = require('../services/storage.service');
const cacheService = require('../services/cache.service');

/**
 * POST /chat/typing - Send typing indicator
 */
const sendTypingIndicator = asyncHandler(async (req, res) => {
  const { conversationWithId, isTyping } = req.body;
  if (!conversationWithId) throw new AppError('Conversation partner ID required', 400);

  const indicator = await prisma.typingIndicator.upsert({
    where: {
      userId_conversationWithId: {
        userId: req.user.id,
        conversationWithId,
      },
    },
    update: { isTyping, updatedAt: new Date() },
    create: {
      userId: req.user.id,
      conversationWithId,
      isTyping: isTyping || false,
    },
  });

  if (req.io) {
    req.io.to(conversationWithId).emit('typing_indicator', {
      userId: req.user.id,
      isTyping: isTyping || false,
    });
  }

  success(res, indicator, 'Typing indicator updated');
});

/**
 * PUT /chat/messages/:messageId/read - Mark message as read with seen timestamp
 */
const markAsRead = asyncHandler(async (req, res) => {
  const { messageId } = req.params;

  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message) throw new AppError('Message not found', 404, 'NOT_FOUND');
  if (message.receiverId !== req.user.id) {
    throw new AppError('You can only mark messages received by you as read', 403);
  }

  const updated = await prisma.chatMessage.update({
    where: { id: messageId },
    data: { isRead: true, seenAt: new Date(), deliveredAt: message.deliveredAt || new Date() },
  });

  if (req.io) {
    req.io.to(message.senderId).emit('message_read', {
      messageId: updated.id,
      seenAt: updated.seenAt,
    });
  }

  // Phase 2 — read changes unread counters on coach dashboard(s)
  try {
    await cacheService.invalidateCoachDashboardsForUsers([req.user.id]);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Message marked as read');
});

/**
 * POST /chat/upload - Upload file attachment for a chat message
 * Uses multipart/form-data with field name "file"
 */
const uploadChatAttachment = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError('File is required', 400, 'VALIDATION_ERROR');

  const { url } = await storage.upload(file.buffer, file.mimetype, 'chat-attachments');

  success(res, {
    url,
    name: file.originalname,
    type: file.mimetype,
    size: file.size,
  }, 'File uploaded');
});

/**
 * GET /chat/upload/:messageId/download - Get attachment download URL
 */
const getAttachmentDownload = asyncHandler(async (req, res) => {
  const { messageId } = req.params;

  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message) throw new AppError('Message not found', 404, 'NOT_FOUND');
  if (!message.attachmentUrl) throw new AppError('No attachment on this message', 404);

  success(res, {
    url: message.attachmentUrl,
    name: message.attachmentName,
    type: message.attachmentType,
  }, 'Attachment info');
});

/**
 * GET /chat/search - Search within a conversation
 * Query: ?q=keyword&conversationWithId=userId
 */
const searchMessages = asyncHandler(async (req, res) => {
  const { q, conversationWithId } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  if (!q) throw new AppError('Search query required', 400);

  let where = {};

  if (conversationWithId) {
    where = {
      isDeleted: false,
      OR: [
        { senderId: req.user.id, receiverId: conversationWithId, message: { contains: q, mode: 'insensitive' } },
        { senderId: conversationWithId, receiverId: req.user.id, message: { contains: q, mode: 'insensitive' } },
      ],
    };
  } else {
    where = {
      isDeleted: false,
      OR: [
        { senderId: req.user.id, message: { contains: q, mode: 'insensitive' } },
        { receiverId: req.user.id, message: { contains: q, mode: 'insensitive' } },
      ],
    };
  }

  const [messages, total] = await Promise.all([
    prisma.chatMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        sender: { select: { id: true, name: true } },
        receiver: { select: { id: true, name: true } },
      },
    }),
    prisma.chatMessage.count({ where }),
  ]);

  success(res, messages, 'Messages found', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

/**
 * GET /chat/conversations/search - Search conversations by name
 * Query: ?q=keyword
 */
const searchConversations = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q) throw new AppError('Search query required', 400);

  const users = await prisma.user.findMany({
    where: {
      AND: [
        { id: { not: req.user.id } },
        { name: { contains: q, mode: 'insensitive' } },
        { role: { in: ['trainee', 'coach'] } },
      ],
    },
    select: { id: true, name: true, role: true },
    take: 20,
  });

  const userIds = users.map(u => u.id);
  const existingMessages = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: req.user.id, receiverId: { in: userIds } },
        { senderId: { in: userIds }, receiverId: req.user.id },
      ],
    },
    distinct: ['senderId', 'receiverId'],
  });

  const hasConversation = new Set();
  existingMessages.forEach(m => {
    hasConversation.add(m.senderId === req.user.id ? m.receiverId : m.senderId);
  });

  const result = users.map(u => ({
    ...u,
    hasExistingConversation: hasConversation.has(u.id),
  }));

  success(res, result, 'Conversations found');
});

module.exports = {
  sendTypingIndicator,
  markAsRead,
  searchMessages,
  searchConversations,
  uploadChatAttachment,
  getAttachmentDownload,
};