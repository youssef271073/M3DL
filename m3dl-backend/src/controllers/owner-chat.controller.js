/**
 * Owner Chat Controller — Sprint 17.7
 * Conversation-based chat architecture.
 * 
 * Supports:
 * - SYSTEM_CHAT: M3DL System conversations (one per user)
 * - OWNER_CHAT: Owner ↔ Coach / Owner ↔ Trainee direct messages
 * - DIRECT_CHAT: Coach ↔ Trainee (owner adds as READ_ONLY observer)
 * 
 * Backward compatible: All existing endpoints remain unchanged.
 * New endpoints use the Conversation model.
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { normalizeString } = require('../utils/helpers');
const notificationService = require('../services/notification.service');
const cacheService = require('../services/cache.service');
const {
  getOwnerGymIds,
  getCoachTraineePairsForGyms,
  assertOwnerCanAccessConversation,
} = require('../utils/ownerChatAccess');

// =============================================
// HELPERS
// =============================================

/**
 * Get or create a SYSTEM_CHAT conversation for a user
 */
async function getOrCreateSystemChat(userId) {
  let conversation = await prisma.conversation.findFirst({
    where: {
      type: 'SYSTEM_CHAT',
      participants: { some: { userId } },
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        type: 'SYSTEM_CHAT',
        participants: {
          create: [
            { userId, permission: 'READ' },
            // System bot participant (references a non-existent user ID as placeholder)
            // Messages are sent via the broadcast endpoint, not by a real user
          ],
        },
      },
      include: {
        participants: {
          include: { user: { select: { id: true, name: true, role: true } } },
        },
      },
    });
  }

  return conversation;
}

/**
 * Get or create a DIRECT_CHAT conversation for a coach↔trainee pair
 * This is used for owner observation
 */
async function getOrCreateDirectChat(coachUserId, traineeUserId) {
  // Find existing conversation where both users are participants
  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'DIRECT_CHAT',
      AND: [
        { participants: { some: { userId: coachUserId } } },
        { participants: { some: { userId: traineeUserId } } },
      ],
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  if (existing) return existing;

  // Create new DIRECT_CHAT conversation
  return prisma.conversation.create({
    data: {
      type: 'DIRECT_CHAT',
      participants: {
        create: [
          { userId: coachUserId, permission: 'WRITE' },
          { userId: traineeUserId, permission: 'WRITE' },
        ],
      },
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });
}

/**
 * Get or create an OWNER_CHAT conversation between owner and another user
 */
async function getOrCreateOwnerChat(ownerId, otherUserId) {
  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'OWNER_CHAT',
      AND: [
        { participants: { some: { userId: ownerId } } },
        { participants: { some: { userId: otherUserId } } },
      ],
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  if (existing) return existing;

  return prisma.conversation.create({
    data: {
      type: 'OWNER_CHAT',
      participants: {
        create: [
          { userId: ownerId, permission: 'WRITE' },
          { userId: otherUserId, permission: 'WRITE' },
        ],
      },
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });
}

/**
 * Verify user has required permission in a conversation
 */
async function assertConversationPermission(conversationId, userId, requiredPermission) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId },
    },
  });

  if (!participant) {
    throw new AppError('Access denied: not a participant', 403, 'ACCESS_DENIED');
  }

  const permissionHierarchy = { READ: 0, READ_ONLY: 0, WRITE: 1, SYSTEM: 2 };
  const userLevel = permissionHierarchy[participant.permission] ?? -1;
  const requiredLevel = permissionHierarchy[requiredPermission] ?? 0;

  if (userLevel < requiredLevel) {
    throw new AppError('Access denied: insufficient permissions', 403, 'ACCESS_DENIED');
  }

  return participant;
}

/**
 * Emit real-time message events to conversation participants
 */
