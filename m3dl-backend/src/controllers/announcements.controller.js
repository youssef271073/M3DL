/**
 * Announcements Controller — Sprint 18
 *
 * Announcements are administrative/broadcast messages, NOT ordinary
 * notifications. Targeting:
 *   - SUPER OWNER: platform-wide (gymId=null) or any gym, any targetRole.
 *   - OWNER: own gym ONLY (gymId required and must be an owned gym).
 *   - COACH: no announcement creation capability (not in product spec).
 *   - TRAINEE/COACH/OWNER: read-only inbox + read state.
 *
 * Authz flow: Authentication → role → gym scope → cache → database.
 * Every cached read uses the centralized CacheService with scoped keys.
 * Writes invalidate only the affected scoped views (never a global flush).
 */
const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');
const notificationService = require('../services/notification.service');
const { notifyUsers } = require('../utils/systemInbox');

const VALID_TARGET_ROLES = ['all', 'trainee', 'coach', 'owner'];
const VALID_TYPES = ['announcement', 'maintenance', 'policy', 'feature', 'alert'];

function filterHash(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

/** Normalize + validate an announcement payload. */
function normalizePayload(body) {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : null;
  const content = typeof body.body === 'string' ? body.body.trim().slice(0, 5000) : null;
  if (!title || !content) throw new AppError('العنوان والمحتوى مطلوبان', 400, 'VALIDATION_ERROR');

  const targetRole = body.targetRole && VALID_TARGET_ROLES.includes(body.targetRole) ? body.targetRole : 'all';
  const type = body.type && VALID_TYPES.includes(body.type) ? body.type : 'announcement';
  const icon = typeof body.icon === 'string' ? body.icon.trim().slice(0, 100) : null;
  const link = typeof body.link === 'string' ? body.link.trim().slice(0, 500) : null;
  const isActive = body.isActive !== undefined ? !!body.isActive : undefined;
  const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

  return { title, body: content, targetRole, type, icon, link, isActive, scheduledAt, expiresAt };
}

/** Gyms the requesting OWNER actually owns (safe scope resolution). */
async function getOwnedGymIds(ownerUserId) {
  const gyms = await prisma.gym.findMany({ where: { ownerId: ownerUserId }, select: { id: true } });
  return gyms.map((g) => g.id);
}

/** Resolve auth user ids targeted by an announcement. */
async function resolveRecipients({ gymId, targetRole = 'all' }) {
  const userIds = new Set();

  if (!gymId) {
    // Platform-wide: match by role scope.
    if (targetRole === 'all' || targetRole === 'trainee') {
      const trainees = await prisma.traineeProfile.findMany({ select: { userId: true } });
      trainees.forEach((t) => t.userId && userIds.add(t.userId));
    }
    if (targetRole === 'all' || targetRole === 'coach') {
      const coaches = await prisma.coachProfile.findMany({ select: { userId: true } });
      coaches.forEach((c) => c.userId && userIds.add(c.userId));
    }
    if (targetRole === 'all' || targetRole === 'owner') {
      const owners = await prisma.user.findMany({ where: { role: { in: ['owner', 'super_owner'] } }, select: { id: true } });
      owners.forEach((u) => userIds.add(u.id));
    }
    return [...userIds];
  }

  // Gym-scoped: gym trainees, gym coaches, gym owner. Super-owners always see.
  const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { ownerId: true } });
  if (!gym) return [];
  if (targetRole === 'all' || targetRole === 'owner') userIds.add(gym.ownerId);

  const traineeIds = await prisma.gymTrainee.findMany({ where: { gymId }, select: { trainee: { select: { userId: true } } } });
  traineeIds.forEach((t) => t.trainee?.userId && userIds.add(t.trainee.userId));

  const coachIds = await prisma.gymCoach.findMany({ where: { gymId }, select: { coach: { select: { userId: true } } } });
  coachIds.forEach((c) => c.coach?.userId && userIds.add(c.coach.userId));

  const supers = await prisma.user.findMany({ where: { role: 'super_owner' }, select: { id: true } });
  supers.forEach((u) => userIds.add(u.id));

  return [...userIds];
}

