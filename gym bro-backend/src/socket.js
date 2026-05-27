const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const prisma = require('./config/prisma');
const {
  assertOwnerCanAccessConversation,
  conversationRoom,
} = require('./utils/ownerChatAccess');

const JWT_SECRET = process.env.JWT_SECRET || 'gymbro_secret';

const OWNER_ROLES = new Set(['owner', 'super_owner']);

function initSocket(httpServer, app) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === 'production'
        ? (process.env.CLIENT_URL || 'http://localhost:3000')
        : true,
      credentials: true,
    },
    path: '/socket.io',
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('Unauthorized'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await prisma.user.findUnique({ where: { id: decoded.id } });

      if (!user) {
        return next(new Error('Unauthorized'));
      }

      socket.userId = user.id;
      socket.userRole = user.role;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(socket.userId);
    console.log(`Socket connected: ${socket.userId} (${socket.userRole})`);

    socket.on('join_room', async (payload, ack) => {
      try {
        if (!OWNER_ROLES.has(socket.userRole)) {
          const err = { success: false, message: 'Only owners can join observation rooms' };
          if (typeof ack === 'function') ack(err);
          return;
        }

        const conversationId = payload?.conversationId;
        if (!conversationId) {
          const err = { success: false, message: 'conversationId is required' };
          if (typeof ack === 'function') ack(err);
          return;
        }

        await assertOwnerCanAccessConversation(
          socket.userId,
          socket.userRole,
          conversationId,
        );

        const room = conversationRoom(conversationId);
        socket.join(room);
        if (typeof ack === 'function') {
          ack({ success: true, room });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ success: false, message: err.message || 'Access denied' });
        }
      }
    });

    socket.on('send_message', (_payload, ack) => {
      if (OWNER_ROLES.has(socket.userRole)) {
        const err = { success: false, message: 'Owners have read-only chat access' };
        if (typeof ack === 'function') ack(err);
        return;
      }
      if (typeof ack === 'function') {
        ack({ success: false, message: 'Use REST POST /api/chat/messages to send' });
      }
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.userId}`);
    });
  });

  app.use((req, res, next) => {
    req.io = io;
    next();
  });

  return io;
}

module.exports = { initSocket };