async function emitMessageEvent(io, conversationId, message, senderId) {
  if (!io) return;

  // Get all participants of this conversation
  const participants = await prisma.conversationParticipant.findMany({
    where: { conversationId },
    select: { userId: true, permission: true },
  });

  // Emit to each participant's personal room (all sockets join their own userId room)
  // This avoids duplicate delivery for participants who also joined the conversation room
  participants.forEach(p => {
    io.to(p.userId).emit('message:new', {
      conversationId,
      message,
      senderId,
    });
  });

  // Emit conversation:updated for sorting (to personal rooms — all participants join their own userId room)
  participants.forEach(p => {
    io.to(p.userId).emit('conversation:updated', {
      conversationId,
      lastMessageAt: message.createdAt,
    });
  });
}

// =============================================
// ENDPOINTS
// =============================================

/**
 * GET /conversations
 * List all conversations for the current user, grouped by type.
 * Returns: { system, direct, observed }
 */
const listConversations = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const role = req.user.role;

  // ============ PHASE 1: AUTO-CREATE MISSING CONVERSATIONS ============

  // 1. SYSTEM_CHAT: auto-create on first access
  await getOrCreateSystemChat(userId);

  // 2. OWNER_CHAT: auto-create for owner's gym users (coaches + trainees)
  // Sprint 17.7.4: batch query existing conversations, then create missing ones in parallel (no N+1).
  if (role === 'owner' || role === 'super_owner') {
    const gymIds = await getOwnerGymIds(userId, role);
    if (gymIds.length > 0) {
      const [gymCoaches, gymTrainees] = await Promise.all([
        prisma.gymCoach.findMany({ where: { gymId: { in: gymIds } }, select: { coachId: true } }),
        prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } }),
      ]);

      const [coachUsers, traineeUsers] = await Promise.all([
        prisma.coachProfile.findMany({
          where: { id: { in: gymCoaches.map(c => c.coachId) } },
          select: { userId: true },
        }),
        prisma.traineeProfile.findMany({
          where: { id: { in: gymTrainees.map(t => t.traineeId) } },
          select: { userId: true },
        }),
      ]);

      const scopedUserIds = [...new Set([
        ...coachUsers.map(c => c.userId),
        ...traineeUsers.map(t => t.userId),
      ])].filter(id => id !== userId);

      if (scopedUserIds.length > 0) {
        // One batch query: find existing OWNER_CHAT conversations with these users
        const existingChats = await prisma.conversation.findMany({
          where: {
            type: 'OWNER_CHAT',
            AND: [
              { participants: { some: { userId } } },
              { participants: { some: { userId: { in: scopedUserIds } } } },
            ],
          },
          select: {
            participants: { where: { userId: { in: scopedUserIds } }, select: { userId: true } },
          },
        });
        const haveChatUserIds = new Set(existingChats.flatMap(c => c.participants.map(p => p.userId)));
        const missingUserIds = scopedUserIds.filter(id => !haveChatUserIds.has(id));

        // Create missing OWNER_CHAT conversations in parallel
        await Promise.all(missingUserIds.map(otherUserId =>
          prisma.conversation.create({
            data: {
              type: 'OWNER_CHAT',
              participants: {
                create: [
                  { userId, permission: 'WRITE' },
                  { userId: otherUserId, permission: 'WRITE' },
                ],
              },
            },
          })
        ));
      }
    }
  }

  // 3. DIRECT_CHAT (observation): auto-create for coach↔trainee pairs in owner's gyms
  // Sprint 17.7.4: batch query existing direct chats + observer links, then create missing in parallel.
  if (role === 'owner' || role === 'super_owner') {
    const gymIds = await getOwnerGymIds(userId, role);
    const pairs = await getCoachTraineePairsForGyms(gymIds);

    if (pairs.length > 0) {
      const pairUsers = pairs.map(rel => ({
        coachUserId: rel.coach.user.id,
        traineeUserId: rel.trainee.user.id,
      }));

      // One batch query: existing DIRECT_CHAT conversations involving these users
      const existingDirectChats = await prisma.conversation.findMany({
        where: {
          type: 'DIRECT_CHAT',
          AND: [
            { participants: { some: { userId: { in: pairUsers.map(p => p.coachUserId) } } } },
            { participants: { some: { userId: { in: pairUsers.map(p => p.traineeUserId) } } } },
          ],
        },
        select: { id: true, participants: { select: { userId: true } } },
      });

      // Match existing conversations to pairs
      const matchedPairKeys = new Set();
      existingDirectChats.forEach(conv => {
        const userIds = new Set(conv.participants.map(p => p.userId));
        pairUsers.forEach(p => {
          if (userIds.has(p.coachUserId) && userIds.has(p.traineeUserId)) {
            matchedPairKeys.add(`${p.coachUserId}::${p.traineeUserId}`);
          }
        });
      });

      // Create missing DIRECT_CHAT conversations in parallel
      const missingPairs = pairUsers.filter(p => !matchedPairKeys.has(`${p.coachUserId}::${p.traineeUserId}`));
      const createdChatIds = await Promise.all(missingPairs.map(p =>
        prisma.conversation.create({
          data: {
            type: 'DIRECT_CHAT',
            participants: {
              create: [
                { userId: p.coachUserId, permission: 'WRITE' },
                { userId: p.traineeUserId, permission: 'WRITE' },
              ],
            },
          },
        }).then(c => c.id)
      ));

      // Ensure owner is a READ_ONLY observer on all relevant direct chats (existing + new)
      const allDirectChatIds = [...existingDirectChats.map(c => c.id), ...createdChatIds];
      if (allDirectChatIds.length > 0) {
        // One batch query: which of these already have the owner as observer?
        const existingObserverLinks = await prisma.conversationParticipant.findMany({
          where: { conversationId: { in: allDirectChatIds }, userId },
          select: { conversationId: true },
        });
        const observedIds = new Set(existingObserverLinks.map(l => l.conversationId));
        const missingObserveIds = allDirectChatIds.filter(id => !observedIds.has(id));

        // Batch insert missing observer links
        if (missingObserveIds.length > 0) {
          await prisma.conversationParticipant.createMany({
            data: missingObserveIds.map(conversationId => ({
              conversationId,
              userId,
              permission: 'READ_ONLY',
            })),
            skipDuplicates: true,
          });
        }
      }
    }
  }

  // ============ LOAD CONVERSATIONS ============

  const conversations = await prisma.conversation.findMany({
    where: {
      participants: { some: { userId } },
    },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          sender: { select: { id: true, name: true, role: true } },
        },
      },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  // ============ DB-BASED UNREAD COUNTS ============

  // Batch fetch unread counts from DB (no take:1, no in-memory filtering)
  const conversationIds = conversations.map(c => c.id);
  const unreadCountMap = {};
  if (conversationIds.length > 0) {
    const unreadAggs = await prisma.chatMessage.groupBy({
      by: ['conversationId'],
      where: {
        conversationId: { in: conversationIds },
        senderId: { not: userId },
        isRead: false,
      },
      _count: true,
    });
    unreadAggs.forEach(agg => {
      unreadCountMap[agg.conversationId] = agg._count;
    });
  }

  // Get my participant info for each conversation
  const result = conversations.map(conv => {
    const myParticipant = conv.participants.find(p => p.userId === userId);
    const lastMessage = conv.messages[0] || null;
    const otherParticipants = conv.participants.filter(p => p.userId !== userId);

    return {
      id: conv.id,
      type: conv.type,
      lastMessageAt: conv.lastMessageAt,
      lastMessage,
      myPermission: myParticipant?.permission,
      isPinned: myParticipant?.isPinned || false,
      isMuted: myParticipant?.isMuted || false,
      unreadCount: unreadCountMap[conv.id] || 0,
      participants: otherParticipants.map(p => ({
        id: p.user.id,
        name: p.user.name,
        role: p.user.role,
        permission: p.permission,
      })),
    };
  });

  // Separate into categories
  const system = result.filter(c => c.type === 'SYSTEM_CHAT');
  // OWNER_CHAT + WRITE DIRECT chats (support chats with معضل, coach↔owner
  // threads) are real two-way conversations — they belong in `direct`.
  const direct = result.filter(c =>
    c.type === 'OWNER_CHAT' ||
    (c.type === 'DIRECT_CHAT' && c.myPermission !== 'READ_ONLY')
  );
  const observed = result.filter(c => c.type === 'DIRECT_CHAT' && c.myPermission === 'READ_ONLY');

  success(res, { system, direct, observed }, 'Conversations loaded');
});

