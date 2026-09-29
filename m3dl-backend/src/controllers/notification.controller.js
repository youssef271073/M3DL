const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { normalizeString } = require('../utils/helpers');

const TARGET_ROLES = {
  all: ['trainee', 'coach', 'owner', 'super_owner'],
  trainees: ['trainee'],
  coaches: ['coach'],
  owners: ['owner'],
  super_owners: ['super_owner'],
};

const NOTIFICATION_TYPES = [
  'workout_reminder',
  'meal_reminder',
  'coach_message',
  'payment_approved',
  'refund_approved',
  'plan_assigned',
  'progressive_overload_approved',
  'achievement',
  'leaderboard_position_changed',
  'system_announcement',
];

const broadcastNotification = asyncHandler(async (req, res) => {
  const title = normalizeString(req.body.title);
  const body = normalizeString(req.body.body);
  const target = normalizeString(req.body.target) || 'all';
  const type = normalizeString(req.body.type) || 'system_announcement';
  const icon = normalizeString(req.body.icon);
  const link = normalizeString(req.body.link);

  if (!title || !body) {
    throw new AppError('Title and body are required', 400, 'VALIDATION_ERROR');
  }

  const roles = TARGET_ROLES[target] || TARGET_ROLES.all;

  const recipientCount = await prisma.user.count({
    where: { role: { in: roles } },
  });

  const notification = await prisma.notificationBroadcast.create({
    data: {
      title,
      body,
      target,
      type,
      icon,
      link,
      createdById: req.user.id,
    },
  });

  if (process.env.NODE_ENV !== 'production') {
    console.log(`[Notification Broadcast] "${title}" -> ${target} (${recipientCount} users)`);
  }

  success(res, {
    notification,
    recipientCount,
    target,
  }, 'Notification broadcast queued', 201);
});

// ================= USER-LEVEL NOTIFICATIONS =================

/**
 * Get my notifications (broadcasts addressed to my role) with read status
 */
const getMyNotifications = asyncHandler(async (req, res) => {
  const userRole = req.user.role;
  const userId = req.user.id;
  
  // Find broadcasts targeting this user's role
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {
    target: {
      in: [userRole, 'all', userRole + 's']
    },
  };

  const [broadcasts, total] = await Promise.all([
    prisma.notificationBroadcast.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.notificationBroadcast.count({ where }),
  ]);

  // Get read receipts for this user
  const readReceipts = await prisma.notificationRead.findMany({
    where: { userId },
    select: { notificationId: true, readAt: true },
  });

  const readMap = new Map(readReceipts.map(r => [r.notificationId, r.readAt]));

  const notifications = broadcasts.map(n => ({
    id: n.id,
    title: n.title,
    body: n.body,
    target: n.target,
    type: n.type || 'system_announcement',
    icon: n.icon,
    link: n.link,
    createdAt: n.createdAt,
    isRead: readMap.has(n.id),
    readAt: readMap.get(n.id) || null,
  }));

  success(res, notifications, 'Notifications loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

/**
 * Get unread notification count
 */
const getUnreadCount = asyncHandler(async (req, res) => {
  const userRole = req.user.role;
  const userId = req.user.id;
  
  const broadcasts = await prisma.notificationBroadcast.findMany({
    where: {
      target: {
        in: [userRole, 'all', userRole + 's']
      }
    },
    select: { id: true },
  });

  const broadcastIds = broadcasts.map(b => b.id);

  const readCount = await prisma.notificationRead.count({
    where: { userId, notificationId: { in: broadcastIds } },
  });

  success(res, { count: broadcastIds.length - readCount, total: broadcastIds.length, unread: broadcastIds.length - readCount }, 'Unread count loaded');
});

/**
 * Mark a notification as read
 */
const markAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  await prisma.notificationRead.upsert({
    where: {
      userId_notificationId: {
        userId,
        notificationId: id,
      },
    },
    update: { readAt: new Date() },
    create: {
      userId,
      notificationId: id,
    },
  });

  success(res, { id, isRead: true }, 'Notification marked as read');
});

/**
 * Mark all notifications as read
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const userRole = req.user.role;
  const userId = req.user.id;

  const broadcasts = await prisma.notificationBroadcast.findMany({
    where: {
      target: {
        in: [userRole, 'all', userRole + 's']
      }
    },
    select: { id: true },
  });

  const broadcastIds = broadcasts.map(b => b.id);
  const now = new Date();

  // Performance: 2 bulk queries instead of N+1 upserts.
  if (broadcastIds.length > 0) {
    await prisma.notificationRead.updateMany({
      where: { userId, notificationId: { in: broadcastIds } },
      data: { readAt: now },
    });
    await prisma.notificationRead.createMany({
      data: broadcastIds.map(notificationId => ({ userId, notificationId, readAt: now })),
      skipDuplicates: true,
    });
  }

  success(res, { isRead: true, count: broadcastIds.length }, 'All notifications marked as read');
});

/**
 * Delete a single notification
 */
const deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Only super_owner or the creator can delete
  if (req.user.role !== 'super_owner') {
    const notif = await prisma.notificationBroadcast.findUnique({ where: { id } });
    if (!notif || notif.createdById !== req.user.id) {
      throw new AppError('Not authorized to delete this notification', 403, 'ACCESS_DENIED');
    }
  }

  await prisma.notificationRead.deleteMany({ where: { notificationId: id } });
  await prisma.notificationBroadcast.delete({ where: { id } });

  success(res, null, 'Notification deleted');
});

