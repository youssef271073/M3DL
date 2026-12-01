const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');
const { parsePagination } = require('../utils/pagination');
const notificationService = require('../services/notification.service');
const cacheService = require('../services/cache.service');
const {
  getOwnerGymIds,
  getCoachTraineePairsForGyms,
  assertOwnerCanAccessConversation,
  assertCoachTraineeShareGym,
  assertCanAccessDirectChat,
  findActiveRelationByUserIds,
  getOrCreateDirectChatForPair,
  conversationRoom,
} = require('../utils/ownerChatAccess');

/**
 * Get or create a DIRECT_CHAT conversation for a coach↔trainee pair.
 * Shared helper lives in utils/ownerChatAccess.js (also used by the Store
 * Ask My Coach flow so Store inquiries reuse the exact same conversation).
 */

function buildMessagePayload(chatMessage) {
  return {
    id: chatMessage.id,
    senderId: chatMessage.senderId,
    receiverId: chatMessage.receiverId,
    message: chatMessage.message,
    isRead: chatMessage.isRead,
    createdAt: chatMessage.createdAt,
    sender: chatMessage.sender,
    receiver: chatMessage.receiver,
  };
}

async function emitRealtimeMessage(io, chatMessage) {
  const payload = buildMessagePayload(chatMessage);

  io.to(chatMessage.senderId).emit('new_message', payload);
  io.to(chatMessage.receiverId).emit('new_message', payload);

  try {
    const relation = await findActiveRelationByUserIds(
      chatMessage.senderId,
      chatMessage.receiverId,
    );
    if (!relation) return;

    io.to(conversationRoom(relation.id)).emit('receive_message', {
      ...payload,
      conversationId: relation.id,
    });
  } catch (err) {
    console.error('Owner observation emit failed:', err.message);
  }
}

// ================= SEND MESSAGE =================