/**
 * GET /conversations/:id
 * Get conversation details
 */
const getConversation = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  // Verify user is a participant
  const myParticipant = conversation.participants.find(p => p.userId === req.user.id);
  if (!myParticipant) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  success(res, {
    id: conversation.id,
    type: conversation.type,
    lastMessageAt: conversation.lastMessageAt,
    participants: conversation.participants.map(p => ({
      id: p.user.id,
      name: p.user.name,
      role: p.user.role,
      permission: p.permission,
    })),
    myPermission: myParticipant.permission,
  }, 'Conversation loaded');
});

/**
 * GET /conversations/:id/messages
 * Get messages for a conversation (paginated).
 * For SYSTEM_CHAT, bridges the legacy SystemMessage table directly
 * (no chatMessage copies are created — data is read-only from SystemMessage).
 */
const getConversationMessages = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const parsed = parsePagination(req.query);
  let page = parsed.page;
  const { limit, take } = parsed;
  const cursor = req.query.cursor ? String(req.query.cursor) : null;

  // Verify access
  await assertConversationPermission(id, req.user.id, 'READ');

  // Check conversation type
  const conversation = await prisma.conversation.findUnique({
    where: { id },
    select: { type: true },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  // Keyset helper: compute the 1-based page for a cursor row so the
  // normalized pagination block stays coherent with offset clients.
  async function resolveCursorPage(model, where, cursorId) {
    const row = await prisma[model].findUnique({
      where: { id: cursorId },
      select: { createdAt: true, id: true },
    });
    if (!row) return 1;
    const beforeCount = await prisma[model].count({
      where: {
        ...where,
        OR: [
          { createdAt: { lt: row.createdAt } },
          { createdAt: row.createdAt, id: { lt: row.id } },
        ],
      },
    });
    return Math.floor(beforeCount / take) + 1;
  }

  // SYSTEM_CHAT: bridge legacy SystemMessage records (no ChatMessage copies)
  if (conversation.type === 'SYSTEM_CHAT') {
    const where = { userId: req.user.id };

    let total = 0;
    let hasMore = false;
    let nextCursor = null;
    let messages;

    if (cursor) {
      page = await resolveCursorPage('systemMessage', where, cursor);
      const pageRows = await prisma.systemMessage.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        cursor: { id: cursor },
        skip: 1,
        take: take + 1,
      });
      hasMore = pageRows.length > take;
      const slice = hasMore ? pageRows.slice(0, take) : pageRows;
      if (hasMore) nextCursor = pageRows[take - 1].id;
      messages = slice.reverse().map(m => ({
        id: m.id,
        senderId: 'system',
        message: m.message,
        type: m.type,
        payload: m.payload,
        isRead: m.isRead,
        createdAt: m.createdAt,
        sender: { id: 'system', name: 'M3DL System', role: 'system' },
      }));
      total = await prisma.systemMessage.count({ where });
    } else {
      const [systemMessages, count] = await Promise.all([
        prisma.systemMessage.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: parsed.skip,
          take,
        }),
        prisma.systemMessage.count({ where }),
      ]);
      total = count;
      hasMore = page * take < total;
      messages = systemMessages.reverse().map(m => ({
        id: m.id,
        senderId: 'system',
        message: m.message,
        type: m.type,
        payload: m.payload,
        isRead: m.isRead,
        createdAt: m.createdAt,
        sender: { id: 'system', name: 'M3DL System', role: 'system' },
      }));
    }

    success(res, {
      messages,
      total,
      page,
      limit,
      hasMore,
      nextCursor,
    }, 'Messages loaded', 200, { page, limit, total, hasMore, pages: Math.ceil(total / take), nextCursor });
    return;
  }

  // Regular conversation: load from ChatMessage
  const whereMsg = { conversationId: id };
  const senderInclude = { sender: { select: { id: true, name: true, role: true } } };

  let total = 0;
  let hasMore = false;
  let nextCursor = null;
  let messages;

  if (cursor) {
    page = await resolveCursorPage('chatMessage', whereMsg, cursor);
    const pageRows = await prisma.chatMessage.findMany({
      where: whereMsg,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      cursor: { id: cursor },
      skip: 1,
      take: take + 1,
      include: senderInclude,
    });
    hasMore = pageRows.length > take;
    const slice = hasMore ? pageRows.slice(0, take) : pageRows;
    if (hasMore) nextCursor = pageRows[take - 1].id;
    messages = slice.reverse(); // ascending (matches legacy offset shape)
    total = await prisma.chatMessage.count({ where: whereMsg });
  } else {
    const [rows, count] = await Promise.all([
      prisma.chatMessage.findMany({
        where: whereMsg,
        orderBy: { createdAt: 'asc' },
        skip: parsed.skip,
        take,
        include: senderInclude,
      }),
      prisma.chatMessage.count({ where: whereMsg }),
    ]);
    total = count;
    hasMore = page * take < total;
    messages = rows;
  }

  success(res, {
    messages,
    total,
    page,
    limit,
    hasMore,
    nextCursor,
  }, 'Messages loaded', 200, { page, limit, total, hasMore, pages: Math.ceil(total / take), nextCursor });
});
/**
 * POST /conversations/:id/messages
 * Send a message in a conversation
 */
