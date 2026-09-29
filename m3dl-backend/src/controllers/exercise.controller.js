const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { serializeExercise } = require('../utils/serializers');
const { normalizeString, normalizeNumber, normalizeBool } = require('../utils/helpers');
const cacheService = require('../services/cache.service');

/** Phase 3 — invalidate the public exercises catalog (AFTER admin writes). */
async function invalidateExercisesCache() {
  try {
    await cacheService.invalidatePublicCatalog('exercises');
  } catch (cacheErr) {
    console.error('[Phase 3] exercises cache invalidation failed:', cacheErr.message);
  }
}

// ===================== ABBREVIATION MAP =====================
const ABBREVIATIONS = {
  'bb': 'Barbell', 'db': 'Dumbbell', 'ez': 'EZ Bar',
  'rdl': 'Romanian Deadlift', 'ohp': 'Overhead Press',
  'cg': 'Close Grip', 'wg': 'Wide Grip',
  'lat': 'Lat Pulldown', 'pec': 'Pec Deck',
  'smith': 'Smith Machine', 'cable': 'Cable',
  'leg ext': 'Leg Extension', 'leg curl': 'Leg Curl',
  'hip thrust': 'Hip Thrust', 'goblet': 'Goblet Squat',
  'kb': 'Kettlebell', 'trx': 'TRX', 'dl': 'Deadlift',
  'bench': 'Bench Press', 'bw': 'Bodyweight',
  'ssb': 'Safety Bar Squat', 'ghr': 'Glute Ham Raise',
  'hspu': 'Handstand Push-Up', 'btn': 'Behind the Neck',
  'ttb': 'Toes to Bar', 'tgu': 'Turkish Get-Up',
};

function normalizeForSearch(term) {
  return term.toLowerCase()
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/[\s\-_]+/g, ' ').trim();
}

function expandQuery(term) {
  const lower = term.toLowerCase().trim();
  const expansions = [lower];
  if (ABBREVIATIONS[lower]) expansions.push(ABBREVIATIONS[lower].toLowerCase());
  const normalized = normalizeForSearch(term);
  if (normalized !== lower) expansions.push(normalized);
  return [...new Set(expansions)];
}

// ===================== ORIGINAL METHODS =====================

