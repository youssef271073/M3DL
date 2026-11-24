const { Server } = require('socket.io');
const prisma = require('./config/prisma');
const authService = require('./auth/auth.service');
const notificationService = require('./services/notification.service');
const { isParticipant } = require('./middlewares/chatGuard');
const cacheService = require('./services/cache.service');
const {
  assertOwnerCanAccessConversation,
  conversationRoom,
} = require('./utils/ownerChatAccess');

const OWNER_ROLES = new Set(['owner', 'super_owner']);

/**
 * Optional Socket.IO Redis adapter — enables MULTI-INSTANCE (horizontal)
 * deployment (Sprint: "Multiple servers").
 *
 * A single Node process keeps Socket.IO rooms in memory. With N servers behind
 * a load balancer, a message emitted on server A would NOT reach sockets
 * connected to server B. The @socket.io/redis-adapter replaces the in-memory
 * room registry with a shared Redis pub/sub layer so `io.to(...)`, rooms and
 * broadcasts cross every instance. It is the exact DNS/distribution the in-app
 * chat and per-user notifications rely on in a scaled-out fleet.
 *
 * Why ioredis and not @upstash/redis?
 *   The Socket.IO adapter needs a REAL pub/sub client (subscribe / psubscribe /
 *   on('message') / on('pmessage')). The Upstash REST client (@upstash/redis)
 *   only implements request/response commands (GET/SET/DEL/KEYS ...) — it
 *   cannot subscribe to a channel, so it cannot drive the adapter. Upstash
 *   exposes the standard Redis wire protocol over `rediss://...` (and a
 *   self-hosted Redis or Memurai works for local development) which `ioredis`
 *   speaks natively. We therefore point ioredis at SOCKET_REDIS_URL and keep
 *   @upstash/redis for the REST-based CacheService.
 *
 * Graceful degradation:
 *   If SOCKET_REDIS_URL is unset, the adapter package is missing, or the
 *   connection fails/times out, we KEEP the default in-memory adapter
 *   (single-instance mode). The server always boots and never crashes.
 */
function installSocketRedisAdapter(io) {
  const redisUrl = process.env.SOCKET_REDIS_URL;
  if (!redisUrl) {
    return; // single-instance mode — no shared pub/sub needed
  }

  const opts = {
    connectTimeout: 4000,
    // RESP2 is universally supported (Upstash, self-hosted) and avoids the
    // experimental RESP3 push path in ioredis — the Socket.IO adapter works
    // identically over either protocol.
    protocol: 2,
    // Pub/sub clients must not retry pending commands forever; if Redis is
    // briefly unreachable we drop the link so the adapter re-subscribes on
    // the next reconnect.
    maxRetriesPerRequest: 0,
  };

  try {
    const { createAdapter } = require('@socket.io/redis-adapter');
    const Redis = require('ioredis');

    // 1) Probe connectivity with a single bounded PING (no adapter installed
    //    when Redis is down → graceful in-memory fallback). Never touch the
    //    live clients with manual connects/disconnects — that races the
    //    Windows libuv socket handle and can abort the process.
    const probe = new Redis(redisUrl, { ...opts, retryStrategy: () => null });
    const pong = Promise.race([
      probe.ping().catch(() => 'error'),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 3000)),
    ]);

    pong.then(async (result) => {
      if (result !== 'PONG') {
        console.warn(`[socket] Redis adapter unavailable (${result}) — using in-memory adapter`);
        try { probe.disconnect(); } catch { /* ignore */ }
        return;
      }
      try { probe.disconnect(); } catch { /* ignore */ }

      // 2) Install the shared adapter with two INDEPENDENT clients (no
      //    duplicate()) so pub and sub each own a socket.
      const pubClient = new Redis(redisUrl, opts);
      const subClient = new Redis(redisUrl, opts);
      pubClient.on('error', (err) => console.warn(`[socket] Redis pub error: ${err.message}`));
      subClient.on('error', (err) => console.warn(`[socket] Redis sub error: ${err.message}`));

      io.adapter(createAdapter(pubClient, subClient));
      console.log(`[socket] 🪜 Socket.IO Redis adapter enabled (${redisUrl})`);
    }).catch((err) => {
      console.warn(`[socket] Redis adapter unavailable — using in-memory adapter: ${err.message}`);
    });
  } catch (err) {
    console.warn(`[socket] Redis adapter not installed — using in-memory adapter: ${err.message}`);
  }
}

