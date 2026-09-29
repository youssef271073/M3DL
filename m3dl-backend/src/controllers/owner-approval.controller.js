const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

const getPendingOwners = asyncHandler(async (req, res) => {
  const owners = await prisma.user.findMany({
    where: {
      role: 'owner',
      ownerApproved: false,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      createdAt: true,
      gyms: {
        select: { id: true, name: true, code: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  success(res, owners, 'Pending owners loaded');
});

const approveOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  if (user.role !== 'owner') throw new AppError('User is not an owner', 400, 'INVALID_ROLE');
  if (user.ownerApproved) throw new AppError('Owner already approved', 400, 'ALREADY_APPROVED');

  await prisma.user.update({
    where: { id },
    data: {
      ownerApproved: true,
      ownerApprovedAt: new Date(),
    },
  });

  success(res, null, 'Owner approved successfully');
});

const rejectOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  if (user.role !== 'owner') throw new AppError('User is not an owner', 400, 'INVALID_ROLE');

  // Reject: delete the owner account
  await prisma.user.delete({ where: { id } });

  // Phase 3 — an owner account was removed -> super-owner dashboard V2
  // totalOwners is stale (AFTER the DB commit).
  try {
    const cacheService = require('../services/cache.service');
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[Phase 3] super dashboard invalidation failed:', cacheErr.message);
  }

  success(res, null, 'Owner rejected and account removed');
});

module.exports = { getPendingOwners, approveOwner, rejectOwner };