/** Emit realtime and create per-user Notifications (bounded) after create. */
async function deliverAnnouncement(announcement, io) {
  const payload = { id: announcement.id, title: announcement.title, body: announcement.body, type: announcement.type };

  // معضل card first: announcements now show up in every targeted user's
  // read-only معضل channel (SystemMessage + conversation preview + realtime).
  // Bounded fan-out so a platform broadcast can't write unbounded rows.
  try {
    const recipients = await resolveRecipients({ gymId: announcement.gymId, targetRole: announcement.targetRole });
    const unique = [...new Set(recipients.filter(Boolean))];
    const capped = unique.slice(0, 1000);
    if (unique.length > capped.length) {
      console.warn('[Announcements] معضل card fan-out capped at 1000 (got ' + unique.length + ')');
    }
    // ChatMessage.senderId is a required User FK — no creator, no fan-out.
    if (announcement.createdById && capped.length) {
      await notifyUsers(
        io,
        capped,
        announcement.createdById,
        '📢 **معضل**\n**' + announcement.title + '**\n' + String(announcement.body).slice(0, 600),
        'announcement',
        {
          announcementId: announcement.id,
          title: announcement.title,
          body: announcement.body,
          type: announcement.type,
          icon: announcement.icon || null,
          actionUrl: announcement.link || '/announcement-inbox.html',
        },
        '📢',
      );
    }
  } catch (err) {
    console.error('[Announcements] معضل card delivery failed:', err.message);
  }

  if (!announcement.gymId) {
    // Platform-wide → broadcast to every socket; clients filter the payload.
    if (io && typeof io.emit === 'function') {
      io.emit('announcement:new', { ...payload, targetRole: announcement.targetRole, gymId: null });
    }
    return; // No per-row Notifications for platform-wide (scale).
  }

  const recipients = await resolveRecipients({ gymId: announcement.gymId, targetRole: announcement.targetRole });
  const unique = [...new Set(recipients.filter(Boolean))];

  if (io && typeof io.to === 'function') {
    unique.forEach((userId) => io.to(userId).emit('announcement:new', { ...payload, gymId: announcement.gymId }));
  }

  if (unique.length > 0 && unique.length <= 500) {
    const notificationRows = unique.map((userId) => ({
      userId,
      title: '📢 ' + announcement.title,
      message: announcement.body.slice(0, 120),
      category: 'broadcasts',
      priority: 'normal',
      actionUrl: '/announcement-inbox.html',
      metadata: JSON.stringify({ type: 'announcement', announcementId: announcement.id }),
    }));
    try {
      await prisma.notification.createMany({ data: notificationRows });
      await cacheService.invalidateAnnouncementsForUsers(unique);
    } catch (err) {
      console.error('[Announcements] per-user notification delivery failed:', err.message);
    }
  } else if (unique.length > 500) {
    await cacheService.invalidateAnnouncementsForUsers(unique.slice(0, 200));
  }
}

/** Determine if a user may manage (view/edit/delete) an announcement. */
async function assertManageScope(user, announcement) {
  if (user.role === 'super_owner') return; // platform admin
  if (user.role !== 'owner') throw new AppError('Access denied', 403, 'FORBIDDEN');
  const owned = await getOwnedGymIds(user.id);
  if (!announcement.gymId || !owned.includes(announcement.gymId)) {
    throw new AppError('Access denied — this announcement is outside your gym scope', 403, 'GYM_SCOPE_DENIED');
  }
}

// ==================== MANAGEMENT (create / list / edit / delete) ====================

/**
 * GET /announcements — management list.
 * super_owner → all announcements; owner → own gym + visible platform-wide.
 */
