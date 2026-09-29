const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');
const cacheService = require('../services/cache.service');

/** Phase 3 — muscle library cache invalidation (AFTER successful DB writes). */
async function invalidateMuscleLibraryCache() {
  try {
    await cacheService.invalidatePublicCatalog('muscles');
  } catch (cacheErr) {
    console.error('[Phase 3] muscle library invalidation failed:', cacheErr.message);
  }
}

const getAll = asyncHandler(async (req, res) => {
  const muscles = await prisma.muscleLibrary.findMany({
    include: {
      functions: true,
      injuries: true,
      causes: true,
      _count: { select: { primaryExercises: true } }
    },
    orderBy: { name: 'asc' }
  });
  success(res, muscles, 'Muscles loaded');
});

const getById = asyncHandler(async (req, res) => {
  const muscle = await prisma.muscleLibrary.findUnique({
    where: { id: req.params.id },
    include: { functions: true, injuries: true, causes: true }
  });
  if (!muscle) throw new AppError('Muscle not found', 404, 'NOT_FOUND');
  success(res, muscle, 'Muscle loaded');
});

const create = asyncHandler(async (req, res) => {
  const { name, nameAr, functions, injuries, causes } = req.body;
  if (!name) throw new AppError('Name is required', 400, 'VALIDATION_ERROR');

  const muscle = await prisma.muscleLibrary.create({
    data: {
      name: normalizeString(name),
      functions: functions ? { create: functions.map(f => ({ description: f })) } : undefined,
      injuries: injuries ? { create: injuries.map(i => ({ name: i.name, description: i.description })) } : undefined,
      causes: causes ? { create: causes.map(c => ({ description: c })) } : undefined,
    },
    include: { functions: true, injuries: true, causes: true }
  });
  // Phase 3 — a new muscle changes the public library cache.
  await invalidateMuscleLibraryCache();
  success(res, muscle, 'Muscle created', 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.muscleLibrary.findUnique({ where: { id } });
  if (!existing) throw new AppError('Muscle not found', 404, 'NOT_FOUND');

  const { name, nameAr } = req.body;
  const updated = await prisma.muscleLibrary.update({
    where: { id },
    data: {
      name: name !== undefined ? normalizeString(name) : existing.name,
      nameAr: nameAr !== undefined ? normalizeString(nameAr) : existing.nameAr,
    },
    include: { functions: true, injuries: true, causes: true }
  });
  // Phase 3 — an updated muscle changes the public library cache.
  await invalidateMuscleLibraryCache();
  success(res, updated, 'Muscle updated');
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.muscleLibrary.findUnique({ where: { id } });
  if (!existing) throw new AppError('Muscle not found', 404, 'NOT_FOUND');
  await prisma.muscleLibrary.delete({ where: { id } });
  // Phase 3 — a deleted muscle changes the public library cache.
  await invalidateMuscleLibraryCache();
  success(res, null, 'Muscle deleted');
});

module.exports = { getAll, getById, create, update, remove };