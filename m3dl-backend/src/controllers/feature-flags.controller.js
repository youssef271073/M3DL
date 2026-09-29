/**
 * Feature Flags Controller
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

const getAll = asyncHandler(async (req, res) => {
  const flags = await prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  success(res, flags, 'Feature flags loaded');
});

const getByKey = asyncHandler(async (req, res) => {
  const flag = await prisma.featureFlag.findUnique({ where: { key: req.params.key } });
  if (!flag) throw new AppError('Feature flag not found', 404, 'NOT_FOUND');
  success(res, flag, 'Feature flag loaded');
});

const create = asyncHandler(async (req, res) => {
  const { key, name, description, enabled } = req.body;
  if (!key || !name) throw new AppError('Key and name are required', 400, 'VALIDATION_ERROR');

  const existing = await prisma.featureFlag.findUnique({ where: { key } });
  if (existing) throw new AppError('Feature flag with this key already exists', 409, 'DUPLICATE');

  const flag = await prisma.featureFlag.create({ data: { key, name, description, enabled: enabled || false } });
  success(res, flag, 'Feature flag created', 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { key, name, description, enabled } = req.body;
  const existing = await prisma.featureFlag.findUnique({ where: { id } });
  if (!existing) throw new AppError('Feature flag not found', 404, 'NOT_FOUND');

  const flag = await prisma.featureFlag.update({
    where: { id },
    data: {
      ...(key !== undefined && { key }),
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
      ...(enabled !== undefined && { enabled }),
    },
  });
  success(res, flag, 'Feature flag updated');
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.featureFlag.findUnique({ where: { id } });
  if (!existing) throw new AppError('Feature flag not found', 404, 'NOT_FOUND');
  await prisma.featureFlag.delete({ where: { id } });
  success(res, null, 'Feature flag deleted');
});

module.exports = { getAll, getByKey, create, update, remove };