const sendConversationMessage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { message } = req.body;
  const messageText = normalizeString(message);

  if (!messageText) {
    throw new AppError('Message is required', 400, 'VALIDATION_ERROR');
  }

  // Verify user has WRITE or SYSTEM permission
  const participant = await assertConversationPermission(id, req.user.id, 'WRITE');

  // Get conversation participants with their permission levels.
  // receiverId must point to the actual WRITE participant (never a READ_ONLY observer).
  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      participants: {
        where: { userId: { not: req.user.id } },
        select: { userId: true, permission: true },
      },
    },
  });

  // Choose the first WRITE (or SYSTEM) participant as the real receiver.
  // READ_ONLY observers are never chosen.
  const receiver = conversation?.participants.find(p => p.permission === 'WRITE' || p.permission === 'SYSTEM')
    || conversation?.participants[0];
  const receiverId = receiver?.userId || req.user.id;

  // Create the message
  const chatMessage = await prisma.$transaction(async (tx) => {
    const msg = await tx.chatMessage.create({
      data: {
        conversationId: id,
        senderId: req.user.id,
        receiverId,
        message: messageText,
        isRead: false,
      },
      include: {
        sender: { select: { id: true, name: true, role: true } },
      },
    });

    // Update lastMessageAt
    await tx.conversation.update({
      where: { id },
      data: { lastMessageAt: msg.createdAt },
    });

    return msg;
  });

  // Emit real-time
  if (req.io) {
    await emitMessageEvent(req.io, id, chatMessage, req.user.id);
  }

  // Sprint 17.10.1: create/group chat notifications for recipients.
  // Error-isolated — a notification failure must never break chat delivery.
  try {
    await notificationService.handleNewChatMessage(chatMessage, conversation, req.io);
  } catch (notifErr) {
    console.error('[Sprint 17.10.1] Chat notification creation failed:', notifErr.message);
  }

  // Phase 2 — message sent -> unread counters changed on coach dashboard(s)
  try {
    await cacheService.invalidateCoachDashboardsForUsers([req.user.id, receiverId]);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, chatMessage, 'Message sent', 201);
});

