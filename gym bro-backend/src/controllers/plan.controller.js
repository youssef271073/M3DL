const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cache = require('../utils/cache');

const normalizeString = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s || null;
};

const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const normalizeBool = (v) => v === true || v === 'true';

const serializePlan = (plan) => ({
  id: plan.id,
  title: plan.title,
  description: plan.description,
  goal: plan.goal,
  level: plan.level,
  isTemplate: plan.isTemplate,
  isPublic: plan.isPublic,
  createdById: plan.createdById,
  createdAt: plan.createdAt,
  updatedAt: plan.updatedAt,
  exercises: Array.isArray(plan.exercises)
    ? plan.exercises
        .sort((a, b) => {
          if (a.dayNumber !== b.dayNumber) return a.dayNumber - b.dayNumber;
          return a.order - b.order;
        })
        .map((item) => ({
          id: item.id,
          dayNumber: item.dayNumber,
          order: item.order,
          sets: item.sets,
          reps: item.reps,
          restSeconds: item.restSeconds,
          notes: item.notes,
          exercise: item.exercise ? {
            id: item.exercise.id,
            name: item.exercise.name,
            muscle: item.exercise.muscle,
          } : null,
        }))
    : [],
});

const getPlans = asyncHandler(async (req, res) => {
  const where = {};

  // Coach sees own plans, owner/super_owner see all
  if (req.user.role === 'coach') {
    where.createdById = req.user.id;
  }
  // owner/super_owner see all (no filter)

  const plans = await prisma.plan.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      exercises: {
        include: { exercise: true },
      },
    },
  });

  success(res, plans.map(serializePlan), 'Plans loaded');
});

const getPlan = asyncHandler(async (req, res) => {
  const where = { id: req.params.id };

  if (req.user.role === 'coach') {
    where.createdById = req.user.id;
  }

  const plan = await prisma.plan.findFirst({
    where,
    include: {
      exercises: {
        include: { exercise: true },
      },
    },
  });

  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');
  success(res, serializePlan(plan), 'Plan loaded');
});

const createPlan = asyncHandler(async (req, res) => {
  const body = req.body;

  const plan = await prisma.plan.create({
    data: {
      title: normalizeString(body.title),
      description: normalizeString(body.description),
      goal: normalizeString(body.goal),
      level: normalizeString(body.level),
      isTemplate: normalizeBool(body.isTemplate),
      isPublic: normalizeBool(body.isPublic),
      createdById: req.user.id,
    },
    include: {
      exercises: {
        include: { exercise: true },
      },
    },
  });

  cache.del(cache.plansKey(req.user.id));
  success(res, serializePlan(plan), 'Plan created', 201);
});

const updatePlan = asyncHandler(async (req, res) => {
  const plan = await prisma.plan.findFirst({
    where: {
      id: req.params.id,
      ...(req.user.role === 'coach' && { createdById: req.user.id }),
    },
  });

  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

  const body = req.body;
  const updated = await prisma.plan.update({
    where: { id: plan.id },
    data: {
      title: body.title !== undefined ? normalizeString(body.title) || plan.title : plan.title,
      description: body.description !== undefined ? normalizeString(body.description) : plan.description,
      goal: body.goal !== undefined ? normalizeString(body.goal) : plan.goal,
      level: body.level !== undefined ? normalizeString(body.level) : plan.level,
      isTemplate: body.isTemplate !== undefined ? normalizeBool(body.isTemplate) : plan.isTemplate,
      isPublic: body.isPublic !== undefined ? normalizeBool(body.isPublic) : plan.isPublic,
    },
    include: {
      exercises: {
        include: { exercise: true },
      },
    },
  });

  cache.del(cache.plansKey(req.user.id));
  success(res, serializePlan(updated), 'Plan updated');
});

const deletePlan = asyncHandler(async (req, res) => {
  const plan = await prisma.plan.findFirst({
    where: {
      id: req.params.id,
      ...(req.user.role === 'coach' && { createdById: req.user.id }),
    },
  });

  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

  await prisma.plan.delete({ where: { id: plan.id } });
  cache.del(cache.plansKey(req.user.id));
  success(res, null, 'Plan deleted');
});

const addExerciseToPlan = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  const body = req.body;

  const plan = await prisma.plan.findFirst({
    where: {
      id: planId,
      ...(req.user.role === 'coach' && { createdById: req.user.id }),
    },
  });

  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

  const planExercise = await prisma.planExercise.create({
    data: {
      planId,
      exerciseId: normalizeString(body.exerciseId),
      dayNumber: normalizeNumber(body.dayNumber) || 1,
      order: normalizeNumber(body.order) || 1,
      sets: normalizeNumber(body.sets),
      reps: normalizeString(body.reps),
      restSeconds: normalizeNumber(body.restSeconds),
      notes: normalizeString(body.notes),
    },
    include: { exercise: true },
  });

  success(res, planExercise, 'Exercise added to plan', 201);
});

const assignPlan = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  const { traineeId } = req.body;

  const plan = await prisma.plan.findFirst({
    where: {
      id: planId,
      ...(req.user.role === 'coach' && { createdById: req.user.id }),
    },
  });

  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

  // Coach must be linked to this trainee
  if (req.user.role === 'coach') {
    const coachProfile = await prisma.coachProfile.findUnique({
      where: { userId: req.user.id },
    });

    if (!coachProfile) {
      throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
    }

    const link = await prisma.coachTrainee.findFirst({
      where: {
        coachId: coachProfile.id,
        traineeId: traineeId,
        status: 'active',
      },
    });

    if (!link) {
      throw new AppError('You are not linked to this trainee', 403, 'NOT_LINKED');
    }
  }

  // Deactivate current plan
  await prisma.assignedPlan.updateMany({
    where: { traineeId, isActive: true },
    data: { isActive: false },
  });

  const assigned = await prisma.assignedPlan.create({
    data: {
      traineeId,
      planId,
      isActive: true,
    },
  });

  success(res, assigned, 'Plan assigned', 201);
});

module.exports = {
  getPlans,
  getPlan,
  createPlan,
  updatePlan,
  deletePlan,
  addExerciseToPlan,
  assignPlan,
};