const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');

const getAll = asyncHandler(async (req, res) => {
  const { search, type, page, limit } = req.query;
  const where = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { nameAr: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (type) where.type = type;

  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;

  const [data, total] = await Promise.all([
    prisma.equipment.findMany({
      where,
      skip,
      take,
      orderBy: { name: 'asc' },
    }),
    prisma.equipment.count({ where }),
  ]);
  success(res, data, 'Equipment loaded', 200, { page: parseInt(page) || 1, limit: take, total, pages: Math.ceil(total / take) });
});

const getById = asyncHandler(async (req, res) => {
  const equipment = await prisma.equipment.findUnique({
    where: { id: req.params.id },
    include: { exercises: { take: 20, orderBy: { name: 'asc' } } },
  });
  if (!equipment) throw new AppError('Equipment not found', 404, 'NOT_FOUND');
  success(res, equipment, 'Equipment loaded');
});

const create = asyncHandler(async (req, res) => {
  const { name, nameAr, type } = req.body;
  if (!name) throw new AppError('Name is required', 400, 'VALIDATION_ERROR');
  const equipment = await prisma.equipment.create({
    data: {
      name: normalizeString(name),
      nameAr: normalizeString(nameAr),
      type: normalizeString(type),
    }
  });
  success(res, equipment, 'Equipment created', 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.equipment.findUnique({ where: { id } });
  if (!existing) throw new AppError('Equipment not found', 404, 'NOT_FOUND');
  const { name, nameAr, type } = req.body;
  const updated = await prisma.equipment.update({
    where: { id },
    data: {
      name: name !== undefined ? normalizeString(name) : existing.name,
      nameAr: nameAr !== undefined ? normalizeString(nameAr) : existing.nameAr,
      type: type !== undefined ? normalizeString(type) : existing.type,
    },
  });
  success(res, updated, 'Equipment updated');
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await prisma.equipment.delete({ where: { id } });
  success(res, null, 'Equipment deleted');
});

module.exports = { getAll, getById, create, update, remove };