/**
 * PUT /conversations/:id/read
 * Mark conversation as read
 */
const markConversationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Verify user is a participant
  await assertConversationPermission(id, req.user.id, 'READ');

  // Update lastReadAt on participant
  await prisma.conversationParticipant.update({
    where: {
      conversationId_userId: { conversationId: id, userId: req.user.id },
    },
    data: { lastReadAt: new Date() },
  });

  // Mark all incoming messages as read in DB (drives DB-based unread count)
  await prisma.chatMessage.updateMany({
    where: {
      conversationId: id,
      senderId: { not: req.user.id },
      isRead: false,
    },
    data: { isRead: true },
  });

  // Sprint 17.7.4: emit realtime read receipt to all participants
  // so senders see ✓✓ without refresh.
  if (req.io) {
    const participants = await prisma.conversationParticipant.findMany({
      where: { conversationId: id },
      select: { userId: true },
    });
    const timestamp = new Date().toISOString();
    participants.forEach(p => {
      req.io.to(p.userId).emit('message:read', {
        conversationId: id,
        readerId: req.user.id,
        timestamp,
      });
    });
  }

  // Sprint 17.10.1: sync chat notifications → read for this conversation.
  // Error-isolated — a notification failure must never break conversation read.
  try {
    await notificationService.markChatNotificationsRead(id, req.user.id, req.io);
  } catch (notifErr) {
    console.error('[Sprint 17.10.1] Chat notification read-sync failed:', notifErr.message);
  }

  // Phase 2 — read receipts change unread counters on coach dashboard(s)
  try {
    await cacheService.invalidateCoachDashboardsForUsers([req.user.id]);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  success(res, null, 'Marked as read');
});