const getExercises = asyncHandler(async (req, res) => {
  const { search, primaryMuscleId, category, equipment, equipmentId, difficulty, trainingType, compoundIsolation, forceType, mechanic, movementPattern, grip, unilateralBilateral, isGlobal, isCustom } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  // Phase 3 — public global library browse. Cache ONLY the explicit
  // `isGlobal=true` catalog (no user-owned custom exercises, no search/filter
  // variants) — this guarantees a PUBLIC key can never hold private/custom
  // exercise data. Any filter/search or non-global browse bypasses the cache
  // and hits PostgreSQL exactly as before. Admin writes invalidate this prefix.
  const isPublicGlobalBrowse =
    isGlobal === 'true' &&
    !isCustom &&
    !search && !primaryMuscleId && !category && !equipment && !equipmentId &&
    !difficulty && !trainingType && !compoundIsolation && !forceType &&
    !mechanic && !movementPattern && !grip && !unilateralBilateral;

  if (isPublicGlobalBrowse) {
    const payload = await cacheService.getOrSet(
      cacheService.keys.publicCatalog('exercises', `list:${page}:${limit}`),
      async () => {
        const where = { isGlobal: true };
        const [exercises, total] = await Promise.all([
          prisma.exercise.findMany({
            where,
            skip,
            take,
            include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true },
            orderBy: { name: 'asc' },
          }),
          prisma.exercise.count({ where }),
        ]);
        return {
          items: exercises.map(serializeExercise),
          page,
          limit,
          total,
          hasMore: page * take < total,
          pages: Math.ceil(total / take),
        };
      },
      cacheService.EXERCISES_TTL
    );
    return success(res, payload.items, 'Exercises loaded', 200, {
      page, limit, total: payload.total, hasMore: payload.hasMore, pages: payload.pages,
    });
  }

  const where = {};

  if (search) {
    const searchTerms = [search];
    const abbreviationMap = {
      'bb': 'barbell', 'db': 'dumbbell', 'ez': 'ez bar',
      'rdl': 'romanian deadlift', 'ohp': 'overhead press',
      'cg': 'close grip', 'wg': 'wide grip', 'lat': 'lat pulldown',
      'pec': 'pec deck', 'smith': 'smith machine', 'cable': 'cable',
      'leg ext': 'leg extension', 'leg curl': 'leg curl',
      'hip thrust': 'hip thrust', 'goblet': 'goblet squat',
      'kb': 'kettlebell', 'trx': 'trx',
    };
    const lower = search.toLowerCase();
    if (abbreviationMap[lower]) searchTerms.push(abbreviationMap[lower]);
    where.OR = searchTerms.flatMap(term => [
      { name: { contains: term, mode: 'insensitive' } },
      { nameAr: { contains: term, mode: 'insensitive' } },
      { equipment: { name: { contains: term, mode: 'insensitive' } } },
      { equipment: { nameAr: { contains: term, mode: 'insensitive' } } },
    ]);
  }

  if (equipmentId) where.equipmentId = equipmentId;
  else if (equipment) where.equipment = { name: { contains: equipment, mode: 'insensitive' } };
  if (primaryMuscleId) where.primaryMuscleId = primaryMuscleId;
  if (category) where.category = category;
  if (difficulty) where.difficulty = difficulty;
  if (trainingType) where.trainingType = trainingType;
  if (compoundIsolation) where.compoundIsolation = compoundIsolation;
  if (forceType) where.forceType = forceType;
  if (mechanic) where.mechanic = mechanic;
  if (movementPattern) where.movementPattern = movementPattern;
  if (grip) where.grip = grip;
  if (unilateralBilateral) where.unilateralBilateral = unilateralBilateral;
  if (isGlobal !== undefined) where.isGlobal = isGlobal === 'true';
  if (isCustom !== undefined) where.isCustom = isCustom === 'true';

  if (!isGlobal && !isCustom) {
    where.OR = where.OR || [];
    where.OR.push({ isGlobal: true }, { createdById: req.user.id });
  }

  const [exercises, total] = await Promise.all([
    prisma.exercise.findMany({
      where, skip, take,
      include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true },
      orderBy: { name: 'asc' },
    }),
    prisma.exercise.count({ where }),
  ]);

  success(res, exercises.map(serializeExercise), 'Exercises loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

const getExercise = asyncHandler(async (req, res) => {
  const exercise = await prisma.exercise.findUnique({
    where: { id: req.params.id },
    include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true }
  });
  if (!exercise) throw new AppError('Exercise not found', 404, 'NOT_FOUND');
  success(res, serializeExercise(exercise), 'Exercise loaded');
});

const createExercise = asyncHandler(async (req, res) => {
  const body = req.body;
  const data = {
    name: normalizeString(body.name), nameAr: normalizeString(body.nameAr),
    primaryMuscleId: normalizeString(body.primaryMuscleId), equipmentId: normalizeString(body.equipmentId),
    category: normalizeString(body.category), difficulty: normalizeString(body.difficulty) || 'beginner',
    trainingType: normalizeString(body.trainingType), forceType: normalizeString(body.forceType),
    mechanic: normalizeString(body.mechanic), grip: normalizeString(body.grip),
    movementPattern: normalizeString(body.movementPattern), compoundIsolation: normalizeString(body.compoundIsolation),
    unilateralBilateral: normalizeString(body.unilateralBilateral),
    defaultSets: normalizeNumber(body.defaultSets), defaultReps: normalizeString(body.defaultReps),
    defaultRestSeconds: normalizeNumber(body.defaultRestSeconds),
    needsWarmup: normalizeBool(body.needsWarmup), allowBreakWeight: normalizeBool(body.allowBreakWeight),
    notes: normalizeString(body.notes), instructions: normalizeString(body.instructions),
    videoUrl: normalizeString(body.videoUrl), imageUrl: normalizeString(body.imageUrl),
    aliases: body.aliases || [],
    isCustom: true, isGlobal: false, isApproved: false, createdById: req.user.id,
  };
  const exercise = await prisma.exercise.create({
    data: { ...data, secondaryMuscles: { create: (body.secondaryMuscles || []).map(muscleId => ({ muscle: { connect: { id: muscleId } } })) } },
    include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true }
  });
  // Phase 3 — exercise catalog changed -> invalidate public exercises cache.
  await invalidateExercisesCache();
  success(res, serializeExercise(exercise), 'Exercise created', 201);
});