const sendMessage = asyncHandler(async (req, res) => {
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    throw new AppError('Owners have read-only chat access', 403, 'READ_ONLY');
  }

  const { receiverId, content, message } = req.body;
  const messageText = normalizeString(content || message);

  if (!receiverId || !messageText) {
    throw new AppError('Receiver and message are required', 400, 'VALIDATION_ERROR');
  }
  
  // Get sender profile based on role
  let senderProfile = null;
  if (req.user.role === 'trainee') {
    senderProfile = await prisma.traineeProfile.findUnique({
      where: { userId: req.user.id },
      include: { user: true },
    });
  } else if (req.user.role === 'coach') {
    senderProfile = await prisma.coachProfile.findUnique({
      where: { userId: req.user.id },
      include: { user: true },
    });
  }
  
  // Validate receiver exists
  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    include: { coachProfile: true, traineeProfile: true },
  });
  
  if (!receiver) {
    throw new AppError('Receiver not found', 404, 'NOT_FOUND');
  }

  // Moderation (Play requirement): either side may have blocked the other.
  const moderation = require('./moderation.controller');
  if (await moderation.isBlockedEitherWay(req.user.id, receiverId)) {
    throw new AppError('You cannot message this user', 403, 'BLOCKED');
  }

  // Role-based chat rules
  if (req.user.role === 'trainee') {
    if (receiver.role === 'super_owner') {
      // 💬 Support chat with معضل — allowed for every trainee (no extra checks).
    } else if (receiver.role === 'owner') {
      // Trainee ↔ his gym's owner.
      const sharedGym = await prisma.gym.findFirst({
        where: {
          ownerId: receiverId,
          trainees: { some: { traineeId: senderProfile?.id } },
        },
        select: { id: true },
      });
      if (!sharedGym || !senderProfile) {
        throw new AppError('You can only message your gym owner', 403, 'ACCESS_DENIED');
      }
    } else if (receiver.role === 'coach') {
      const coachRelation = await prisma.coachTrainee.findFirst({
        where: {
          traineeId: senderProfile.id,
          coachId: receiver.coachProfile?.id,
          status: 'active',
        },
      });

      if (!coachRelation) {
        throw new AppError('You can only message your assigned coach', 403, 'ACCESS_DENIED');
      }

      await assertCoachTraineeShareGym(
        receiver.coachProfile.id,
        senderProfile.id,
      );
    } else {
      throw new AppError('Trainees can only message their coach, their gym owner or معضل', 403, 'ACCESS_DENIED');
    }
  }

  if (req.user.role === 'coach') {
    if (receiver.role === 'super_owner') {
      // 💬 Support chat with معضل — allowed for every coach (no extra checks).
    } else if (receiver.role === 'owner') {
      // Coach ↔ owner of a gym the coach belongs to.
      const sharedGym = await prisma.gym.findFirst({
        where: {
          ownerId: receiverId,
          coaches: { some: { coachId: senderProfile?.id } },
        },
        select: { id: true },
      });
      if (!sharedGym || !senderProfile) {
        throw new AppError('You can only message the owner of your gym', 403, 'ACCESS_DENIED');
      }
    } else if (receiver.role === 'trainee') {
      const coachRelation = await prisma.coachTrainee.findFirst({
        where: {
          coachId: senderProfile.id,
          traineeId: receiver.traineeProfile?.id,
          status: 'active',
        },
      });

      if (!coachRelation) {
        throw new AppError('This trainee is not assigned to you', 403, 'ACCESS_DENIED');
      }

      await assertCoachTraineeShareGym(
        senderProfile.id,
        receiver.traineeProfile.id,
      );
    } else {
      throw new AppError('Coaches can only message assigned trainees, the gym owner or معضل', 403, 'ACCESS_DENIED');
    }
  }
  
  // Sprint 17.11: migrate legacy coach/trainee chat to the Conversation architecture.
  // Get-or-create the DIRECT_CHAT conversation so ChatMessage carries conversationId
  // and unified chat notifications flow through NotificationService.
  const conversation = await getOrCreateDirectChatForPair(
    req.user.role === 'coach' ? req.user.id : receiverId,
    req.user.role === 'trainee' ? req.user.id : receiverId,
  );

  // Create message (with conversationId)
  const chatMessage = await prisma.$transaction(async (tx) => {
    const msg = await tx.chatMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: req.user.id,
        receiverId,
        message: messageText,
        isRead: false,
      },
      include: {
        sender: { select: { id: true, name: true, role: true } },
        receiver: { select: { id: true, name: true, role: true } },
      },
    });

    // Update lastMessageAt for conversation sorting
    await tx.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: msg.createdAt },
    });

    return msg;
  });
  
  if (req.io) {
    await emitRealtimeMessage(req.io, chatMessage);
    console.log(`📨 Real-time message delivered to sender, receiver, and observation rooms`);
  }

  // Sprint 17.11: unified chat notifications via NotificationService.
  // Error-isolated — a notification failure must never break chat delivery.
  try {
    await notificationService.handleNewChatMessage(chatMessage, conversation, req.io);
  } catch (notifErr) {
    console.error('[Sprint 17.11] Legacy chat notification creation failed:', notifErr.message);
  }

  // Phase 2 — message sent -> unread counters changed on coach dashboard(s)
  try {
    await cacheService.invalidateCoachDashboardsForUsers([req.user.id, receiverId]);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, chatMessage, 'Message sent', 201);
});

// ================= GET CONVERSATIONS =================

