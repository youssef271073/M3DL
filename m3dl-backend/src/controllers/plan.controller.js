const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cacheService = require('../services/cache.service');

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

const serializePlan = (plan) => {
  const flatExercises = Array.isArray(plan.exercises)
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
    : [];

  const daysObj = {};
  flatExercises.forEach(ex => {
    if (!daysObj[ex.dayNumber]) {
      daysObj[ex.dayNumber] = { dayNumber: ex.dayNumber, title: `Day ${ex.dayNumber}`, exercises: [] };
    }
    daysObj[ex.dayNumber].exercises.push(ex);
  });
  const daysArray = Object.values(daysObj).sort((a, b) => a.dayNumber - b.dayNumber);

  return {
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
    exercises: flatExercises,
    days: daysArray,
    // Flat counters the dashboards/plan editor read directly
    // (plan days / exercise totals were always 0 before).
    daysCount: daysArray.length || (plan.builderMeta && plan.builderMeta.totalDays) || 0,
    exercisesCount: flatExercises.length,
    lastUpdated: plan.updatedAt,
  };
};

const getPlans = asyncHandler(async (req, res) => {
  const where = {};

  // Coach sees own plans, owner/super_owner see all
  if (req.user.role === 'coach') {
    where.createdById = req.user.id;
  }
  // owner/super_owner see all (no filter)

  const { page, limit } = req.query;
  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;

  const [plans, total] = await Promise.all([
    prisma.plan.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        exercises: {
          include: { exercise: true },
        },
      },
    }),
    prisma.plan.count({ where }),
  ]);

  success(res, plans.map(serializePlan), 'Plans loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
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
      title: normalizeString(body.title) || normalizeString(body.name),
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

  // NOTE: plan data is NOT cached anywhere in the backend today. The legacy
  // invalidation calls in this controller referenced a plans-key builder that
  // never existed and were throwing AFTER the DB commit, turning successful
  // writes into 500s. They are removed; no plan cache is invented here — see
  // the Phase 2 cache consolidation audit.

  // Phase 5 — a plan write can change the "current plan" / "today's workout"
  // snapshots of every trainee assigned to it. Rare event — the extra lookup is
  // cheap and a brand-new plan simply has no assignments yet. Only ever after
  // the DB commit; never throws.
  try {
    await cacheService.invalidatePlanDependents(plan.id);
  } catch (cacheErr) {
    console.error('[Phase 5] plan-dependents invalidation failed:', cacheErr.message);
  }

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
      title: body.title !== undefined || body.name !== undefined ? normalizeString(body.title) || normalizeString(body.name) || plan.title : plan.title,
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

  // Phase 5 — plan content changed -> the cached current-plan / today-workout
  // snapshots of every trainee assigned to this plan are stale (AFTER the DB
  // commit; never throws).
  try {
    await cacheService.invalidatePlanDependents(updated.id);
  } catch (cacheErr) {
    console.error('[Phase 5] plan-dependents invalidation failed:', cacheErr.message);
  }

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

  // Phase 5 — deleting a plan orphans the snapshots of its assigned trainees
  // (AFTER the DB commit; never throws).
  try {
    await cacheService.invalidatePlanDependents(plan.id);
  } catch (cacheErr) {
    console.error('[Phase 5] plan-dependents invalidation failed:', cacheErr.message);
  }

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

  // Phase 5 — the plan's exercise list changed -> the today-workout / current-plan
  // snapshots of every trainee assigned to it are stale (AFTER the DB commit;
  // never throws).
  try {
    await cacheService.invalidatePlanDependents(planId);
  } catch (cacheErr) {
    console.error('[Phase 5] plan-dependents invalidation failed:', cacheErr.message);
  }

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

  // Capture the previous active plan before deactivating it — its creator's
  // coach dashboard counts active plans, so it must be invalidated too.
  const prevActivePlan = await prisma.assignedPlan.findFirst({
    where: { traineeId, isActive: true },
    include: { plan: { select: { createdById: true } } },
  });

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

  // Phase 3 — assigned plan changed -> "current plan" + "today's workout"
  // snapshots for the trainee are stale. Resolve the AUTH user id from the
  // trainee profile and invalidate AFTER the DB commit (never throws).
  try {
    const traineeUser = await prisma.traineeProfile.findUnique({
      where: { id: traineeId },
      select: { userId: true },
    });
    if (traineeUser && traineeUser.userId) {
      await cacheService.invalidateCurrentPlan(traineeUser.userId);
      await cacheService.invalidateTodaysWorkout(traineeUser.userId);
    }
  } catch (cacheErr) {
    console.error('[Phase 3] plan cache invalidation failed:', cacheErr.message);
  }

  // Phase 5 — assignment changes the "activePlans" counter of the affected
  // coaches' dashboards (new + previous plan creators). After the DB commit;
  // never throws (a cache failure must not break the write).
  try {
    const affectedCoachUserIds = [plan.createdById];
    if (prevActivePlan?.plan?.createdById) {
      affectedCoachUserIds.push(prevActivePlan.plan.createdById);
    }
    if (affectedCoachUserIds.length) {
      await cacheService.invalidateCoachDashboardsForUsers([
        ...new Set(affectedCoachUserIds),
      ]);
    }
  } catch (cacheErr) {
    console.error('[Phase 5] coach dashboard invalidation failed:', cacheErr.message);
  }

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