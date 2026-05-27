const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');

const TARGET_ROLES = {
  all: ['trainee', 'coach', 'owner', 'super_owner'],
  trainees: ['trainee'],
  coaches: ['coach'],
  owners: ['owner'],
  super_owners: ['super_owner'],
};

const broadcastNotification = asyncHandler(async (req, res) => {
  const title = normalizeString(req.body.title);
  const body = normalizeString(req.body.body);
  const target = normalizeString(req.body.target) || 'all';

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

module.exports = { broadcastNotification };