function initSocket(httpServer, app) {
  const { isAllowedOrigin } = require('./config/cors-origins');
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === 'production'
        ? (origin, callback) => callback(null, isAllowedOrigin(origin))
        : true,
      credentials: true,
    },
    path: '/socket.io',
  });

  // Multi-instance support — shared room registry across servers (optional).
  // Falls back to the in-memory adapter when Redis is not configured.
  installSocketRedisAdapter(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('Unauthorized'));
      }

      // Verify Supabase JWT (uses auth.getUser — NOT manual JWT decode)
      const supabaseUser = await authService.verifySession(token);
      const supabaseId = supabaseUser.id;

      // Load Prisma User by supabaseId
      const user = await prisma.user.findUnique({ where: { supabaseId } });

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
    // Track joined conversation rooms per socket for cleanup + reconnect
    socket.joinedConversationRooms = new Set();
    console.log(`Socket connected: ${socket.userId} (${socket.userRole})`);

    // Helper: join a conversation room (deduplicated)
    const joinConversationRoom = (conversationId) => {
      const room = `conversation:${conversationId}`;
      if (!socket.joinedConversationRooms.has(room)) {
        socket.join(room);
        socket.joinedConversationRooms.add(room);
      }
      return room;
    };

    // Helper: leave a conversation room
    const leaveConversationRoom = (conversationId) => {
      const room = `conversation:${conversationId}`;
      socket.leave(room);
      socket.joinedConversationRooms.delete(room);
    };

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

        const room = joinConversationRoom(conversationId);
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

    // Conversation room join (for new conversation-based chat)
    socket.on('conversation:join', async (payload, ack) => {
      try {
        const conversationId = payload?.conversationId;
        if (!conversationId) {
          if (typeof ack === 'function') ack({ success: false, message: 'conversationId is required' });
          return;
        }

        // Fix #1: verify user is a participant before allowing them to join/observe the room
        const isMember = await isParticipant(conversationId, socket.userId);
        if (!isMember) {
          if (typeof ack === 'function') ack({ success: false, message: 'Access denied' });
          return;
        }

        const room = joinConversationRoom(conversationId);
        if (typeof ack === 'function') ack({ success: true, room });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, message: err.message });
      }
    });

    // Conversation room leave
    socket.on('conversation:leave', (payload) => {
      const conversationId = payload?.conversationId;
      if (conversationId) {
        leaveConversationRoom(conversationId);
      }
    });

    // Conversation typing indicator
    // Sprint 17.7.4: use one consistent delivery strategy — personal userId rooms
    // (same as message delivery). This ensures typing reaches all real participants
    // whether or not they joined the conversation room.
    // Phase 2: participant list is cached for 60s — typing costs 0 DB queries on
    // cache hits (previously 2 DB queries per keystroke: isParticipant + findMany).
    socket.on('conversation:typing', async (data) => {
      if (!data.conversationId) return;
      try {
        const cacheKey = cacheService.keys.conversationParticipants(data.conversationId);
        let participants = await cacheService.get(cacheKey);

        // Cache miss -> hydrate from DB once, then cache for 60 seconds.
        if (!participants) {
          const dbParticipants = await prisma.conversationParticipant.findMany({
            where: { conversationId: data.conversationId },
            select: { userId: true },
          });
          participants = dbParticipants.map(p => p.userId);
          if (!participants.length) return; // conversation has no members
          await cacheService.set(cacheKey, participants, cacheService.CONVERSATION_PARTICIPANTS_TTL);
        }

        // Only participants may broadcast typing (read from the cached list).
        if (!participants.includes(socket.userId)) return;

        participants.forEach(p => {
          io.to(p).emit('conversation:typing', {
            userId: socket.userId,
            conversationId: data.conversationId,
            isTyping: data.isTyping,
          });
        });
      } catch (err) {
        // Fail silently — typing is non-critical
      }
    });

    socket.on('typing', (data) => {
      if (data.receiverId) {
        io.to(data.receiverId).emit('typing', {
          userId: socket.userId,
          isTyping: data.isTyping,
        });
      }
    });

    // Sprint 17.10.1: active conversation awareness.
    // Recipients viewing a conversation should not receive a redundant
    // chat notification for that conversation. Frontend emission of these
    // events ships in the next UI phase; backend handlers are ready now.
    socket.on('conversation:active', async (payload) => {
      const conversationId = payload?.conversationId;
      if (!conversationId) return;
      // Fix #1: verify the user is a participant before marking conversation active.
      try {
        const isMember = await isParticipant(conversationId, socket.userId);
        if (isMember) {
          await notificationService.setActiveConversation(socket.userId, conversationId);
        }
      } catch (err) {
        console.error('[Sprint 17.10.1] conversation:active verification failed:', err.message);
      }
    });

    socket.on('conversation:inactive', () => {
      notificationService.clearActiveConversation(socket.userId);
    });

    socket.on('disconnect', () => {
      // Clean up joined rooms to prevent memory leaks
      socket.joinedConversationRooms.clear();
      // Clean up active-conversation tracking
      notificationService.clearActiveConversation(socket.userId);
      console.log(`Socket disconnected: ${socket.userId}`);
    });
  });

  app.use((req, res, next) => {
    req.io = io;
    next();
  });

  // Hand the instance to the notification service so EVERY notifyUser() call
  // can broadcast `notification:new`, including call sites (controllers and
  // pure services alike) that never pass req.io explicitly.
  notificationService.setIo(io);

  return io;
}

module.exports = { initSocket };
