const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

/**
 * Get all branches for owner's gym
 * GET /owner/branches
 */
const getBranches = asyncHandler(async (req, res) => {
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const branches = await prisma.branch.findMany({
    where: { gymId: myGym.id, isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  success(res, { branches, hasBranches: myGym.hasBranches, currentGymId: myGym.id }, 'تم تحميل الفروع');
});

/**
 * Create a branch
 * POST /owner/branches
 */
const createBranch = asyncHandler(async (req, res) => {
  const { name, address, phone } = req.body;
  if (!name) throw new AppError('اسم الفرع مطلوب', 400, 'VALIDATION');

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const branch = await prisma.branch.create({
    data: { gymId: myGym.id, name, address, phone },
  });

  // Mark gym as having branches
  if (!myGym.hasBranches) {
    await prisma.gym.update({ where: { id: myGym.id }, data: { hasBranches: true } });
  }

  success(res, branch, 'تم إضافة الفرع', 201);
});

/**
 * Update a branch
 * PUT /owner/branches/:id
 */
const updateBranch = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, address, phone, isActive } = req.body;

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const branch = await prisma.branch.findFirst({ where: { id, gymId: myGym.id } });
  if (!branch) throw new AppError('الفرع غير موجود', 404, 'NOT_FOUND');

  const updated = await prisma.branch.update({
    where: { id },
    data: { name, address, phone, isActive },
  });

  success(res, updated, 'تم تحديث الفرع');
});

/**
 * Delete a branch
 * DELETE /owner/branches/:id
 */
const deleteBranch = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const branch = await prisma.branch.findFirst({ where: { id, gymId: myGym.id } });
  if (!branch) throw new AppError('الفرع غير موجود', 404, 'NOT_FOUND');

  await prisma.branch.delete({ where: { id } });
  success(res, null, 'تم حذف الفرع');
});

/**
 * Switch active branch (stored in session/token context)
 * POST /owner/branches/switch
 */
const switchBranch = asyncHandler(async (req, res) => {
  const { branchId } = req.body;

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  if (branchId) {
    const branch = await prisma.branch.findFirst({ where: { id: branchId, gymId: myGym.id } });
    if (!branch) throw new AppError('الفرع غير موجود', 404, 'NOT_FOUND');
  }

  // Return the branch context - frontend stores in localStorage
  success(res, { branchId: branchId || null, gymId: myGym.id }, 'تم تبديل الفرع');
});

module.exports = { getBranches, createBranch, updateBranch, deleteBranch, switchBranch };