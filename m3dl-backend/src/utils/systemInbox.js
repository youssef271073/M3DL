const prisma = require('../config/prisma');

/**
 * معضل system-inbox helpers.
 *
 * A system card lands in two places:
 *  - SystemMessage (rendered by the SYSTEM_CHAT bridge in owner-chat + the
 *    read-only معضل channel of trainees/coaches)
 *  - ChatMessage inside the user's SYSTEM_CHAT conversation (preview + unread
 *    badge in the conversation list)
 *
 * Used by food.controller (meal publish cards) and auth/owner-actions
 * (coach signup cards).
 */
async function getOrCreateSystemConversation(userId) {
  let conversation = await prisma.conversation.findFirst({
    where: { type: 'SYSTEM_CHAT', participants: { some: { userId } } },
  });
  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: { type: 'SYSTEM_CHAT', participants: { create: [{ userId, permission: 'READ' }] } },
    });
  }
  return conversation;
}

async function pushSystemMessage(io, inboxUserId, senderId, message, messageType, payload, icon) {
  const conv = await getOrCreateSystemConversation(inboxUserId);
  await prisma.systemMessage.create({
    data: {
      userId: inboxUserId,
      message,
      type: messageType,
      icon: icon || undefined,
      payload: payload || undefined,
      isRead: false,
    },
  });
  const msg = await prisma.chatMessage.create({
    data: {
      conversationId: conv.id,
      senderId,
      receiverId: inboxUserId,
      message,
      messageType,
      payload: payload || undefined,
      isRead: false,
      isDelivered: true,
      deliveredAt: new Date(),
    },
  });
  await prisma.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: msg.createdAt } });
  try {
    if (io && typeof io.to === 'function') {
      io.to(inboxUserId).emit('message:new', {
        id: msg.id,
        conversationId: conv.id,
        senderId,
        receiverId: inboxUserId,
        message,
        messageType,
        payload,
        createdAt: msg.createdAt,
      });
    }
  } catch (err) {
    // real-time is best-effort; refresh covers it
  }
  return msg;
}

async function notifyUsers(io, userIds, senderId, message, messageType, payload, icon) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  for (const uid of ids) {
    await pushSystemMessage(io, uid, senderId, message, messageType, payload, icon);
  }
  return ids.length;
}

async function notifySuperOwners(io, senderId, message, messageType, payload, excludeUserId, icon) {
  const supers = await prisma.user.findMany({
    where: { role: 'super_owner', deletedAt: null },
    select: { id: true },
  });
  const ids = supers.map((s) => s.id).filter((id) => !excludeUserId || id !== excludeUserId);
  return notifyUsers(io, ids, senderId, message, messageType, payload, icon);
}

/** Owner user-ids that own the given gym(s). */
async function getGymOwnerIds(gymIds) {
  const ids = [...new Set((gymIds || []).filter(Boolean))];
  if (!ids.length) return [];
  const gyms = await prisma.gym.findMany({
    where: { id: { in: ids } },
    select: { ownerId: true },
  });
  return [...new Set(gyms.map((g) => g.ownerId).filter(Boolean))];
}

module.exports = {
  getOrCreateSystemConversation,
  pushSystemMessage,
  notifyUsers,
  notifySuperOwners,
  getGymOwnerIds,
};