/**
 * PUT /conversations/:id/pin
 * Toggle pin
 */
const togglePin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId: id, userId: req.user.id },
    },
  });

  if (!participant) {
    throw new AppError('Not a participant', 403, 'ACCESS_DENIED');
  }

  const updated = await prisma.conversationParticipant.update({
    where: {
      conversationId_userId: { conversationId: id, userId: req.user.id },
    },
    data: { isPinned: !participant.isPinned },
  });

  success(res, { isPinned: updated.isPinned }, 'Pin toggled');
});

/**
 * POST /conversations/:id/participants
 * Add a participant (owner observation)
 * Owner adds themselves as READ_ONLY to a DIRECT_CHAT conversation
 */
const addParticipant = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { userId: targetUserId, permission } = req.body;

  // Only owners/super_owners can add themselves as READ_ONLY observers
  if (!['owner', 'super_owner'].includes(req.user.role)) {
    throw new AppError('Only owners can observe conversations', 403, 'ACCESS_DENIED');
  }

  // Verify the conversation is a DIRECT_CHAT
  const conversation = await prisma.conversation.findUnique({
    where: { id },
    select: { type: true },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  // For observation, the owner adds themselves
  const addUserId = targetUserId || req.user.id;
  const addPermission = permission || 'READ_ONLY';

  // Verify access via CoachTrainee for DIRECT_CHAT observation
  if (conversation.type === 'DIRECT_CHAT') {
    // Get the coach and trainee participants
    const participants = await prisma.conversationParticipant.findMany({
      where: { conversationId: id },
      include: { user: { select: { id: true, role: true } } },
    });

    const coachParticipant = participants.find(p => p.user.role === 'coach');
    const traineeParticipant = participants.find(p => p.user.role === 'trainee');

    if (coachParticipant && traineeParticipant) {
      // Verify owner can access this conversation
      await assertOwnerCanAccessConversation(
        req.user.id,
        req.user.role,
        // We need the CoachTrainee relation ID - look it up
        await findCoachTraineeIdByUserIds(coachParticipant.user.id, traineeParticipant.user.id)
      );
    }
  }

  // Add participant (upsert - if already exists, update permission)
  const result = await prisma.conversationParticipant.upsert({
    where: {
      conversationId_userId: { conversationId: id, userId: addUserId },
    },
    update: { permission: addPermission },
    create: {
      conversationId: id,
      userId: addUserId,
      permission: addPermission,
    },
  });

  // Phase 2 — user joined conversation -> participant cache invalidated
  await cacheService.invalidateConversationParticipants(id);

  success(res, result, 'Participant added');
});

/**
 * Helper to find CoachTrainee relation ID by user IDs
 */