const getMyConversations = asyncHandler(async (req, res) => {
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    throw new AppError('Use GET /api/owner/chat/conversations for owner chat', 403, 'READ_ONLY');
  }

  const userId = req.user.id;
  let senderProfile = null;

  if (req.user.role === 'trainee') {
    senderProfile = await prisma.traineeProfile.findUnique({
      where: { userId: req.user.id },
    });
  } else if (req.user.role === 'coach') {
    senderProfile = await prisma.coachProfile.findUnique({
      where: { userId: req.user.id },
    });
  }
  
  const conversationIds = [];

  if (req.user.role === 'trainee' && senderProfile) {
    const relations = await prisma.coachTrainee.findMany({
      where: { traineeId: senderProfile.id, status: 'active' },
      include: { coach: { include: { user: { select: { id: true } } } } },
    });
    relations.forEach((rel) => {
      if (rel.coach?.user?.id) conversationIds.push(rel.coach.user.id);
    });
  }

  if (req.user.role === 'coach' && senderProfile) {
    const relations = await prisma.coachTrainee.findMany({
      where: { coachId: senderProfile.id, status: 'active' },
      include: { trainee: { include: { user: { select: { id: true } } } } },
    });
    relations.forEach((rel) => {
      if (rel.trainee?.user?.id) conversationIds.push(rel.trainee.user.id);
    });
  }

  // معضل support chat + gym-owner chats are available to trainees & coaches.
  if (
    (req.user.role === 'trainee' || req.user.role === 'coach') &&
    senderProfile
  ) {
    const gymWhere = req.user.role === 'trainee'
      ? { trainees: { some: { traineeId: senderProfile.id } } }
      : { coaches: { some: { coachId: senderProfile.id } } };

    const [gymOwners, superOwners, exchanged] = await Promise.all([
      prisma.gym.findMany({ where: gymWhere, select: { ownerId: true } }),
      prisma.user
        .findMany({
          where: { role: 'super_owner', deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        })
        .then((list) => list.slice(0, 1)), // primary معضل inbox
      prisma.user.findMany({
        where: {
          id: { not: userId },
          role: { in: ['owner', 'super_owner'] },
          OR: [
            { sentMessages: { some: { receiverId: userId } } },
            { receivedMessages: { some: { senderId: userId } } },
          ],
        },
        select: { id: true },
      }),
    ]);

    gymOwners.forEach((g) => conversationIds.push(g.ownerId));
    superOwners.forEach((u) => conversationIds.push(u.id));
    exchanged.forEach((u) => conversationIds.push(u.id));
  }

  const uniqueConversationIds = [...new Set(conversationIds)].filter(
    (id) => id && id !== userId,
  );

  // Batch fetch all users in one query
  const users = await prisma.user.findMany({
    where: { id: { in: uniqueConversationIds } },
    select: { id: true, name: true, role: true },
  });
  const userMap = {};
  users.forEach(u => { userMap[u.id] = u; });

  // Batch fetch last messages for all conversations using a single query
  const lastMessageMap = {};
  if (uniqueConversationIds.length > 0) {
    const allLastMessages = await prisma.chatMessage.findMany({
      where: {
        OR: uniqueConversationIds.flatMap(otherUserId => [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ]),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: { select: { id: true, name: true } },
      },
    });
    // Group by conversation partner and keep only the latest per partner
    const latestPerPartner = {};
    allLastMessages.forEach(msg => {
      const partnerId = msg.senderId === userId ? msg.receiverId : msg.senderId;
      if (!latestPerPartner[partnerId] || msg.createdAt > latestPerPartner[partnerId].createdAt) {
        latestPerPartner[partnerId] = msg;
      }
    });
    Object.assign(lastMessageMap, latestPerPartner);
  }

  // Batch fetch unread counts for all conversations using a single query
  const unreadCountMap = {};
  if (uniqueConversationIds.length > 0) {
    const unreadAggs = await prisma.chatMessage.groupBy({
      by: ['senderId'],
      where: {
        senderId: { in: uniqueConversationIds },
        receiverId: userId,
        isRead: false,
      },
      _count: true,
    });
    unreadAggs.forEach(agg => {
      unreadCountMap[agg.senderId] = agg._count;
    });
  }

  const { page, limit, skip, take } = parsePagination(req.query);

  let conversations = uniqueConversationIds.map(otherUserId => ({
    user: userMap[otherUserId] || null,
    lastMessage: lastMessageMap[otherUserId] || null,
    unreadCount: unreadCountMap[otherUserId] || 0,
  }));
  
  const total = conversations.length;
  conversations = conversations.slice(skip, skip + take);

  success(res, conversations, 'Conversations loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

// ================= GET CONVERSATION =================

const getConversation = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);
  const { cursor } = req.query;
  
  await assertCanAccessDirectChat(req.user.id, req.user.role, userId);
  
  // Mark messages as read
  await prisma.chatMessage.updateMany({
    where: {
      senderId: userId,
      receiverId: req.user.id,
      isRead: false,
    },
    data: { isRead: true },
  });

  // Sprint 17.11: sync chat notifications → read for this conversation.
  // Find the DIRECT_CHAT conversation for this pair and mark its chat
  // notifications as read, so the Notification Center stays synchronized.
  try {
    const directConv = await prisma.conversation.findFirst({
      where: {
        type: 'DIRECT_CHAT',
        AND: [
          { participants: { some: { userId: req.user.id, permission: 'WRITE' } } },
          { participants: { some: { userId, permission: 'WRITE' } } },
        ],
      },
      select: { id: true },
    });
    if (directConv) {
      await notificationService.markChatNotificationsRead(directConv.id, req.user.id, req.io);
    }
  } catch (notifErr) {
    console.error('[Sprint 17.11] Legacy chat notification read-sync failed:', notifErr.message);
  }
  
  const messages = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: req.user.id, receiverId: userId },
        { senderId: userId, receiverId: req.user.id },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip }),
    include: {
      sender: { select: { id: true, name: true, role: true } },
      receiver: { select: { id: true, name: true, role: true } },
    },
  });
  
  const nextCursor = messages.length === take ? messages[messages.length - 1].id : null;
  
  success(res, messages, 'Messages loaded', 200, { nextCursor });
});