/**
 * Delete all notifications for the user
 */
const deleteAllNotifications = asyncHandler(async (req, res) => {
  const userRole = req.user.role;
  const userId = req.user.id;

  const broadcasts = await prisma.notificationBroadcast.findMany({
    where: {
      target: {
        in: [userRole, 'all', userRole + 's']
      }
    },
    select: { id: true },
  });

  const broadcastIds = broadcasts.map(b => b.id);

  // Remove read receipts
  await prisma.notificationRead.deleteMany({
    where: { userId, notificationId: { in: broadcastIds } },
  });

  success(res, { deletedCount: broadcastIds.length }, 'All notifications deleted');
});

/**
 * Search notifications
 */
const searchNotifications = asyncHandler(async (req, res) => {
  const { q, type, read } = req.query;
  const userRole = req.user.role;
  const userId = req.user.id;

  const { page, limit, skip, take } = parsePagination(req.query);

  const where = {
    target: {
      in: [userRole, 'all', userRole + 's']
    },
  };

  if (q) {
    where.OR = [
      { title: { contains: q } },
      { body: { contains: q } },
    ];
  }

  if (type && NOTIFICATION_TYPES.includes(type)) {
    where.type = type;
  }

  const [broadcasts, total] = await Promise.all([
    prisma.notificationBroadcast.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.notificationBroadcast.count({ where }),
  ]);

  // Get read status
  const readReceipts = await prisma.notificationRead.findMany({
    where: { userId },
    select: { notificationId: true },
  });
  const readSet = new Set(readReceipts.map(r => r.notificationId));

  let notifications = broadcasts.map(n => ({
    id: n.id,
    title: n.title,
    body: n.body,
    target: n.target,
    type: n.type || 'system_announcement',
    icon: n.icon,
    link: n.link,
    createdAt: n.createdAt,
    isRead: readSet.has(n.id),
  }));

  // Filter by read status if specified
  if (read === 'true') {
    notifications = notifications.filter(n => n.isRead);
  } else if (read === 'false') {
    notifications = notifications.filter(n => !n.isRead);
  }

  success(res, notifications, 'Notifications searched', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

/**
 * Create a notification schedule
 */
const createSchedule = asyncHandler(async (req, res) => {
  const { type, enabled, scheduledTime } = req.body;
  if (!type || !['workout_reminder', 'meal_reminder', 'water_reminder'].includes(type)) {
    throw new AppError('Valid type is required: workout_reminder, meal_reminder, or water_reminder', 400, 'VALIDATION_ERROR');
  }

  const existing = await prisma.notificationSchedule.findFirst({
    where: { userId: req.user.id, type }
  });

  if (existing) {
    const updated = await prisma.notificationSchedule.update({
      where: { id: existing.id },
      data: { enabled: enabled !== undefined ? enabled : existing.enabled, scheduledTime: scheduledTime || existing.scheduledTime }
    });
    success(res, updated, 'Schedule updated');
  } else {
    const schedule = await prisma.notificationSchedule.create({
      data: { userId: req.user.id, type, enabled: enabled !== undefined ? enabled : true, scheduledTime: scheduledTime || null }
    });
    success(res, schedule, 'Schedule created', 201);
  }
});

/**
 * Get my notification schedules
 */
const getMySchedules = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { userId: req.user.id };
  const [schedules, total] = await Promise.all([
    prisma.notificationSchedule.findMany({ where, skip, take }),
    prisma.notificationSchedule.count({ where }),
  ]);
  success(res, schedules, 'Schedules loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

/**
 * Update a notification schedule
 */
const updateSchedule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { enabled, scheduledTime } = req.body;
  const existing = await prisma.notificationSchedule.findFirst({ where: { id, userId: req.user.id } });
  if (!existing) throw new AppError('Schedule not found', 404, 'NOT_FOUND');

  const updated = await prisma.notificationSchedule.update({
    where: { id },
    data: { enabled: enabled !== undefined ? enabled : existing.enabled, scheduledTime: scheduledTime !== undefined ? scheduledTime : existing.scheduledTime }
  });
  success(res, updated, 'Schedule updated');
});

/**
 * Delete a notification schedule
 */
const deleteSchedule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await prisma.notificationSchedule.deleteMany({ where: { id, userId: req.user.id } });
  success(res, null, 'Schedule deleted');
});

module.exports = { 
  broadcastNotification, 
  getMyNotifications, 
  getUnreadCount, 
  markAsRead, 
  markAllAsRead, 
  deleteNotification,
  deleteAllNotifications,
  searchNotifications,
  createSchedule, 
  getMySchedules, 
  updateSchedule, 
  deleteSchedule 
};