async function findCoachTraineeIdByUserIds(coachUserId, traineeUserId) {
  const users = await prisma.user.findMany({
    where: { id: { in: [coachUserId, traineeUserId] } },
    include: { coachProfile: true, traineeProfile: true },
  });

  const coachUser = users.find(u => u.role === 'coach');
  const traineeUser = users.find(u => u.role === 'trainee');

  if (!coachUser?.coachProfile || !traineeUser?.traineeProfile) {
    throw new AppError('Invalid coach/trainee pair', 400);
  }

  const relation = await prisma.coachTrainee.findFirst({
    where: {
      coachId: coachUser.coachProfile.id,
      traineeId: traineeUser.traineeProfile.id,
      status: 'active',
    },
  });

  if (!relation) {
    throw new AppError('No active coach-trainee relation', 404);
  }

  return relation.id;
}

/**
 * GET /conversations/search
 * Search users (for starting a new conversation)
 */
const searchUsers = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q) {
    throw new AppError('Search query required', 400);
  }

  const gymIds = await getOwnerGymIds(req.user.id, req.user.role);

  // Get scoped user IDs
  let scopedUserIds = [];
  if (req.user.role === 'super_owner') {
    // Super owner can see all users
    const users = await prisma.user.findMany({
      where: {
        name: { contains: q, mode: 'insensitive' },
        role: { in: ['coach', 'trainee'] },
        id: { not: req.user.id },
      },
      select: { id: true, name: true, role: true },
      take: 20,
    });
    return success(res, users, 'Users found');
  }

  // Owner: scope to their gyms
  const [gymCoaches, gymTrainees] = await Promise.all([
    prisma.gymCoach.findMany({ where: { gymId: { in: gymIds } }, select: { coachId: true } }),
    prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } }),
  ]);

  const coachProfileIds = gymCoaches.map(c => c.coachId);
  const traineeProfileIds = gymTrainees.map(t => t.traineeId);

  const [coachUsers, traineeUsers] = await Promise.all([
    prisma.coachProfile.findMany({
      where: { id: { in: coachProfileIds } },
      select: { userId: true },
    }),
    prisma.traineeProfile.findMany({
      where: { id: { in: traineeProfileIds } },
      select: { userId: true },
    }),
  ]);

  scopedUserIds = [...new Set([...coachUsers.map(c => c.userId), ...traineeUsers.map(t => t.userId)])];

  const users = await prisma.user.findMany({
    where: {
      id: { in: scopedUserIds },
      name: { contains: q, mode: 'insensitive' },
      role: { in: ['coach', 'trainee'] },
    },
    select: { id: true, name: true, role: true },
    take: 20,
  });

  success(res, users, 'Users found');
});

/**
 * POST /conversations/system/broadcast
 * Owner sends a system broadcast to selected recipients.
 * 
 * SECURITY (Sprint 17.7.4): Owners can ONLY broadcast to users inside THEIR gyms.
 * Super Owners can broadcast globally.
 * Reuses existing system-chat.service.js logic.
 */