// ================= OWNER: READ-ONLY COACH ↔ TRAINEE CHATS =================

const getOwnerConversations = asyncHandler(async (req, res) => {
  const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
  const pairs = await getCoachTraineePairsForGyms(gymIds);

  if (pairs.length === 0) {
    return success(res, [], 'Owner conversations loaded');
  }

  // Build all user ID pairs for batch query
  const pairUserIds = pairs.map(rel => ({
    coachUserId: rel.coach.user.id,
    traineeUserId: rel.trainee.user.id,
  }));

  // Batch fetch last messages for all pairs in a single query
  const allPairConditions = pairUserIds.flatMap(p => [
    { senderId: p.coachUserId, receiverId: p.traineeUserId },
    { senderId: p.traineeUserId, receiverId: p.coachUserId },
  ]);

  const allMessages = await prisma.chatMessage.findMany({
    where: { OR: allPairConditions },
    orderBy: { createdAt: 'desc' },
    include: {
      sender: { select: { id: true, name: true, role: true } },
    },
  });

  // Group messages by pair and find latest + count per pair
  const pairKey = (cId, tId) => `${cId}_${tId}`;
  const lastMessageByPair = {};
  const countByPair = {};

  pairUserIds.forEach(p => {
    const key = pairKey(p.coachUserId, p.traineeUserId);
    lastMessageByPair[key] = null;
    countByPair[key] = 0;
  });

  allMessages.forEach(msg => {
    pairUserIds.forEach(p => {
      const key = pairKey(p.coachUserId, p.traineeUserId);
      const isMatch =
        (msg.senderId === p.coachUserId && msg.receiverId === p.traineeUserId) ||
        (msg.senderId === p.traineeUserId && msg.receiverId === p.coachUserId);
      if (isMatch) {
        countByPair[key]++;
        if (!lastMessageByPair[key] || msg.createdAt > lastMessageByPair[key].createdAt) {
          lastMessageByPair[key] = msg;
        }
      }
    });
  });

  const conversations = pairs.map((rel) => {
    const key = pairKey(rel.coach.user.id, rel.trainee.user.id);
    return {
      id: rel.id,
      conversationId: rel.id,
      coach: rel.coach.user,
      trainee: rel.trainee.user,
      lastMessage: lastMessageByPair[key] || null,
      messageCount: countByPair[key] || 0,
    };
  });

  conversations.sort((a, b) => {
    const ta = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const tb = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return tb - ta;
  });

  success(res, conversations, 'Owner conversations loaded');
});

