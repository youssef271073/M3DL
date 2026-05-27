const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');
const {
  getOwnerGymIds,
  getCoachTraineePairsForGyms,
  assertOwnerCanAccessConversation,
  assertCoachTraineeShareGym,
  assertCanAccessDirectChat,
  findActiveRelationByUserIds,
  conversationRoom,
} = require('../utils/ownerChatAccess');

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
  
  // Role-based chat rules
  if (req.user.role === 'trainee') {
    if (receiver.role !== 'coach') {
      throw new AppError('Trainees can only message coaches', 403, 'ACCESS_DENIED');
    }
    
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
  }
  
  if (req.user.role === 'coach') {
    const isTrainee = receiver.role === 'trainee';
    const isOwner = receiver.role === 'owner' || receiver.role === 'super_owner';
    
    if (!isTrainee && !isOwner) {
      throw new AppError('Coaches can message trainees or owners only', 403, 'ACCESS_DENIED');
    }
    
    if (isTrainee) {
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
    }
  }
  
  // Create message
  const chatMessage = await prisma.chatMessage.create({
    data: {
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
  
  if (req.io) {
    await emitRealtimeMessage(req.io, chatMessage);
    console.log(`📨 Real-time message delivered to sender, receiver, and observation rooms`);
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
  
  const sentMessages = await prisma.chatMessage.findMany({
    where: { senderId: userId },
    distinct: ['receiverId'],
    select: { receiverId: true },
  });
  
  const receivedMessages = await prisma.chatMessage.findMany({
    where: { receiverId: userId },
    distinct: ['senderId'],
    select: { senderId: true },
  });
  
  const conversationIds = [
    ...new Set([
      ...sentMessages.map(m => m.receiverId),
      ...receivedMessages.map(m => m.senderId),
    ]),
  ];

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

  const uniqueConversationIds = [...new Set(conversationIds)];

  const conversations = await Promise.all(
    uniqueConversationIds.map(async (otherUserId) => {
      const otherUser = await prisma.user.findUnique({
        where: { id: otherUserId },
        select: { id: true, name: true, role: true },
      });
      
      const lastMessage = await prisma.chatMessage.findFirst({
        where: {
          OR: [
            { senderId: userId, receiverId: otherUserId },
            { senderId: otherUserId, receiverId: userId },
          ],
        },
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, name: true } },
        },
      });
      
      const unreadCount = await prisma.chatMessage.count({
        where: {
          senderId: otherUserId,
          receiverId: userId,
          isRead: false,
        },
      });
      
      return {
        user: otherUser,
        lastMessage,
        unreadCount,
      };
    })
  );
  
  success(res, conversations, 'Conversations loaded');
});

// ================= GET CONVERSATION =================

const getConversation = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { page = 1, limit = 50 } = req.query;
  
  const skip = (Number(page) - 1) * Number(limit);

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
  
  const messages = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: req.user.id, receiverId: userId },
        { senderId: userId, receiverId: req.user.id },
      ],
    },
    orderBy: { createdAt: 'asc' },
    skip,
    take: Number(limit),
    include: {
      sender: { select: { id: true, name: true, role: true } },
      receiver: { select: { id: true, name: true, role: true } },
    },
  });
  
  success(res, messages, 'Messages loaded');
});

// ================= OWNER: READ-ONLY COACH ↔ TRAINEE CHATS =================

const getOwnerConversations = asyncHandler(async (req, res) => {
  const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
  const pairs = await getCoachTraineePairsForGyms(gymIds);

  const conversations = await Promise.all(
    pairs.map(async (rel) => {
      const coachUserId = rel.coach.user.id;
      const traineeUserId = rel.trainee.user.id;

      const lastMessage = await prisma.chatMessage.findFirst({
        where: {
          OR: [
            { senderId: coachUserId, receiverId: traineeUserId },
            { senderId: traineeUserId, receiverId: coachUserId },
          ],
        },
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, name: true, role: true } },
        },
      });

      const messageCount = await prisma.chatMessage.count({
        where: {
          OR: [
            { senderId: coachUserId, receiverId: traineeUserId },
            { senderId: traineeUserId, receiverId: coachUserId },
          ],
        },
      });

      return {
        id: rel.id,
        conversationId: rel.id,
        coach: rel.coach.user,
        trainee: rel.trainee.user,
        lastMessage,
        messageCount,
      };
    }),
  );

  conversations.sort((a, b) => {
    const ta = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const tb = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return tb - ta;
  });

  success(res, conversations, 'Owner conversations loaded');
});

const getOwnerConversation = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { page = 1, limit = 100 } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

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
    skip,
    take: Number(limit),
    include: {
      sender: { select: { id: true, name: true, role: true } },
      receiver: { select: { id: true, name: true, role: true } },
    },
  });

  success(res, {
    conversationId: relation.id,
    coach: relation.coach.user,
    trainee: relation.trainee.user,
    messages,
  }, 'Conversation loaded');
});

// ================= OWNER: VIEW ALL CHATS (legacy) =================

const getAllChats = asyncHandler(async (req, res) => {
  if (!['owner', 'super_owner'].includes(req.user.role)) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  const { role, search } = req.query;
  
  const where = {};
  if (role) where.role = role;
  if (search) {
    where.name = { contains: search, mode: 'insensitive' };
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
  
  const usersWithChats = await Promise.all(
    users.map(async (user) => {
      const recentMessages = await prisma.chatMessage.findMany({
        where: {
          OR: [{ senderId: user.id }, { receiverId: user.id }],
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          sender: { select: { id: true, name: true, role: true } },
          receiver: { select: { id: true, name: true, role: true } },
        },
      });
      
      return {
        ...user,
        recentMessages,
      };
    })
  );
  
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

module.exports = {
  sendMessage,
  getMyConversations,
  getConversation,
  getOwnerConversations,
  getOwnerConversation,
  getAllChats,
  deleteMessage,
};