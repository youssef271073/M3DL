/**
 * Exercise Guide Controller - manages Exercise Guide Tips (CMS)
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

/** Phase 4 — normalized variant for guide filters that affect output. */
function guideListVariant(query) {
  const { page, limit } = parsePagination(query);
  return require('crypto')
    .createHash('sha256')
    .update(JSON.stringify({
      page,
      limit,
      exerciseId: query.exerciseId || '',
      equipmentId: query.equipmentId || '',
      search: query.search || '',
    }))
    .digest('hex')
    .slice(0, 12);
}

/** Phase 4 — invalidate the whole exercise-guide catalog (AFTER any write). */
async function invalidateGuideCache() {
  try {
    await cacheService.invalidatePublicCatalog('exerciseGuides');
  } catch (cacheErr) {
    console.error('[Phase 4] exercise-guide cache invalidation failed:', cacheErr.message);
  }
}

const getAll = asyncHandler(async (req, res) => {
  const { exerciseId, equipmentId, search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  // Phase 4 — read-heavy CMS catalog (6h TTL, invalidate on writes; no user data).
  const payload = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('exerciseGuides', `list:${guideListVariant(req.query)}`),
    async () => {
      const where = { isActive: true };
      if (exerciseId) where.exerciseId = exerciseId;
      if (equipmentId) where.equipmentId = equipmentId;
      if (search) {
        where.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { titleAr: { contains: search, mode: 'insensitive' } },
        ];
      }

      const [items, total] = await Promise.all([
        prisma.exerciseGuideTip.findMany({
          where,
          orderBy: { order: 'asc' },
          skip,
          take,
          include: {
            exercise: { select: { id: true, name: true, nameAr: true, imageUrl: true } },
            equipment: { select: { id: true, name: true, nameAr: true, imageUrl: true } },
            primaryMuscle: { select: { id: true, name: true, imageUrl: true } },
          },
        }),
        prisma.exerciseGuideTip.count({ where }),
      ]);

      return {
        items,
        total,
        page,
        limit,
        hasMore: page * take < total,
      };
    },
    cacheService.EXERCISE_GUIDES_TTL
  );

  success(res, payload, 'Exercise guides loaded', 200, { page, limit, total: payload.total, hasMore: page * take < payload.total, pages: Math.ceil(payload.total / take) });
});

const getById = asyncHandler(async (req, res) => {
  // Phase 4 — CMS item catalog (6h TTL; a 404 is NOT cached).
  const guide = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('exerciseGuides', `item:${req.params.id}`),
    async () => {
      const found = await prisma.exerciseGuideTip.findUnique({
        where: { id: req.params.id },
        include: {
          exercise: {
            select: { id: true, name: true, nameAr: true, imageUrl: true, instructions: true, category: true },
            include: {
              primaryMuscle: { select: { id: true, name: true } },
              equipment: { select: { id: true, name: true, nameAr: true, imageUrl: true } },
            },
          },
          equipment: { select: { id: true, name: true, nameAr: true, imageUrl: true } },
          primaryMuscle: { select: { id: true, name: true, imageUrl: true } },
        },
      });

      if (!found) throw new AppError('Exercise guide not found', 404, 'NOT_FOUND');
      return found;
    },
    cacheService.EXERCISE_GUIDES_TTL
  );

  success(res, guide, 'Exercise guide loaded');
});

const create = asyncHandler(async (req, res) => {
  const {
    title, titleAr, exerciseId, equipmentId, primaryMuscleId,
    secondaryMuscles, difficulty, executionSteps, commonMistakes,
    injuryRisks, howToAvoidInjury, safetyNotes,
    machineImageUrl, exerciseImageUrl, gifUrl, videoUrl, order,
  } = req.body;

  if (!title) {
    throw new AppError('Title is required', 400, 'VALIDATION_ERROR');
  }

  const guide = await prisma.exerciseGuideTip.create({
    data: {
      title, titleAr, exerciseId, equipmentId, primaryMuscleId,
      secondaryMuscles: secondaryMuscles || [],
      difficulty: difficulty || 'beginner',
      executionSteps: executionSteps || [],
      commonMistakes: commonMistakes || [],
      injuryRisks: injuryRisks || [],
      howToAvoidInjury: howToAvoidInjury || [],
      safetyNotes: safetyNotes || [],
      machineImageUrl, exerciseImageUrl, gifUrl, videoUrl,
      order: order || 0,
    },
  });

  // Phase 4 — a new guide changes the public exercise-guide catalog.
  await invalidateGuideCache();

  success(res, guide, 'Exercise guide created', 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const data = req.body;

  const existing = await prisma.exerciseGuideTip.findUnique({ where: { id } });
  if (!existing) throw new AppError('Exercise guide not found', 404, 'NOT_FOUND');

  const guide = await prisma.exerciseGuideTip.update({
    where: { id },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.titleAr !== undefined && { titleAr: data.titleAr }),
      ...(data.exerciseId !== undefined && { exerciseId: data.exerciseId }),
      ...(data.equipmentId !== undefined && { equipmentId: data.equipmentId }),
      ...(data.primaryMuscleId !== undefined && { primaryMuscleId: data.primaryMuscleId }),
      ...(data.secondaryMuscles !== undefined && { secondaryMuscles: data.secondaryMuscles }),
      ...(data.difficulty !== undefined && { difficulty: data.difficulty }),
      ...(data.executionSteps !== undefined && { executionSteps: data.executionSteps }),
      ...(data.commonMistakes !== undefined && { commonMistakes: data.commonMistakes }),
      ...(data.injuryRisks !== undefined && { injuryRisks: data.injuryRisks }),
      ...(data.howToAvoidInjury !== undefined && { howToAvoidInjury: data.howToAvoidInjury }),
      ...(data.safetyNotes !== undefined && { safetyNotes: data.safetyNotes }),
      ...(data.machineImageUrl !== undefined && { machineImageUrl: data.machineImageUrl }),
      ...(data.exerciseImageUrl !== undefined && { exerciseImageUrl: data.exerciseImageUrl }),
      ...(data.gifUrl !== undefined && { gifUrl: data.gifUrl }),
      ...(data.videoUrl !== undefined && { videoUrl: data.videoUrl }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.order !== undefined && { order: data.order }),
    },
  });

  // Phase 4 — an updated guide changes the public exercise-guide catalog.
  await invalidateGuideCache();

  success(res, guide, 'Exercise guide updated');
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.exerciseGuideTip.findUnique({ where: { id } });
  if (!existing) throw new AppError('Exercise guide not found', 404, 'NOT_FOUND');

  await prisma.exerciseGuideTip.delete({ where: { id } });

  // Phase 4 — a deleted guide changes the public exercise-guide catalog.
  await invalidateGuideCache();

  success(res, null, 'Exercise guide deleted');
});

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};