const getAll = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const isSuper = req.user.role === 'super_owner';

  const scope = isSuper ? 'super' : 'gym';
  const gymIds = isSuper ? [] : await getOwnedGymIds(req.user.id);
  const filter = { status: req.query.status || 'all', type: req.query.type || 'all', page, limit };
  const cacheKey = cacheService.keys.announcementsManage(scope, isSuper ? 'all' : gymIds.join(','), filterHash(filter));

  const payload = await cacheService.getOrSet(
    cacheKey,
    async () => {
      const where = { isDeleted: false };
      if (!isSuper) {
        where.OR = [{ gymId: { in: gymIds } }, { gymId: null }];
      }
      if (req.query.status === 'active') where.isActive = true;
      if (req.query.status === 'inactive') where.isActive = false;
      if (req.query.type && req.query.type !== 'all') where.type = req.query.type;

      const [items, total] = await Promise.all([
        prisma.announcement.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
          include: {
            createdBy: { select: { id: true, name: true, role: true } },
            gym: { select: { id: true, name: true, code: true } },
            _count: { select: { reads: true } },
          },
        }),
        prisma.announcement.count({ where }),
      ]);
      return { items, total, page, limit, hasMore: page * take < total };
    },
    cacheService.ANNOUNCEMENT_MANAGE_TTL,
  );

  success(res, payload.items, 'Announcements loaded', 200, { page: payload.page, limit: payload.limit, total: payload.total, hasMore: payload.hasMore });
});

/**
 * POST /announcements — create.
 * super_owner: gymId optional (null = platform-wide), targetRole optional.
 * owner: gymId REQUIRED + must be an owned gym.
 */
const create = asyncHandler(async (req, res) => {
  const data = normalizePayload(req.body);
  let gymId = typeof req.body.gymId === 'string' && req.body.gymId ? req.body.gymId : null;

  if (req.user.role === 'owner') {
    if (!gymId) throw new AppError('يجب تحديد الجيم الخاص بك عند إنشاء إعلان', 400, 'GYM_REQUIRED');
    const owned = await getOwnedGymIds(req.user.id);
    if (!owned.includes(gymId)) {
      throw new AppError('لا يمكنك استهداف جيم آخر', 403, 'GYM_SCOPE_DENIED');
    }
  } else if (req.user.role === 'super_owner') {
    if (gymId) {
      const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { id: true } });
      if (!gym) throw new AppError('Gym not found', 404, 'NOT_FOUND');
    }
  } else {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  const announcement = await prisma.announcement.create({
    data: {
      title: data.title,
      body: data.body,
      target: data.targetRole || 'all',
      type: data.type,
      icon: data.icon,
      link: data.link,
      isActive: data.isActive === undefined ? true : data.isActive,
      createdById: req.user.id,
      gymId,
      targetRole: data.targetRole || 'all',
      scheduledAt: data.scheduledAt,
      expiresAt: data.expiresAt,
    },
  });

  // Invalidate management lists AFTER the commit (scoped — never global flush).
  await cacheService.invalidateAnnouncementManagement({
    gymIds: gymId ? [gymId] : (req.user.role === 'owner' ? await getOwnedGymIds(req.user.id) : []),
    superScope: true,
  });
  await cacheService.invalidateAnnouncementsForUser(req.user.id);

  // Delivery (realtime + bounded per-user notifications).
  await deliverAnnouncement(announcement, req.io);

  success(res, announcement, 'Announcement created', 201);
});

/**
 * GET /announcements/:id — management detail (scope enforced).
 */
const getDetail = asyncHandler(async (req, res) => {
  const announcement = await prisma.announcement.findUnique({
    where: { id: req.params.id },
    include: {
      createdBy: { select: { id: true, name: true, role: true } },
      gym: { select: { id: true, name: true, code: true } },
      _count: { select: { reads: true } },
    },
  });
  if (!announcement) throw new AppError('Announcement not found', 404, 'NOT_FOUND');
  await assertManageScope(req.user, announcement);
  success(res, announcement, 'Announcement detail');
});

/**
 * PUT /announcements/:id — edit (gym-owner creator or super_owner only).
 */
