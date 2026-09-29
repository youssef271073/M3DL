/**
 * Tips Controller - manages M3DL Tips (نصائح من معضل)
 * Educational content for trainees
 */
const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

/** Phase 3 — normalized variant for tip filters that affect output. */
function tipsVariant(query) {
  const { page, limit } = parsePagination(query);
  const payload = JSON.stringify({
    page,
    limit,
    category: query.category || '',
    search: query.search || '',
  });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 12);
}

/** Phase 3 — invalidate the whole tips catalog (AFTER any admin write). */
async function invalidateTipsCache() {
  try {
    await cacheService.invalidatePublicCatalog('tips');
  } catch (cacheErr) {
    console.error('[Phase 3] tips cache invalidation failed:', cacheErr.message);
  }
}

const getTips = asyncHandler(async (req, res) => {
  const { category, search } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  const variant = tipsVariant(req.query);
  const payload = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('tips', `list:${variant}`),
    async () => {
      const where = { isActive: true };
      if (category) where.category = category;
      if (search) {
        where.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { titleAr: { contains: search, mode: 'insensitive' } },
        ];
      }

      const [tips, total] = await Promise.all([
        prisma.m3DLTip.findMany({
          where,
          orderBy: { order: 'asc' },
          skip,
          take,
        }),
        prisma.m3DLTip.count({ where }),
      ]);

      return {
        tips,
        total,
        page,
        limit,
        hasMore: page * take < total,
      };
    },
    cacheService.TIPS_TTL
  );

  success(res, payload, 'Tips loaded', 200, { page, limit, total: payload.total, hasMore: page * take < payload.total, pages: Math.ceil(payload.total / take) });
});

const getCategories = asyncHandler(async (req, res) => {
  const result = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('tips', 'categories'),
    async () => {
      const categories = await prisma.m3DLTip.groupBy({
        by: ['category'],
        where: { isActive: true },
        _count: { category: true },
        orderBy: { category: 'asc' },
      });

      const categoryLabels = {
        workout: 'التمارين',
        nutrition: 'التغذية',
        recovery: 'التعافي',
        sleep: 'النوم',
        supplements: 'المكملات',
        muscle_knowledge: 'المعرفة العضلية',
        exercises: 'التمارين الرياضية',
        common_mistakes: 'الأخطاء الشائعة',
        beginner_tips: 'نصائح للمبتدئين',
        advanced_tips: 'نصائح متقدمة',
      };

      return categories.map(c => ({
        key: c.category,
        label: categoryLabels[c.category] || c.category,
        count: c._count.category,
      }));
    },
    cacheService.TIPS_TTL
  );

  success(res, result, 'Categories loaded');
});

const getTipById = asyncHandler(async (req, res) => {
  const tip = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('tips', `item:${req.params.id}`),
    async () => {
      const found = await prisma.m3DLTip.findUnique({
        where: { id: req.params.id },
      });
      if (!found) throw new AppError('Tip not found', 404, 'NOT_FOUND');
      return found;
    },
    cacheService.TIPS_TTL
  );

  success(res, tip, 'Tip loaded');
});

const createTip = asyncHandler(async (req, res) => {
  const { title, titleAr, category, readingTimeMinutes, coverImage, content, contentAr, tags, order } = req.body;

  if (!title || !category || !content) {
    throw new AppError('Title, category, and content are required', 400, 'VALIDATION_ERROR');
  }

  const tip = await prisma.m3DLTip.create({
    data: {
      title,
      titleAr,
      category,
      readingTimeMinutes: readingTimeMinutes || 3,
      coverImage,
      content,
      contentAr,
      tags: tags || [],
      order: order || 0,
    },
  });

  // Phase 3 — a new tip changes the public tips catalog.
  await invalidateTipsCache();

  success(res, tip, 'Tip created', 201);
});

const updateTip = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, titleAr, category, readingTimeMinutes, coverImage, content, contentAr, tags, isActive, order } = req.body;

  const existing = await prisma.m3DLTip.findUnique({ where: { id } });
  if (!existing) throw new AppError('Tip not found', 404, 'NOT_FOUND');

  const tip = await prisma.m3DLTip.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(titleAr !== undefined && { titleAr }),
      ...(category !== undefined && { category }),
      ...(readingTimeMinutes !== undefined && { readingTimeMinutes }),
      ...(coverImage !== undefined && { coverImage }),
      ...(content !== undefined && { content }),
      ...(contentAr !== undefined && { contentAr }),
      ...(tags !== undefined && { tags }),
      ...(isActive !== undefined && { isActive }),
      ...(order !== undefined && { order }),
    },
  });

  // Phase 3 — an updated tip changes the public tips catalog.
  await invalidateTipsCache();

  success(res, tip, 'Tip updated');
});

const deleteTip = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.m3DLTip.findUnique({ where: { id } });
  if (!existing) throw new AppError('Tip not found', 404, 'NOT_FOUND');

  await prisma.m3DLTip.delete({ where: { id } });

  // Phase 3 — a deleted tip changes the public tips catalog.
  await invalidateTipsCache();

  success(res, null, 'Tip deleted');
});

module.exports = {
  getTips,
  getCategories,
  getTipById,
  createTip,
  updateTip,
  deleteTip,
};