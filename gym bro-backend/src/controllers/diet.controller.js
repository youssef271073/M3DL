const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { serializeDietPlan } = require('../utils/serializers');
const { getTraineeProfileForUser, ensureCoachCanAccessTrainee } = require('../services/access.service');
const { normalizeString, normalizeNumber } = require('../utils/helpers');

const createDietPlan = asyncHandler(async (req, res) => {
  const { traineeId, title, coachNote } = req.body;

  const trainee = await prisma.traineeProfile.findUnique({ where: { id: traineeId } });
  if (!trainee) throw new AppError('Trainee not found', 404, 'NOT_FOUND');

  if (req.user.role === 'coach') {
    const access = await ensureCoachCanAccessTrainee(req.user.id, traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  await prisma.dietPlan.updateMany({
    where: { traineeId, isActive: true },
    data: { isActive: false },
  });

  const plan = await prisma.dietPlan.create({
    data: {
      traineeId,
      title: normalizeString(title),
      coachNote: normalizeString(coachNote),
      isActive: true,
    },
    include: { days: { include: { meals: true } } },
  });

  success(res, serializeDietPlan(plan), 'Diet plan created', 201);
});

const addDietDay = asyncHandler(async (req, res) => {
  const { dietPlanId } = req.params;
  const body = req.body;

  const plan = await prisma.dietPlan.findUnique({ where: { id: dietPlanId } });
  if (!plan) throw new AppError('Diet plan not found', 404, 'NOT_FOUND');

  if (req.user.role === 'coach') {
    const access = await ensureCoachCanAccessTrainee(req.user.id, plan.traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const day = await prisma.dietDay.create({
    data: {
      dietPlanId,
      dayNumber: normalizeNumber(body.dayNumber) || 1,
      title: normalizeString(body.title) || 'Day',
      type: normalizeString(body.type) || 'regular',
      proteinGoal: normalizeNumber(body.proteinGoal),
      carbsGoal: normalizeNumber(body.carbsGoal),
      fatsGoal: normalizeNumber(body.fatsGoal),
      waterGoalL: normalizeNumber(body.waterGoalL),
    },
    include: { meals: true },
  });

  success(res, day, 'Diet day created', 201);
});

const addDietMeal = asyncHandler(async (req, res) => {
  const { dietDayId } = req.params;
  const body = req.body;

  const day = await prisma.dietDay.findUnique({
    where: { id: dietDayId },
    include: { dietPlan: true },
  });

  if (!day) throw new AppError('Diet day not found', 404, 'NOT_FOUND');

  if (req.user.role === 'coach') {
    const access = await ensureCoachCanAccessTrainee(req.user.id, day.dietPlan.traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const items = Array.isArray(body.items)
    ? body.items.map((item) => String(item).trim()).filter(Boolean)
    : [];

  const meal = await prisma.dietMeal.create({
    data: {
      dietDayId,
      title: normalizeString(body.title),
      time: normalizeString(body.time),
      items,
      protein: normalizeNumber(body.protein),
      carbs: normalizeNumber(body.carbs),
      fats: normalizeNumber(body.fats),
      waterLiters: normalizeNumber(body.waterLiters),
    },
  });

  success(res, meal, 'Meal created', 201);
});

const getMyDiet = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);

  const plan = await prisma.dietPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: { days: { include: { meals: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (!plan) throw new AppError('No active diet plan', 404, 'NOT_FOUND');

  const mealLogs = await prisma.dietMealLog.findMany({
    where: { traineeId: traineeProfile.id, isDone: true },
  });

  const waterLogs = await prisma.waterLog.findMany({
    where: { traineeId: traineeProfile.id },
    orderBy: { loggedAt: 'desc' },
  });

  success(res, {
    plan: serializeDietPlan(plan, mealLogs),
    waterLogs,
  }, 'Diet loaded');
});

const markMealDone = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const { mealId } = req.params;

  const log = await prisma.dietMealLog.upsert({
    where: {
      traineeId_mealId: {
        traineeId: traineeProfile.id,
        mealId,
      },
    },
    update: { isDone: true, eatenAt: new Date() },
    create: {
      traineeId: traineeProfile.id,
      mealId,
      isDone: true,
    },
  });

  success(res, log, 'Meal marked as done');
});

const markMealUndo = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const { mealId } = req.params;

  const log = await prisma.dietMealLog.updateMany({
    where: { traineeId: traineeProfile.id, mealId },
    data: { isDone: false },
  });

  success(res, log, 'Meal marked as not done');
});

const logWater = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const { amountLiters } = req.body;

  const log = await prisma.waterLog.create({
    data: {
      traineeId: traineeProfile.id,
      amountLiters: normalizeNumber(amountLiters) || 0.25,
    },
  });

  success(res, log, 'Water logged', 201);
});

const getTraineeDiet = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  if (req.user.role === 'coach') {
    const access = await ensureCoachCanAccessTrainee(req.user.id, traineeId);
    if (!access.ok) throw new AppError(access.message, access.status, 'ACCESS_DENIED');
  }

  const plan = await prisma.dietPlan.findFirst({
    where: { traineeId, isActive: true },
    include: { days: { include: { meals: true } } },
    orderBy: { createdAt: 'desc' },
  });

  if (!plan) throw new AppError('No diet plan', 404, 'NOT_FOUND');

  const mealLogs = await prisma.dietMealLog.findMany({
    where: { traineeId, isDone: true },
  });

  const waterLogs = await prisma.waterLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
  });

  success(res, {
    plan: serializeDietPlan(plan, mealLogs),
    waterLogs,
  }, 'Trainee diet loaded');
});

module.exports = {
  createDietPlan,
  addDietDay,
  addDietMeal,
  getMyDiet,
  markMealDone,
  markMealUndo,
  logWater,
  getTraineeDiet,
};