const update = asyncHandler(async (req, res) => {
  const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Announcement not found', 404, 'NOT_FOUND');
  await assertManageScope(req.user, existing);

  const data = normalizePayload(req.body);
  const updated = await prisma.announcement.update({
    where: { id: existing.id },
    data: {
      title: data.title,
      body: data.body,
      target: data.targetRole || 'all',
      type: data.type,
      icon: data.icon,
      link: data.link,
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.scheduledAt ? { scheduledAt: data.scheduledAt } : {}),
      ...(data.expiresAt ? { expiresAt: data.expiresAt } : {}),
    },
  });

  await cacheService.invalidateAnnouncementManagement({
    gymIds: existing.gymId ? [existing.gymId] : [],
    superScope: true,
  });
  if (existing.gymId) {
    await cacheService.invalidateAnnouncementsForUsers(await resolveRecipients({ gymId: existing.gymId, targetRole: existing.targetRole }));
  } else {
    await cacheService.invalidateAnnouncementsForUser(req.user.id);
  }

  if (req.io && typeof req.io.emit === 'function') req.io.emit('announcement:updated', { id: updated.id });
  success(res, updated, 'Announcement updated');
});

/**
 * DELETE /announcements/:id — soft delete (history preserved).
 */
const remove = asyncHandler(async (req, res) => {
  const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Announcement not found', 404, 'NOT_FOUND');
  await assertManageScope(req.user, existing);

  const updated = await prisma.announcement.update({
    where: { id: existing.id },
    data: { isDeleted: true, isActive: false },
  });

  await cacheService.invalidateAnnouncementManagement({
    gymIds: existing.gymId ? [existing.gymId] : [],
    superScope: true,
  });
  if (existing.gymId) {
    await cacheService.invalidateAnnouncementsForUsers(await resolveRecipients({ gymId: existing.gymId, targetRole: existing.targetRole }));
  }

  if (req.io && typeof req.io.emit === 'function') req.io.emit('announcement:removed', { id: updated.id });
  success(res, updated, 'Announcement deactivated');
});

// ==================== INBOX (any role) ====================

/**
 * GET /announcements/inbox — personalized inbox for the authenticated user.
 * Returns active, non-deleted, currently-visible announcements targeted at the
 * user (platform-wide by role + own gym-scoped), each with read state.
 */
const getInbox = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { page, limit, skip, take } = parsePagination(req.query);
  const filter = { read: req.query.read || 'all', page, limit };
  const cacheKey = cacheService.keys.announcementsInbox(userId, filterHash(filter));

  const payload = await cacheService.getOrSet(
    cacheKey,
    async () => {
      const userId2 = userId;
      const where = await buildInboxWhereForUser(req.user);

      const [items, total] = await Promise.all([
        prisma.announcement.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
          include: {
            reads: { where: { userId: userId2 }, select: { id: true, readAt: true } },
            gym: { select: { id: true, name: true } },
          },
        }),
        prisma.announcement.count({ where }),
      ]);

      const normalized = items.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        type: a.type,
        icon: a.icon,
        link: a.link,
        isActive: a.isActive,
        createdAt: a.createdAt,
        scheduledAt: a.scheduledAt,
        expiresAt: a.expiresAt,
        gym: a.gym,
        isRead: a.reads.length > 0,
        readAt: a.reads[0]?.readAt || null,
      }));

      return { items: normalized, total, page, limit, hasMore: page * take < total };
    },
    cacheService.ANNOUNCEMENT_INBOX_TTL,
  );

  success(res, payload.items, 'Announcement inbox', 200, { page: payload.page, limit: payload.limit, total: payload.total, hasMore: payload.hasMore });
});

/** Gym ids affecting a user's announcement visibility (server-side). */
async function getGymIdsForUser(user) {
  const ids = new Set();
  if (user.role === 'trainee') {
    const tp = await prisma.traineeProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (tp) {
      const links = await prisma.gymTrainee.findMany({ where: { traineeId: tp.id }, select: { gymId: true } });
      links.forEach((l) => ids.add(l.gymId));
    }
  } else if (user.role === 'coach') {
    const cp = await prisma.coachProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (cp) {
      const links = await prisma.gymCoach.findMany({ where: { coachId: cp.id }, select: { gymId: true } });
      links.forEach((l) => ids.add(l.gymId));
    }
  } else if (user.role === 'owner') {
    const gyms = await prisma.gym.findMany({ where: { ownerId: user.id }, select: { id: true } });
    gyms.forEach((g) => ids.add(g.id));
  }
  return [...ids];
}

