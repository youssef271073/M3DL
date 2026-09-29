const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');

/**
 * Get activity logs for owner's gym
 * GET /owner/activity-logs
 */
const getActivityLogs = asyncHandler(async (req, res) => {
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  // Fix #9: standard pagination (limit clamped to 200, page >= 1)
  const { page, limit, skip, take } = parsePagination(req.query);

  const where = { gymId: myGym.id };
  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    }),
    prisma.activityLog.count({ where }),
  ]);

  success(res, { logs, total }, 'تم تحميل سجل النشاطات', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

/**
 * Create an activity log entry (internal use)
 */
async function logActivity(gymId, ownerId, action, details) {
  try {
    await prisma.activityLog.create({
      data: { gymId, ownerId, action, details: details ? JSON.stringify(details) : null },
    });
  } catch (e) {
    console.error('Failed to log activity:', e.message);
  }
}

module.exports = { getActivityLogs, logActivity };