const getOwnerConversation = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { page, limit, skip, take } = parsePagination(req.query);
  const { cursor } = req.query;

  const relation = await assertOwnerCanAccessConversation(
    req.user.id,
    req.user.role,
    conversationId,
  );

  const coachUserId = relation.coach.user.id;
  const traineeUserId = relation.trainee.user.id;

  const messages = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: coachUserId, receiverId: traineeUserId },
        { senderId: traineeUserId, receiverId: coachUserId },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip }),
    include: {
      sender: { select: { id: true, name: true, role: true } },
      receiver: { select: { id: true, name: true, role: true } },
    },
  });

  const nextCursor = messages.length === take ? messages[messages.length - 1].id : null;

  success(res, {
    conversationId: relation.id,
    coach: relation.coach.user,
    trainee: relation.trainee.user,
    messages,
  }, 'Conversation loaded', 200, { nextCursor });
});

// ================= OWNER: VIEW ALL CHATS (legacy) =================

const getAllChats = asyncHandler(async (req, res) => {
  if (!['owner', 'super_owner'].includes(req.user.role)) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  const { role, search } = req.query;
  
  // Scope to owner's gyms if not super_owner
  let scopedUserIds = [];
  if (req.user.role === 'owner') {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = myGyms.map(g => g.id);
    
    const [gymCoaches, gymTrainees] = await Promise.all([
      prisma.gymCoach.findMany({ where: { gymId: { in: gymIds } }, select: { coachId: true } }),
      prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } }),
    ]);
    
    const coachUserIds = (await prisma.coachProfile.findMany({
      where: { id: { in: gymCoaches.map(c => c.coachId) } },
      select: { userId: true }
    })).map(c => c.userId);
    
    const traineeUserIds = (await prisma.traineeProfile.findMany({
      where: { id: { in: gymTrainees.map(t => t.traineeId) } },
      select: { userId: true }
    })).map(t => t.userId);
    
    scopedUserIds = [...new Set([...coachUserIds, ...traineeUserIds])];
  }
  
  // SECURITY HIGH-1: For owners with no gym members yet, return empty — never leak cross-tenant chats
  if (req.user.role !== 'super_owner' && scopedUserIds.length === 0) {
    return success(res, [], 'No users in scope');
  }

  const where = {};
  if (role) where.role = role;
  if (search) {
    where.name = { contains: search, mode: 'insensitive' };
  }
  if (req.user.role !== 'super_owner') {
    where.id = { in: scopedUserIds };
  }
  
  const users = await prisma.user.findMany({
    where: {
      ...where,
      role: { in: ['coach', 'trainee'] },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      coachProfile: {
        include: {
          coachRelations: {
            where: { status: 'active' },
            include: {
              trainee: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
        },
      },
      traineeProfile: {
        include: {
          coachRelations: {
            where: { status: 'active' },
            include: {
              coach: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
        },
      },
    },
  });
  
  // Batch fetch recent messages for all users in one query
  const userIds = users.map(u => u.id);
  const allRecentMessages = userIds.length > 0
    ? await prisma.chatMessage.findMany({
        where: {
          OR: [
            { senderId: { in: userIds } },
            { receiverId: { in: userIds } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: userIds.length * 5,
        include: {
          sender: { select: { id: true, name: true, role: true } },
          receiver: { select: { id: true, name: true, role: true } },
        },
      })
    : [];
  
  // Group recent messages by userId (max 5 per user)
  const recentMessagesMap = {};
  const userIdSet = new Set(userIds);
  allRecentMessages.forEach(msg => {
    [msg.senderId, msg.receiverId].forEach(id => {
      if (!userIdSet.has(id)) return;
      if (!recentMessagesMap[id]) recentMessagesMap[id] = [];
      if (recentMessagesMap[id].length < 5) {
        recentMessagesMap[id].push(msg);
      }
    });
  });
  
  const usersWithChats = users.map((user) => ({
    ...user,
    recentMessages: recentMessagesMap[user.id] || [],
  }));
  
  success(res, usersWithChats, 'All chats loaded');
});

// ================= DELETE MESSAGE =================

const deleteMessage = asyncHandler(async (req, res) => {
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    throw new AppError('Owners have read-only chat access', 403, 'READ_ONLY');
  }

  const { messageId } = req.params;
  
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
  });
  
  if (!message) {
    throw new AppError('Message not found', 404, 'NOT_FOUND');
  }
  
  if (message.senderId !== req.user.id) {
    throw new AppError('You can only delete your own messages', 403, 'ACCESS_DENIED');
  }
  
  await prisma.chatMessage.delete({
    where: { id: messageId },
  });
  
  success(res, null, 'Message deleted');
});

// ================= معضل SUPPORT TARGET =================

const getSupportTarget = asyncHandler(async (req, res) => {
  const superOwner = await prisma.user.findFirst({
    where: { role: 'super_owner', deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, role: true, avatarUrl: true },
  });

  if (!superOwner) {
    throw new AppError('Support is not available yet', 404, 'NOT_FOUND');
  }

  success(res, superOwner, 'Support target loaded');
});

// ================= COACH: EX-PLAYERS (سابه) =================

const getExTrainees = asyncHandler(async (req, res) => {
  if (req.user.role !== 'coach') {
    throw new AppError('Coaches only', 403, 'ACCESS_DENIED');
  }

  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const relations = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfile.id, status: { not: 'active' } },
    orderBy: [{ endedAt: 'desc' }, { createdAt: 'desc' }],
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, avatarUrl: true } } },
      },
    },
  });

  const items = relations
    .filter((rel) => rel.trainee?.user)
    .map((rel) => {
      const snap = rel.traineeSnapshot || {};
      return {
        relationId: rel.id,
        userId: rel.trainee.user.id,
        name: snap.name || rel.trainee.user.name,
        avatarUrl: snap.avatarUrl !== undefined && snap.avatarUrl !== null
          ? snap.avatarUrl
          : (rel.trainee.user.avatarUrl || null),
        status: rel.status,
        endedReason: rel.endedReason,
        endedAt: rel.endedAt || rel.updatedAt,
        weightKg: snap.weightKg ?? rel.trainee.weightKg ?? null,
        heightCm: snap.heightCm ?? rel.trainee.heightCm ?? null,
        goal: snap.goal ?? rel.trainee.goal ?? null,
        age: snap.age ?? rel.trainee.age ?? null,
        isFrozenSnapshot: Boolean(rel.traineeSnapshot),
      };
    });

  success(res, items, 'Ex-players loaded');
});

