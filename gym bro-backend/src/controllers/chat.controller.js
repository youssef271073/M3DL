const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');

// ================= SEND MESSAGE =================

const sendMessage = asyncHandler(async (req, res) => {
  const { receiverId, content, type = 'text' } = req.body;
  
  if (!receiverId || !content) {
    throw new AppError('Receiver and content are required', 400, 'VALIDATION_ERROR');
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
    }
  }
  
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    if (receiver.role !== 'coach') {
      throw new AppError('Owners can only message coaches', 403, 'ACCESS_DENIED');
    }
  }
  
  // Create message
  const message = await prisma.chatMessage.create({
    data: {
      senderId: req.user.id,
      receiverId,
      content: normalizeString(content),
      type: normalizeString(type),
      isRead: false,
    },
    include: {
      sender: { select: { id: true, name: true, role: true } },
      receiver: { select: { id: true, name: true, role: true } },
    },
  });
  
  // REAL-TIME: Emit to receiver
  if (req.io) {
    req.io.to(receiverId).emit('new_message', {
      id: message.id,
      senderId: message.senderId,
      receiverId: message.receiverId,
      content: message.content,
      type: message.type,
      isRead: message.isRead,
      createdAt: message.createdAt,
      sender: message.sender,
    });
    
    console.log(`📨 Real-time message sent to ${receiverId}`);
  }
  
  success(res, message, 'Message sent', 201);
});

// ================= GET CONVERSATIONS =================

const getMyConversations = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  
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
  
  const conversations = await Promise.all(
    conversationIds.map(async (otherUserId) => {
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
  
  // Mark messages as read
  await prisma.chatMessage.updateMany({
    where: {
      senderId: userId,
      receiverId: req.user.id,
      isRead: false,
    },
    data: { isRead: true, readAt: new Date() },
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

// ================= OWNER: VIEW ALL CHATS =================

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
          trainees: {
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
          coaches: {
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
  getAllChats,
  deleteMessage,
};