const updateExercise = asyncHandler(async (req, res) => {
  const existing = await prisma.exercise.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Exercise not found', 404, 'NOT_FOUND');
  const body = req.body;
  const data = {};
  if (body.name !== undefined) data.name = normalizeString(body.name);
  if (body.nameAr !== undefined) data.nameAr = normalizeString(body.nameAr);
  if (body.primaryMuscleId !== undefined) data.primaryMuscleId = normalizeString(body.primaryMuscleId);
  if (body.equipmentId !== undefined) data.equipmentId = normalizeString(body.equipmentId);
  if (body.category !== undefined) data.category = normalizeString(body.category);
  if (body.difficulty !== undefined) data.difficulty = normalizeString(body.difficulty);
  if (body.trainingType !== undefined) data.trainingType = normalizeString(body.trainingType);
  if (body.forceType !== undefined) data.forceType = normalizeString(body.forceType);
  if (body.mechanic !== undefined) data.mechanic = normalizeString(body.mechanic);
  if (body.grip !== undefined) data.grip = normalizeString(body.grip);
  if (body.movementPattern !== undefined) data.movementPattern = normalizeString(body.movementPattern);
  if (body.compoundIsolation !== undefined) data.compoundIsolation = normalizeString(body.compoundIsolation);
  if (body.unilateralBilateral !== undefined) data.unilateralBilateral = normalizeString(body.unilateralBilateral);
  if (body.defaultSets !== undefined) data.defaultSets = normalizeNumber(body.defaultSets);
  if (body.defaultReps !== undefined) data.defaultReps = normalizeString(body.defaultReps);
  if (body.defaultRestSeconds !== undefined) data.defaultRestSeconds = normalizeNumber(body.defaultRestSeconds);
  if (body.needsWarmup !== undefined) data.needsWarmup = normalizeBool(body.needsWarmup);
  if (body.allowBreakWeight !== undefined) data.allowBreakWeight = normalizeBool(body.allowBreakWeight);
  if (body.notes !== undefined) data.notes = normalizeString(body.notes);
  if (body.instructions !== undefined) data.instructions = normalizeString(body.instructions);
  if (body.videoUrl !== undefined) data.videoUrl = normalizeString(body.videoUrl);
  if (body.imageUrl !== undefined) data.imageUrl = normalizeString(body.imageUrl);
  if (body.aliases !== undefined) data.aliases = body.aliases;

  if (body.secondaryMuscles) {
    await prisma.exerciseSecondaryMuscle.deleteMany({ where: { exerciseId: req.params.id } });
    data.secondaryMuscles = { create: body.secondaryMuscles.map(muscleId => ({ muscleId })) };
  }

  const exercise = await prisma.exercise.update({
    where: { id: req.params.id }, data,
    include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true }
  });
  // Phase 3 — exercise catalog changed -> invalidate public exercises cache.
  await invalidateExercisesCache();
  success(res, serializeExercise(exercise), 'Exercise updated');
});

const deleteExercise = asyncHandler(async (req, res) => {
  const existing = await prisma.exercise.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError('Exercise not found', 404, 'NOT_FOUND');
  await prisma.exercise.delete({ where: { id: req.params.id } });
  // Phase 3 — exercise catalog changed -> invalidate public exercises cache.
  await invalidateExercisesCache();
  success(res, null, 'Exercise deleted');
});

const getExerciseProgress = asyncHandler(async (req, res) => {
  if (!req.traineeProfile) return res.status(403).json({ success: false, message: 'Only trainees can access exercise progress' });
  const logs = await prisma.workoutLog.findMany({
    where: { traineeId: req.traineeProfile.id, exerciseId: req.params.id },
    orderBy: { loggedAt: 'asc' }
  });
  success(res, logs.map(log => ({ date: log.loggedAt, weight: log.weightKg, reps: log.reps, sets: log.setNumber })), 'Exercise progress loaded');
});

