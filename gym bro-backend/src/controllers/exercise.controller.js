const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { serializeExercise } = require('../utils/serializers');
const { normalizeString, normalizeNumber, normalizeBool } = require('../utils/helpers');

const getExercises = asyncHandler(async (req, res) => {
  const { search, muscle, category, equipment, difficulty, trainingType } = req.query;

  const where = {};
  if (search) where.name = { contains: search, mode: 'insensitive' };
  if (muscle) where.muscle = muscle;
  if (category) where.category = category;
  if (equipment) where.equipment = equipment;
  if (difficulty) where.difficulty = difficulty;
  if (trainingType) where.trainingType = trainingType;

  const exercises = await prisma.exercise.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  success(res, exercises.map(serializeExercise), 'Exercises loaded');
});

const getExercise = asyncHandler(async (req, res) => {
  const exercise = await prisma.exercise.findUnique({ where: { id: req.params.id } });
  if (!exercise) throw new AppError('Exercise not found', 404, 'NOT_FOUND');
  success(res, serializeExercise(exercise), 'Exercise loaded');
});

const createExercise = asyncHandler(async (req, res) => {
  const body = req.body;

  const data = {
    name: normalizeString(body.name),
    nameAr: normalizeString(body.nameAr),
    muscle: normalizeString(body.muscle),
    muscleGroup: Array.isArray(body.muscleGroup) ? body.muscleGroup : [],
    category: normalizeString(body.category),
    equipment: normalizeString(body.equipment),
    difficulty: normalizeString(body.difficulty) || 'beginner',
    trainingType: normalizeString(body.trainingType),
    defaultSets: normalizeNumber(body.defaultSets),
    defaultReps: normalizeString(body.defaultReps),
    defaultRestSeconds: normalizeNumber(body.defaultRestSeconds),
    needsWarmup: normalizeBool(body.needsWarmup),
    allowBreakWeight: normalizeBool(body.allowBreakWeight),
    notes: normalizeString(body.notes),
    instructions: normalizeString(body.instructions),
    videoUrl: normalizeString(body.videoUrl),
    imageUrl: normalizeString(body.imageUrl),
    isCustom: true,
    createdById: req.user.id,
  };

  const exercise = await prisma.exercise.create({ data });
  success(res, serializeExercise(exercise), 'Exercise created', 201);
});

const updateExercise = asyncHandler(async (req, res) => {
  const existing = await prisma.exercise.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Exercise not found', 404, 'NOT_FOUND');

  const body = req.body;
  const data = {
    name: body.name !== undefined ? normalizeString(body.name) : existing.name,
    nameAr: body.nameAr !== undefined ? normalizeString(body.nameAr) : existing.nameAr,
    muscle: body.muscle !== undefined ? normalizeString(body.muscle) : existing.muscle,
    muscleGroup: body.muscleGroup !== undefined ? body.muscleGroup : existing.muscleGroup,
    category: body.category !== undefined ? normalizeString(body.category) : existing.category,
    equipment: body.equipment !== undefined ? normalizeString(body.equipment) : existing.equipment,
    difficulty: body.difficulty !== undefined ? normalizeString(body.difficulty) : existing.difficulty,
    trainingType: body.trainingType !== undefined ? normalizeString(body.trainingType) : existing.trainingType,
    defaultSets: body.defaultSets !== undefined ? normalizeNumber(body.defaultSets) : existing.defaultSets,
    defaultReps: body.defaultReps !== undefined ? normalizeString(body.defaultReps) : existing.defaultReps,
    defaultRestSeconds: body.defaultRestSeconds !== undefined ? normalizeNumber(body.defaultRestSeconds) : existing.defaultRestSeconds,
    needsWarmup: body.needsWarmup !== undefined ? normalizeBool(body.needsWarmup) : existing.needsWarmup,
    allowBreakWeight: body.allowBreakWeight !== undefined ? normalizeBool(body.allowBreakWeight) : existing.allowBreakWeight,
    notes: body.notes !== undefined ? normalizeString(body.notes) : existing.notes,
    instructions: body.instructions !== undefined ? normalizeString(body.instructions) : existing.instructions,
    videoUrl: body.videoUrl !== undefined ? normalizeString(body.videoUrl) : existing.videoUrl,
    imageUrl: body.imageUrl !== undefined ? normalizeString(body.imageUrl) : existing.imageUrl,
  };

  const exercise = await prisma.exercise.update({ where: { id: req.params.id }, data });
  success(res, serializeExercise(exercise), 'Exercise updated');
});

const deleteExercise = asyncHandler(async (req, res) => {
  const existing = await prisma.exercise.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Exercise not found', 404, 'NOT_FOUND');

  await prisma.exercise.delete({ where: { id: req.params.id } });
  success(res, null, 'Exercise deleted');
});

module.exports = { getExercises, getExercise, createExercise, updateExercise, deleteExercise };