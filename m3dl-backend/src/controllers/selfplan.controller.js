const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');

/**
 * "خطتك" / "خطتك الغذائية" — trainee self-built plans.
 *
 * Registration choice gymType === 'advanced' = "Build Your Own Plan". Those
 * trainees own their plans (Plan.source = 'self', DietPlan.source = 'self');
 * coach-created plans keep source = 'coach' and are untouched by this module.
 * Workout plans are drafts (status = 'draft') until published, which activates
 * a self AssignedPlan. Diet plans are drafts until activated. Cheat meals are
 * a flexible schedule the trainee can change anytime.
 */

// ---------- helpers ----------

async function requireOwnSelfPlan(planId, userId) {
  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');
  if (plan.createdById !== userId || plan.source !== 'self') {
    throw new AppError('You can only modify your own self-built plans', 403, 'ACCESS_DENIED');
  }
  return plan;
}

async function requireOwnSelfDietPlan(dietPlanId, traineeProfile) {
  const plan = await prisma.dietPlan.findUnique({ where: { id: dietPlanId } });
  if (!plan) throw new AppError('Diet plan not found', 404, 'NOT_FOUND');
  if (plan.traineeId !== traineeProfile.id || plan.source !== 'self') {
    throw new AppError('You can only modify your own self-built diet plans', 403, 'ACCESS_DENIED');
  }
  return plan;
}

const exercisePicker = { select: { id: true, name: true, nameAr: true, category: true, thumbnailUrl: true } };

function serializeSelfPlan(plan) {
  const byDay = {};
  for (const item of [...(plan.exercises || [])].sort(
    (a, b) => a.dayNumber - b.dayNumber || a.order - b.order
  )) {
    if (!byDay[item.dayNumber]) byDay[item.dayNumber] = [];
    byDay[item.dayNumber].push({
      id: item.id,
      order: item.order,
      sets: item.sets,
      reps: item.reps,
      restSeconds: item.restSeconds,
      notes: item.notes,
      exercise: item.exercise || null,
    });
  }
  return {
    id: plan.id,
    title: plan.title,
    description: plan.description,
    goal: plan.goal,
    level: plan.level,
    status: plan.status,
    source: plan.source,
    builderMeta: plan.builderMeta || null,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    days: Object.keys(byDay)
      .map(Number)
      .sort((a, b) => a - b)
      .map((dayNumber) => ({ dayNumber, exercises: byDay[dayNumber] })),
  };
}

function serializeSelfDiet(plan) {
  return {
    id: plan.id,
    title: plan.title,
    coachNote: plan.coachNote,
    status: plan.status,
    source: plan.source,
    isActive: plan.isActive,
    cheatMeals: Array.isArray(plan.cheatMeals) ? plan.cheatMeals : [],
    builderMeta: plan.builderMeta || null,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    days: [...(plan.days || [])]
      .sort((a, b) => a.dayNumber - b.dayNumber)
      .map((day) => {
        const totals = (day.meals || []).reduce(
          (a, m) => ({
            calories: a.calories + (m.protein || 0) * 4 + (m.carbs || 0) * 4 + (m.fats || 0) * 9,
            protein: a.protein + (m.protein || 0),
            carbs: a.carbs + (m.carbs || 0),
            fat: a.fat + (m.fats || 0),
          }),
          { calories: 0, protein: 0, carbs: 0, fat: 0 },
        );
        const kcalGoal =
          day.proteinGoal != null && day.carbsGoal != null && day.fatsGoal != null
            ? Math.round((day.proteinGoal + day.carbsGoal) * 4 + day.fatsGoal * 9)
            : null;
        return {
          id: day.id,
          dayNumber: day.dayNumber,
          title: day.title,
          type: day.type,
          proteinGoal: day.proteinGoal,
          carbsGoal: day.carbsGoal,
          fatsGoal: day.fatsGoal,
          waterGoalL: day.waterGoalL,
          kcalGoal,
          totals: {
            calories: Math.round(totals.calories),
            protein: Math.round(totals.protein * 10) / 10,
            carbs: Math.round(totals.carbs * 10) / 10,
            fat: Math.round(totals.fat * 10) / 10,
          },
          meals: [...(day.meals || [])].map((m) => ({
            id: m.id,
            title: m.title,
            time: m.time,
            items: Array.isArray(m.items) ? m.items : [],
            protein: m.protein,
            carbs: m.carbs,
            fats: m.fats,
            waterLiters: m.waterLiters,
          })),
        };
      }),
  };
}