const getExerciseFilters = asyncHandler(async (req, res) => {
  // Phase 3 — filter option aggregates are static public data (muscles +
  // equipment + distinct enum values). Cache 6h under a global public key;
  // admin writes invalidate it.
  const payload = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('exercises', 'filters'),
    async () => {
      const [muscles, equipment, difficulties, compoundTypes, forceTypes, mechanics, grips, movementPatterns, unilateralTypes] = await Promise.all([
        prisma.muscleLibrary.findMany({ orderBy: { name: 'asc' } }),
        prisma.equipment.findMany({ orderBy: { name: 'asc' } }),
        prisma.exercise.findMany({ select: { difficulty: true }, distinct: ['difficulty'], where: { difficulty: { not: null } } }),
        prisma.exercise.findMany({ select: { compoundIsolation: true }, distinct: ['compoundIsolation'], where: { compoundIsolation: { not: null } } }),
        prisma.exercise.findMany({ select: { forceType: true }, distinct: ['forceType'], where: { forceType: { not: null } } }),
        prisma.exercise.findMany({ select: { mechanic: true }, distinct: ['mechanic'], where: { mechanic: { not: null } } }),
        prisma.exercise.findMany({ select: { grip: true }, distinct: ['grip'], where: { grip: { not: null } } }),
        prisma.exercise.findMany({ select: { movementPattern: true }, distinct: ['movementPattern'], where: { movementPattern: { not: null } } }),
        prisma.exercise.findMany({ select: { unilateralBilateral: true }, distinct: ['unilateralBilateral'], where: { unilateralBilateral: { not: null } } }),
      ]);
      return {
        muscles, equipment,
        difficulties: difficulties.map(d => d.difficulty).filter(Boolean),
        compoundTypes: compoundTypes.map(d => d.compoundIsolation).filter(Boolean),
        forceTypes: forceTypes.map(d => d.forceType).filter(Boolean),
        mechanics: mechanics.map(d => d.mechanic).filter(Boolean),
        grips: grips.map(d => d.grip).filter(Boolean),
        movementPatterns: movementPatterns.map(d => d.movementPattern).filter(Boolean),
        unilateralTypes: unilateralTypes.map(d => d.unilateralBilateral).filter(Boolean),
      };
    },
    cacheService.EXERCISES_TTL
  );
  success(res, payload, 'Filters loaded');
});

const approveUserExercise = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const exercise = await prisma.exercise.findUnique({ where: { id } });
  if (!exercise) throw new AppError('Exercise not found', 404, 'NOT_FOUND');
  if (exercise.isGlobal) throw new AppError('Exercise is already global', 400, 'ALREADY_GLOBAL');
  const updated = await prisma.exercise.update({
    where: { id },
    data: { isGlobal: true, isApproved: true },
    include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true }
  });
  // Phase 3 — an exercise became GLOBAL -> the public catalog cache is stale.
  await invalidateExercisesCache();
  success(res, serializeExercise(updated), 'Exercise approved and made global');
});

