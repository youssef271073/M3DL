/**
 * Super Owner Notes Controller
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');

const getAll = asyncHandler(async (req, res) => {
  const { category, search, archived } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  const where = { userId: req.user.id };
  if (archived === 'true') where.isArchived = true;
  else if (archived === 'false' || !archived) where.isArchived = false;
  if (category && category !== 'all') where.category = category;

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { content: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [notes, total] = await Promise.all([
    prisma.superOwnerNote.findMany({
      where,
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      skip,
      take,
    }),
    prisma.superOwnerNote.count({ where }),
  ]);

  success(res, {
    notes,
    total,
    page,
    limit,
    hasMore: page * take < total,
  }, 'Notes loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getById = asyncHandler(async (req, res) => {
  const note = await prisma.superOwnerNote.findUnique({ where: { id: req.params.id } });
  if (!note) throw new AppError('Note not found', 404, 'NOT_FOUND');
  if (note.userId !== req.user.id) throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  success(res, note, 'Note loaded');
});

const create = asyncHandler(async (req, res) => {
  const { title, content, category, isRichText, images } = req.body;
  if (!title || !content) {
    throw new AppError('Title and content are required', 400, 'VALIDATION_ERROR');
  }

  const note = await prisma.superOwnerNote.create({
    data: {
      userId: req.user.id,
      title,
      content,
      category: category || 'general',
      isRichText: isRichText || false,
      images: images || [],
    },
  });

  success(res, note, 'Note created', 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.superOwnerNote.findUnique({ where: { id } });
  if (!existing) throw new AppError('Note not found', 404, 'NOT_FOUND');
  if (existing.userId !== req.user.id) throw new AppError('Access denied', 403, 'ACCESS_DENIED');

  const data = req.body;
  const note = await prisma.superOwnerNote.update({
    where: { id },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.content !== undefined && { content: data.content }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.isPinned !== undefined && { isPinned: data.isPinned }),
      ...(data.isArchived !== undefined && { isArchived: data.isArchived }),
      ...(data.isRichText !== undefined && { isRichText: data.isRichText }),
      ...(data.images !== undefined && { images: data.images }),
    },
  });

  success(res, note, 'Note updated');
});

const remove = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.superOwnerNote.findUnique({ where: { id } });
  if (!existing) throw new AppError('Note not found', 404, 'NOT_FOUND');
  if (existing.userId !== req.user.id) throw new AppError('Access denied', 403, 'ACCESS_DENIED');

  await prisma.superOwnerNote.delete({ where: { id } });
  success(res, null, 'Note deleted');
});

const togglePin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await prisma.superOwnerNote.findUnique({ where: { id } });
  if (!existing) throw new AppError('Note not found', 404, 'NOT_FOUND');
  if (existing.userId !== req.user.id) throw new AppError('Access denied', 403, 'ACCESS_DENIED');

  const note = await prisma.superOwnerNote.update({
    where: { id },
    data: { isPinned: !existing.isPinned },
  });
  success(res, note, `Note ${note.isPinned ? 'pinned' : 'unpinned'}`);
});

const getCategories = asyncHandler(async (req, res) => {
  const categories = await prisma.superOwnerNote.groupBy({
    by: ['category'],
    where: { userId: req.user.id },
    _count: { category: true },
  });
  success(res, categories, 'Categories loaded');
});

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  togglePin,
  getCategories,
};