async function invalidatePlanCaches(planId, userId) {
  try {
    await cacheService.invalidatePlanDependents(planId);
  } catch (err) {
    console.error('[selfplan] plan cache invalidation failed:', err.message);
  }
  try {
    await cacheService.invalidateCurrentPlan(userId);
    await cacheService.invalidateTodaysWorkout(userId);
  } catch (err) {
    console.error('[selfplan] user cache invalidation failed:', err.message);
  }
}

// ---------- workout plans ("خطتك") ----------

const getMyPlans = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const [plans, activeAssignments] = await Promise.all([
    prisma.plan.findMany({
      where: { createdById: req.user.id, source: 'self' },
      include: { exercises: { select: { dayNumber: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.assignedPlan.findMany({
      where: { traineeId: traineeProfile.id, isActive: true },
      select: { planId: true },
    }),
  ]);
  const activeIds = new Set(activeAssignments.map((a) => a.planId));

  success(
    res,
    plans.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      goal: p.goal,
      level: p.level,
      status: p.status,
      source: p.source,
      isActive: activeIds.has(p.id),
      dayCount: new Set(p.exercises.map((e) => e.dayNumber)).size,
      exerciseCount: p.exercises.length,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    'Plans loaded'
  );
});

const getMyPlan = asyncHandler(async (req, res) => {
  await requireOwnSelfPlan(req.params.id, req.user.id);
  const full = await prisma.plan.findUnique({
    where: { id: req.params.id },
    include: { exercises: { include: { exercise: exercisePicker } } },
  });
  success(res, serializeSelfPlan(full), 'Plan loaded');
});

const saveMyPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const { id, title, description, goal, level, days, builderMeta } = req.body || {};
  if (!title || !String(title).trim()) {
    throw new AppError('Plan title is required', 400, 'VALIDATION_ERROR');
  }
  // New plans always need at least one day; updating an existing plan may be
  // meta-only (e.g. rename) with `days` omitted.
  const hasDays = Array.isArray(days) && days.length > 0;
  if (!id && !hasDays) {
    throw new AppError('At least one training day is required', 400, 'VALIDATION_ERROR');
  }
  if (hasDays && days.length > 7) throw new AppError('A plan can have at most 7 days', 400, 'VALIDATION_ERROR');

  const flat = [];
  const exerciseIds = new Set();
  for (const day of hasDays ? days : []) {
    const dayNumber = parseInt(day && day.dayNumber);
    if (!dayNumber || dayNumber < 1 || dayNumber > 7) {
      throw new AppError('Invalid day number', 400, 'VALIDATION_ERROR');
    }
    const dayExercises = Array.isArray(day.exercises) ? day.exercises : [];
    if (dayExercises.length > 30) {
      throw new AppError('Too many exercises in one day (max 30)', 400, 'VALIDATION_ERROR');
    }
    dayExercises.forEach((ex, idx) => {
      if (!ex || !ex.exerciseId) return;
      exerciseIds.add(ex.exerciseId);
      flat.push({
        dayNumber,
        order: idx + 1,
        sets: ex.sets != null ? parseInt(ex.sets) || null : null,
        reps: ex.reps != null ? String(ex.reps) : null,
        restSeconds: ex.restSeconds != null ? parseInt(ex.restSeconds) || null : null,
        notes: ex.notes ? String(ex.notes) : null,
        exerciseId: ex.exerciseId,
      });
    });
  }

  if (exerciseIds.size > 0) {
    const found = await prisma.exercise.findMany({
      where: { id: { in: [...exerciseIds] } },
      select: { id: true },
    });
    const foundIds = new Set(found.map((e) => e.id));
    const missing = [...exerciseIds].filter((x) => !foundIds.has(x));
    if (missing.length) {
      throw new AppError(`Unknown exercises: ${missing.join(', ')}`, 400, 'EXERCISE_NOT_FOUND');
    }
  }

  const meta = {
    title: String(title).trim(),
    description: description ? String(description) : null,
    goal: goal ? String(goal) : null,
    level: level ? String(level) : null,
  };
  if (builderMeta && typeof builderMeta === 'object' && !Array.isArray(builderMeta)) {
    meta.builderMeta = builderMeta;
  }

  let planId;
  if (id) {
    const owned = await requireOwnSelfPlan(id, req.user.id);
    planId = owned.id;
    // Never wipe a populated plan: an update whose days all come through
    // empty would otherwise delete every exercise (client bug guard).
    if (hasDays && flat.length === 0) {
      const current = await prisma.planExercise.count({ where: { planId } });
      if (current > 0) {
        throw new AppError('لا يمكن حفظ خطة فارغة — أضف تمرين واحد على الأقل (أو احذف الخطة)', 400, 'VALIDATION_ERROR');
      }
    }
    await prisma.$transaction(async (tx) => {
      if (hasDays) {
        await tx.planExercise.deleteMany({ where: { planId } });
        if (flat.length) {
          await tx.planExercise.createMany({ data: flat.map((e) => ({ ...e, planId })) });
        }
      }
      await tx.plan.update({ where: { id: planId }, data: meta });
    });
  } else {
    const created = await prisma.plan.create({
      data: { ...meta, createdById: req.user.id, source: 'self', status: 'draft' },
    });
    planId = created.id;
    if (flat.length) {
      await prisma.planExercise.createMany({ data: flat.map((e) => ({ ...e, planId })) });
    }
  }

  const full = await prisma.plan.findUnique({
    where: { id: planId },
    include: { exercises: { include: { exercise: exercisePicker } } },
  });
  await invalidatePlanCaches(planId, req.user.id);
  success(res, serializeSelfPlan(full), id ? 'Plan updated' : 'Draft plan created', id ? 200 : 201);
});

const publishMyPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const plan = await requireOwnSelfPlan(req.params.id, req.user.id);

  const exerciseCount = await prisma.planExercise.count({ where: { planId: plan.id } });
  if (exerciseCount === 0) throw new AppError('Cannot publish an empty plan', 400, 'EMPTY_PLAN');

  await prisma.$transaction(async (tx) => {
    await tx.plan.update({ where: { id: plan.id }, data: { status: 'published' } });
    await tx.assignedPlan.updateMany({
      where: { traineeId: traineeProfile.id, isActive: true },
      data: { isActive: false },
    });
    await tx.assignedPlan.deleteMany({ where: { traineeId: traineeProfile.id, planId: plan.id } });
    await tx.assignedPlan.create({
      data: { traineeId: traineeProfile.id, planId: plan.id, isActive: true },
    });
  });

  await invalidatePlanCaches(plan.id, req.user.id);
  success(res, { id: plan.id, status: 'published', isActive: true }, 'Plan published');
});