const getExTraineeProfile = asyncHandler(async (req, res) => {
  if (req.user.role !== 'coach') {
    throw new AppError('Coaches only', 403, 'ACCESS_DENIED');
  }

  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const relation = await prisma.coachTrainee.findFirst({
    where: {
      coachId: coachProfile.id,
      status: { not: 'active' },
      trainee: { userId: req.params.userId },
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, avatarUrl: true, role: true } } },
      },
    },
  });

  if (!relation) {
    throw new AppError('No former player found with this profile', 404, 'NOT_FOUND');
  }

  const snap = relation.traineeSnapshot || {};
  const t = relation.trainee;

  success(res, {
    userId: t.user.id,
    name: snap.name || t.user.name,
    avatarUrl: snap.avatarUrl ?? t.user.avatarUrl ?? null,
    role: 'trainee',
    age: snap.age ?? t.age ?? null,
    heightCm: snap.heightCm ?? t.heightCm ?? null,
    weightKg: snap.weightKg ?? t.weightKg ?? null,
    goal: snap.goal ?? t.goal ?? null,
    experience: snap.experience ?? t.experience ?? null,
    isFrozenSnapshot: Boolean(relation.traineeSnapshot),
    endedAt: relation.endedAt || relation.updatedAt,
    endedReason: relation.endedReason,
    chatAllowed: false, // former players are read-only — no chat
  }, 'Former player profile loaded');
});