// ===================== ENHANCED SEARCH =====================
const searchExercises = asyncHandler(async (req, res) => {
  const { q, muscleId, equipmentId, difficulty, exerciseType, forceType, mechanic, compoundIsolation, movementPattern, grip, unilateralBilateral, isBodyweight, hasEquipment } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { isGlobal: true };

  if (q && q.trim()) {
    const terms = expandQuery(q);
    const lowerQ = q.toLowerCase().trim();
    const normalizedQ = normalizeForSearch(q);
    
    // Build search conditions for exercises
    const searchConditions = terms.flatMap(term => [
      { name: { contains: term, mode: 'insensitive' } },
      { nameAr: { contains: term, mode: 'insensitive' } },
    ]);

    // Search by equipment (name, nameAr, synonyms, abbreviations)
    const equipmentMatches = await prisma.equipment.findMany({
      where: {
        OR: [
          { name: { contains: terms[0], mode: 'insensitive' } },
          { nameAr: { contains: terms[0], mode: 'insensitive' } },
        ],
      },
      select: { id: true }
    });

    // Search by muscle (name in Arabic and English)
    const muscleMatches = await prisma.muscleLibrary.findMany({
      where: {
        OR: [
          { name: { contains: terms[0], mode: 'insensitive' } },
        ],
      },
      select: { id: true }
    });

    where.OR = [
      ...searchConditions,
      ...(equipmentMatches.length ? [{ equipmentId: { in: equipmentMatches.map(e => e.id) } }] : []),
      ...(muscleMatches.length ? [{ primaryMuscleId: { in: muscleMatches.map(m => m.id) } }] : []),
    ];
  }

  if (muscleId) where.primaryMuscleId = muscleId;
  if (equipmentId) where.equipmentId = equipmentId;
  if (difficulty) where.difficulty = difficulty;
  if (exerciseType) where.exerciseType = exerciseType;
  if (forceType) where.forceType = forceType;
  if (mechanic) where.mechanic = mechanic;
  if (compoundIsolation) where.compoundIsolation = compoundIsolation;
  if (movementPattern) where.movementPattern = movementPattern;
  if (grip) where.grip = grip;
  if (unilateralBilateral) where.unilateralBilateral = unilateralBilateral;
  if (isBodyweight === 'true') where.equipment = { name: { contains: 'Bodyweight', mode: 'insensitive' } };
  if (hasEquipment === 'true') where.equipment = { NOT: { name: { contains: 'Bodyweight', mode: 'insensitive' } } };

  const [exercises, total] = await Promise.all([
    prisma.exercise.findMany({ where, skip, take, include: { primaryMuscle: true, secondaryMuscles: { include: { muscle: true } }, equipment: true }, orderBy: { name: 'asc' } }),
    prisma.exercise.count({ where }),
  ]);

  let results = exercises.map(serializeExercise);

  if (q && q.trim()) {
    const lowerQ = q.toLowerCase().trim();
    const normalizedQ = normalizeForSearch(q);
    results = results.filter(ex => {
      // Check aliases
      if (Array.isArray(ex.aliases) && ex.aliases.some(a => {
        const aliasLower = a.toLowerCase();
        return aliasLower.includes(lowerQ) || normalizeForSearch(aliasLower).includes(normalizedQ) || lowerQ.includes(aliasLower);
      })) return true;
      
      // Check equipment (name, nameAr, synonyms, abbreviations)
      if (ex.equipment) {
        const eqName = (ex.equipment.name || '').toLowerCase();
        const eqNameAr = (ex.equipment.nameAr || '').toLowerCase();
        const syns = Array.isArray(ex.equipment.synonyms) ? ex.equipment.synonyms : [];
        const abbrevs = Array.isArray(ex.equipment.abbreviations) ? ex.equipment.abbreviations : [];
        if (eqName.includes(lowerQ) || eqNameAr.includes(normalizedQ)) return true;
        if (syns.some(s => s.toLowerCase().includes(lowerQ) || normalizeForSearch(s).includes(normalizedQ))) return true;
        if (abbrevs.some(a => a.toLowerCase() === lowerQ)) return true;
      }
      
      // Check primary muscle (Arabic and English)
      const muscleName = (ex.primaryMuscleData?.name || '').toLowerCase();
      const muscleNameAr = (ex.primaryMuscleData?.nameAr || '').toLowerCase();
      if (muscleName.includes(lowerQ) || muscleNameAr.includes(normalizedQ)) return true;
      
      // Check secondary muscles
      if (ex.secondaryMuscles && ex.secondaryMuscles.length > 0) {
        const hasMuscleMatch = ex.secondaryMuscles.some(sm => {
          const smName = (sm.name || '').toLowerCase();
          const smNameAr = (sm.nameAr || '').toLowerCase();
          return smName.includes(lowerQ) || smNameAr.includes(normalizedQ);
        });
        if (hasMuscleMatch) return true;
      }
      
      // Check abbreviations mapping
      for (const [abbrev, fullName] of Object.entries(ABBREVIATIONS)) {
        if (lowerQ === abbrev || lowerQ === fullName.toLowerCase()) return true;
      }
      
      return (ex.name || '').toLowerCase().includes(lowerQ) || (ex.nameAr || '').toLowerCase().includes(normalizedQ);
    });
  }

  success(res, results, 'Exercises found', 200, {
    page, limit, total: results.length, pages: Math.ceil(results.length / take),
  });
});

module.exports = {
  getExercises, getExercise, createExercise, updateExercise, deleteExercise,
  getExerciseProgress, getExerciseFilters, approveUserExercise,
  searchExercises,
};