const deleteMyPlan = asyncHandler(async (req, res) => {
  const plan = await requireOwnSelfPlan(req.params.id, req.user.id);
  await prisma.plan.delete({ where: { id: plan.id } });
  await invalidatePlanCaches(plan.id, req.user.id);
  success(res, null, 'Plan deleted');
});

// ---------- diet plans ("خطتك الغذائية") ----------

const getMyDietPlans = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const plans = await prisma.dietPlan.findMany({
    where: { traineeId: traineeProfile.id },
    include: { days: { include: { meals: true } } },
    orderBy: { updatedAt: 'desc' },
  });

  success(
    res,
    plans.map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      source: p.source,
      isActive: p.isActive,
      cheatMeals: Array.isArray(p.cheatMeals) ? p.cheatMeals : [],
      dayCount: p.days.length,
      mealCount: p.days.reduce((n, d) => n + d.meals.length, 0),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    'Diet plans loaded'
  );
});

const getMyDietPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  await requireOwnSelfDietPlan(req.params.id, traineeProfile);

  const full = await prisma.dietPlan.findUnique({
    where: { id: req.params.id },
    include: { days: { include: { meals: true }, orderBy: { dayNumber: 'asc' } } },
  });
  success(res, serializeSelfDiet(full), 'Diet plan loaded');
});

const saveMyDietPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const { id, title, coachNote, days, cheatMeals, builderMeta } = req.body || {};
  // New plans always need at least one day; updating an existing plan may be
  // meta-only (e.g. rename) with `days` omitted.
  const hasDays = Array.isArray(days) && days.length > 0;
  if (!id && !hasDays) {
    throw new AppError('At least one day is required', 400, 'VALIDATION_ERROR');
  }
  if (hasDays && days.length > 7) throw new AppError('A diet plan can have at most 7 days', 400, 'VALIDATION_ERROR');

  let cheat = [];
  if (Array.isArray(cheatMeals)) {
    if (cheatMeals.length > 7) {
      throw new AppError('At most 7 cheat meals per week', 400, 'VALIDATION_ERROR');
    }
    cheat = cheatMeals
      .filter((c) => c && parseInt(c.day) >= 1 && parseInt(c.day) <= 7)
      .map((c) => ({
        day: parseInt(c.day),
        time: c.time ? String(c.time) : null,
        note: c.note ? String(c.note) : null,
      }));
  }

  if (id) await requireOwnSelfDietPlan(id, traineeProfile);

  let meta = builderMeta && typeof builderMeta === 'object' && !Array.isArray(builderMeta) ? builderMeta : null;

  const cleanDays = (hasDays ? days : []).map((day, i) => ({
    dayNumber: (day && parseInt(day.dayNumber)) || i + 1,
    title: (day && day.title) ? String(day.title) : `Day ${i + 1}`,
    proteinGoal: day && day.proteinGoal != null ? Number(day.proteinGoal) || null : null,
    carbsGoal: day && day.carbsGoal != null ? Number(day.carbsGoal) || null : null,
    fatsGoal: day && day.fatsGoal != null ? Number(day.fatsGoal) || null : null,
    waterGoalL: day && day.waterGoalL != null ? Number(day.waterGoalL) || null : null,
    meals: (Array.isArray(day && day.meals) ? day.meals : []).slice(0, 15).map((m) => ({
      title: m && m.title ? String(m.title) : null,
      time: m && m.time ? String(m.time) : null,
      items: Array.isArray(m && m.items) ? m.items.map(String).filter(Boolean).slice(0, 30) : [],
      protein: m && m.protein != null ? Number(m.protein) || null : null,
      carbs: m && m.carbs != null ? Number(m.carbs) || null : null,
      fats: m && m.fats != null ? Number(m.fats) || null : null,
      waterLiters: m && m.waterLiters != null ? Number(m.waterLiters) || null : null,
    })),
  }));

  // Recompute food macros server-side from the catalog (grams × per-basisG):
  // the DB is the single source of truth — client snapshots are overwritten.
  if (meta && Array.isArray(meta.meals) && meta.meals.some((m) => Array.isArray(m && m.foods) && m.foods.length)) {
    const ids = new Set();
    meta.meals.forEach((m) => {
      if (Array.isArray(m && m.foods)) m.foods.forEach((f) => f && f.foodId && ids.add(String(f.foodId)));
    });
    const rows = ids.size
      ? await prisma.food.findMany({
          where: {
            id: { in: [...ids] },
            OR: [{ isGlobal: true }, { submittedById: req.user.id }],
          },
          select: { id: true, name: true, nameAr: true, calories: true, protein: true, carbs: true, fat: true, basisG: true, status: true, submittedById: true },
        })
      : [];
    const foodMap = new Map(rows.map((f) => [f.id, f]));
    const r1 = (n) => Math.round(n * 10) / 10;
    meta.meals = meta.meals.map((m) => {
      const foods = (Array.isArray(m && m.foods) ? m.foods : []).map((f) => {
        const food = f && f.foodId ? foodMap.get(String(f.foodId)) : null;
        const basis = food && food.basisG ? food.basisG : 100;
        let grams = f && f.grams != null ? Number(f.grams) : f && f.qty != null ? Number(f.qty) * basis : 0;
        if (!grams || grams < 0) grams = 0;
        if (grams > 5000) grams = 5000;
        const factor = food ? grams / (food.basisG || 100) : 0;
        return {
          foodId: f && f.foodId ? String(f.foodId) : null,
          name: (food && (food.nameAr || food.name)) || (f && f.name) || '',
          grams: r1(grams),
          basisG: food ? food.basisG : null,
          calories: food ? r1(food.calories * factor) : 0,
          protein: food ? r1(food.protein * factor) : 0,
          carbs: food ? r1(food.carbs * factor) : 0,
          fat: food ? r1(food.fat * factor) : 0,
          status: food ? food.status : 'active',
          isCustom: !!(food && food.submittedById),
        };
      });
      const t = foods.reduce(
        (a, f) => ({ calories: a.calories + f.calories, protein: a.protein + f.protein, carbs: a.carbs + f.carbs, fat: a.fat + f.fat }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );
      return {
        name: (m && m.name) || null,
        time: (m && m.time) || null,
        notes: (m && m.notes) || null,
        calories: r1(t.calories),
        protein: r1(t.protein),
        carbs: r1(t.carbs),
        fat: r1(t.fat),
        foods,
      };
    });
    // Day rows mirror the builder meals (macros/items derived, never client-set).
    if (cleanDays.length) {
      cleanDays[0].meals = meta.meals.map((m) => ({
        title: m.name,
        time: m.time,
        items: m.foods.map((f) => f.name + ' (' + f.grams + ' جم)'),
        protein: m.protein,
        carbs: m.carbs,
        fats: m.fat,
        waterLiters: null,
      }));
    }
  }

  const planId = await prisma.$transaction(async (tx) => {
    let targetId = id;
    if (!targetId) {
      const created = await tx.dietPlan.create({
        data: {
          traineeId: traineeProfile.id,
          title: title ? String(title) : 'خطتك الغذائية',
          source: 'self',
          status: 'draft',
          isActive: false,
        },
      });
      targetId = created.id;
    } else {
      const patch = { cheatMeals: cheat };
      if (title != null) patch.title = String(title);
      if (coachNote != null) patch.coachNote = String(coachNote);
      if (meta) patch.builderMeta = meta;
      await tx.dietPlan.update({ where: { id: targetId }, data: patch });
      await tx.dietDay.deleteMany({ where: { dietPlanId: targetId } });
    }

    for (const d of cleanDays) {
      const day = await tx.dietDay.create({
        data: {
          dietPlanId: targetId,
          dayNumber: d.dayNumber,
          title: d.title,
          type: 'regular',
          proteinGoal: d.proteinGoal,
          carbsGoal: d.carbsGoal,
          fatsGoal: d.fatsGoal,
          waterGoalL: d.waterGoalL,
        },
      });
      if (d.meals.length) {
        await tx.dietMeal.createMany({
          data: d.meals.map((m) => ({ dietDayId: day.id, ...m })),
        });
      }
    }
    if (!id) {
      const newPlanPatch = { cheatMeals: cheat };
      if (meta) newPlanPatch.builderMeta = meta;
      await tx.dietPlan.update({ where: { id: targetId }, data: newPlanPatch });
    }
    return targetId;
  });

  const full = await prisma.dietPlan.findUnique({
    where: { id: planId },
    include: { days: { include: { meals: true }, orderBy: { dayNumber: 'asc' } } },
  });
  success(res, serializeSelfDiet(full), id ? 'Diet plan updated' : 'Draft diet plan created', id ? 200 : 201);
});

const activateMyDietPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const plan = await requireOwnSelfDietPlan(req.params.id, traineeProfile);

  const mealCount = await prisma.dietMeal.count({
    where: { dietDay: { dietPlanId: plan.id } },
  });
  if (mealCount === 0) throw new AppError('Cannot activate an empty diet plan', 400, 'EMPTY_PLAN');

  // Calorie-limit guard: block activation while a day exceeds its target.
  const dayRows = await prisma.dietDay.findMany({
    where: { dietPlanId: plan.id },
    include: { meals: { select: { protein: true, carbs: true, fats: true } } },
  });
  for (const d of dayRows) {
    const targetKcal =
      d.proteinGoal != null && d.carbsGoal != null && d.fatsGoal != null
        ? (d.proteinGoal + d.carbsGoal) * 4 + d.fatsGoal * 9
        : 0;
    const totalKcal = d.meals.reduce(
      (s, m) => s + (m.protein || 0) * 4 + (m.carbs || 0) * 4 + (m.fats || 0) * 9,
      0,
    );
    if (targetKcal > 0 && totalKcal > targetKcal + 1) {
      throw new AppError(
        'المجموع اليومي ' + Math.round(totalKcal) + ' سعرة — زايد عن حدك المسموح ' +
          Math.round(targetKcal) + ' سعرة. قلّل كميات الأكل أو غيّر هدف اليوم قبل التفعيل.',
        400,
        'DIET_OVER_LIMIT',
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.dietPlan.updateMany({
      where: { traineeId: traineeProfile.id, isActive: true },
      data: { isActive: false },
    });
    await tx.dietPlan.update({ where: { id: plan.id }, data: { isActive: true, status: 'active' } });
  });

  success(res, { id: plan.id, isActive: true }, 'Diet plan activated');
});

const deleteMyDietPlan = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const plan = await requireOwnSelfDietPlan(req.params.id, traineeProfile);
  await prisma.dietPlan.delete({ where: { id: plan.id } });
  success(res, null, 'Diet plan deleted');
});

module.exports = {
  getMyPlans,
  getMyPlan,
  saveMyPlan,
  publishMyPlan,
  deleteMyPlan,
  getMyDietPlans,
  getMyDietPlan,
  saveMyDietPlan,
  activateMyDietPlan,
  deleteMyDietPlan,
};