// ================= CONTACT PROFILE (avatar tap) =================

const getContactProfile = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { coachProfile: true, traineeProfile: true },
  });

  if (!target || target.deletedAt) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  let allowed = false;

  if (userId === req.user.id) {
    allowed = true;
  } else {
    // Reuse the chat access rules (coach↔trainee, gym owner, معضل support).
    try {
      await assertCanAccessDirectChat(req.user.id, req.user.role, userId);
      allowed = true;
    } catch (accessErr) {
      allowed = false;
    }

    // Coach viewing a FORMER player's frozen profile (read-only, no chat).
    if (!allowed && req.user.role === 'coach' && target.traineeProfile) {
      const coachProfile = await prisma.coachProfile.findUnique({
        where: { userId: req.user.id },
        select: { id: true },
      });
      if (coachProfile) {
        const endedRelation = await prisma.coachTrainee.findFirst({
          where: {
            coachId: coachProfile.id,
            traineeId: target.traineeProfile.id,
            status: { not: 'active' },
          },
          select: { id: true, traineeSnapshot: true, endedAt: true, endedReason: true },
        });
        if (endedRelation) {
          allowed = true;
          const snap = endedRelation.traineeSnapshot || {};
          return success(res, {
            user: {
              id: target.id,
              name: snap.name || target.name,
              role: target.role,
              avatarUrl: snap.avatarUrl ?? target.avatarUrl ?? null,
            },
            trainee: {
              age: snap.age ?? target.traineeProfile.age ?? null,
              heightCm: snap.heightCm ?? target.traineeProfile.heightCm ?? null,
              weightKg: snap.weightKg ?? target.traineeProfile.weightKg ?? null,
              goal: snap.goal ?? target.traineeProfile.goal ?? null,
              experience: snap.experience ?? target.traineeProfile.experience ?? null,
            },
            isFrozenSnapshot: Boolean(endedRelation.traineeSnapshot),
            endedAt: endedRelation.endedAt,
            endedReason: endedRelation.endedReason,
            chatAllowed: false,
          }, 'Contact profile loaded');
        }
      }
    }
  }

  if (!allowed) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  const payload = {
    user: {
      id: target.id,
      name: target.name,
      role: target.role,
      avatarUrl: target.avatarUrl,
    },
    coach: null,
    trainee: null,
    chatAllowed: true,
  };

  if (target.role === 'coach' && target.coachProfile) {
    const certs = await prisma.coachCertificate.findMany({
      where: { coachId: target.coachProfile.id },
      select: { id: true, name: true, issuer: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }).catch(() => []);
    payload.coach = {
      specialization: target.coachProfile.specialization,
      yearsOfExperience: target.coachProfile.yearsOfExperience,
      biography: target.coachProfile.biography,
      languages: target.coachProfile.languages,
      coachType: target.coachProfile.coachType,
      verifiedCoach: target.coachProfile.verifiedCoach,
      acceptingNewTrainees: target.coachProfile.acceptingNewTrainees,
      certificates: certs,
    };
  } else if (target.role === 'trainee' && target.traineeProfile) {
    payload.trainee = {
      age: target.traineeProfile.age,
      heightCm: target.traineeProfile.heightCm,
      weightKg: target.traineeProfile.weightKg,
      goal: target.traineeProfile.goal,
      experience: target.traineeProfile.experience,
    };
  }

  success(res, payload, 'Contact profile loaded');
});

module.exports = {
  sendMessage,
  getMyConversations,
  getConversation,
  getOwnerConversations,
  getOwnerConversation,
  getAllChats,
  deleteMessage,
  getSupportTarget,
  getExTrainees,
  getExTraineeProfile,
  getContactProfile,
};