const systemBroadcast = asyncHandler(async (req, res) => {
  const { message, targets } = req.body;

  if (!message || !targets) {
    throw new AppError('Message and targets are required', 400, 'VALIDATION_ERROR');
  }

  // Super owner: global scope
  const isSuperOwner = req.user.role === 'super_owner';

  // Owner: scope to their gym members (exactly like searchUsers())
  let scopedUserIds = null; // null = no scope (super owner)
  if (!isSuperOwner) {
    const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
    const [gymCoaches, gymTrainees] = await Promise.all([
      prisma.gymCoach.findMany({ where: { gymId: { in: gymIds } }, select: { coachId: true } }),
      prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } }),
    ]);

    const [coachUsers, traineeUsers] = await Promise.all([
      prisma.coachProfile.findMany({
        where: { id: { in: gymCoaches.map(c => c.coachId) } },
        select: { userId: true },
      }),
      prisma.traineeProfile.findMany({
        where: { id: { in: gymTrainees.map(t => t.traineeId) } },
        select: { userId: true },
      }),
    ]);

    scopedUserIds = [...new Set([
      ...coachUsers.map(c => c.userId),
      ...traineeUsers.map(t => t.userId),
    ])];
  }

  // Determine target users within the computed scope
  const where = {};
  if (targets.everyone) {
    where.role = { in: ['coach', 'trainee'] };
  } else if (targets.allCoaches) {
    where.role = 'coach';
  } else if (targets.allTrainees) {
    where.role = 'trainee';
  }

  let targetUserIds = [];
  if (Object.keys(where).length > 0) {
    // For scoped owners: filter by member IDs AND role
    if (scopedUserIds) {
      where.id = { in: scopedUserIds };
    }
    const users = await prisma.user.findMany({ where, select: { id: true } });
    targetUserIds = users.map(u => u.id);
  } else if (targets.userIds && Array.isArray(targets.userIds)) {
    // Explicit userIds — owners must only send to users in their gyms
    if (scopedUserIds) {
      targetUserIds = targets.userIds.filter(id => scopedUserIds.includes(id));
    } else {
      targetUserIds = targets.userIds;
    }
  }

  // Never allow an owner to broadcast to an empty or unscoped set
  if (targetUserIds.length === 0) {
    throw new AppError('No recipients specified', 400, 'VALIDATION_ERROR');
  }

  // Create system messages using existing system-chat mechanism
  const systemChatService = require('../services/system-chat.service');
  const results = [];

  for (const userId of targetUserIds) {
    const msg = await systemChatService.sendToUser(
      userId,
      message,
      'announcement',
      '📢'
    );
    if (msg) results.push(msg);
  }

  success(res, { count: results.length }, 'Broadcast sent', 201);
});

/**
 * POST /conversations
 * Create a new conversation (owner direct message)
 */
const createConversation = asyncHandler(async (req, res) => {
  const { type, participantId } = req.body;

  if (!type || !participantId) {
    throw new AppError('type and participantId are required', 400, 'VALIDATION_ERROR');
  }

  if (type !== 'OWNER_CHAT') {
    throw new AppError('Only OWNER_CHAT type is supported for creation', 400, 'VALIDATION_ERROR');
  }

  // Verify the participant exists and is in scope
  const participant = await prisma.user.findUnique({
    where: { id: participantId },
    select: { id: true, role: true },
  });

  if (!participant) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  // Verify owner scope (non-super_owner can only message their gym users)
  if (req.user.role !== 'super_owner') {
    const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
    let isInScope = false;

    if (participant.role === 'coach') {
      const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: participantId } });
      if (coachProfile) {
        const link = await prisma.gymCoach.findFirst({
          where: { coachId: coachProfile.id, gymId: { in: gymIds } },
        });
        isInScope = !!link;
      }
    } else if (participant.role === 'trainee') {
      const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: participantId } });
      if (traineeProfile) {
        const link = await prisma.gymTrainee.findFirst({
          where: { traineeId: traineeProfile.id, gymId: { in: gymIds } },
        });
        isInScope = !!link;
      }
    }

    if (!isInScope) {
      throw new AppError('User is not in your gym scope', 403, 'ACCESS_DENIED');
    }
  }

  const conversation = await getOrCreateOwnerChat(req.user.id, participantId);

  // Phase 2 — conversation created -> participant cache invalidated
  await cacheService.invalidateConversationParticipants(conversation.id);

  success(res, {
    id: conversation.id,
    type: conversation.type,
    participants: conversation.participants.map(p => ({
      id: p.user.id,
      name: p.user.name,
      role: p.user.role,
      permission: p.permission,
    })),
  }, 'Conversation created', 201);
});

module.exports = {
  listConversations,
  getConversation,
  getConversationMessages,
  sendConversationMessage,
  markConversationRead,
  togglePin,
  addParticipant,
  searchUsers,
  systemBroadcast,
  createConversation,
  getOrCreateSystemChat,
  getOrCreateDirectChat,
  getOrCreateOwnerChat,
};