/**
 * GET /announcements/inbox/unread-count — badge count (cached 30s).
 */
const getUnreadCount = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const count = await cacheService.getOrSet(
    cacheService.keys.announcementsUnread(userId),
    async () => {
      const inboxWhere = await buildInboxWhereForUser(req.user);
      const items = await prisma.announcement.findMany({
        where: inboxWhere,
        select: { id: true, reads: { where: { userId }, select: { id: true } } },
      });
      const unread = items.filter((a) => a.reads.length === 0).length;
      return { unread, total: items.length };
    },
    cacheService.ANNOUNCEMENT_UNREAD_TTL,
  );
  success(res, count, 'Announcement unread count');
});

/** Shared inbox where builder used by list + unread count.
 * Each OR branch is SELF-CONTAINED (targeting + schedule window + expiry) so an
 * "unscheduled" announcement never leaks across gym scopes:
 *   Branch A..x: for every role the user holds → platform-wide + live
 *   Branch B..y: for every gym of the user       → gym-scoped + live
 * A live announcement is unscheduled OR scheduled in the past; expired rows
 * (expiresAt <= now) are excluded everywhere.
 */
async function buildInboxWhereForUser(user) {
  const now = new Date();
  const roleMatches = [];
  if (user.role === 'trainee') roleMatches.push('trainee');
  if (user.role === 'coach') roleMatches.push('coach');
  if (user.role === 'owner') roleMatches.push('owner');
  if (user.role === 'super_owner') roleMatches.push('all');

  const live = [{ scheduledAt: null }, { scheduledAt: { lte: now } }];
  const notExpired = [{ expiresAt: null }, { expiresAt: { gt: now } }];

  const where = { isActive: true, isDeleted: false, OR: [] };
  // Platform-wide announcements targeted at a role the user belongs to.
  roleMatches.forEach((r) => {
    where.OR.push({ OR: [...live, ...notExpired], gymId: null, targetRole: { in: ['all', r] } });
  });
  // Gym-scoped announcements for the user's own gym(s).
  const myGymIds = await getGymIdsForUser(user);
  myGymIds.forEach((gymId) => {
    where.OR.push({ OR: [...live, ...notExpired], gymId, targetRole: { in: ['all', ...roleMatches] } });
  });
  return where;
}

/**
 * POST /announcements/inbox/:id/read — mark announcement as read.
 */
const markRead = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const announcement = await prisma.announcement.findUnique({
    where: { id: req.params.id },
    select: { id: true, isActive: true, isDeleted: true },
  });
  if (!announcement || announcement.isDeleted) throw new AppError('Announcement not found', 404, 'NOT_FOUND');

  await prisma.announcementRead.upsert({
    where: { announcementId_userId: { announcementId: announcement.id, userId } },
    create: { announcementId: announcement.id, userId },
    update: {},
  });

  await cacheService.invalidateAnnouncementsForUser(userId);
  success(res, { id: announcement.id, isRead: true }, 'Announcement marked as read');
});

/**
 * GET /announcements/:id/stats — read/delivery statistics (management).
 */
const getStats = asyncHandler(async (req, res) => {
  const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id } });
  if (!announcement) throw new AppError('Announcement not found', 404, 'NOT_FOUND');
  await assertManageScope(req.user, announcement);

  const recipients = await resolveRecipients({ gymId: announcement.gymId, targetRole: announcement.targetRole });
  const readCount = await prisma.announcementRead.count({ where: { announcementId: announcement.id } });

  success(res, {
    recipients: recipients.length,
    readCount,
    unreadCount: Math.max(0, recipients.length - readCount),
  }, 'Announcement stats', 200, { recipients: recipients.length, readCount });
});

module.exports = {
  getAll,
  create,
  getDetail,
  update,
  remove,
  getInbox,
  getUnreadCount,
  markRead,
  getStats,
};