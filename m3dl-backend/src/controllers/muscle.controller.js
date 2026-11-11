const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const { success } = require('../utils/response');
const { getTraineeProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — DB factory for the public muscle library. The projection is fully
 * public-safe (no user/gym data — primaryExercises already restricts to
 * isGlobal), so the whole library is cached under a global public key (6h).
 */
async function buildMuscleLibraryPayload() {
  const library = await prisma.muscleLibrary.findMany({
    include: {
      functions: true,
      injuries: true,
      causes: true,
      primaryExercises: {
        where: { isGlobal: true },
        include: { equipment: true }
      },
      secondaryExercises: { 
        include: { 
          exercise: {
            include: { equipment: true }
          } 
        } 
      }
    },
    orderBy: { name: 'asc' }
  });

  // Add user progress for primary exercises if trainee
  return library.map(muscle => ({
    id: muscle.id,
    name: muscle.name,
    nameAr: muscle.nameAr || muscle.name,
    shortDescription: muscle.shortDescription || '',
    mainFunction: muscle.mainFunction || '',
    bestExercises: (() => {
      try { return JSON.parse(muscle.bestExercises || '[]'); }
      catch { return []; }
    })(),
    imageUrl: muscle.imageUrl || null,
    functions: muscle.functions.map(f => ({
      id: f.id, title: f.title || '', description: f.description || '',
    })),
    injuries: muscle.injuries.map(i => ({
      id: i.id,
      name: i.name,
      nameAr: i.nameAr || i.name,
      description: i.description || '',
      descriptionAr: i.descriptionAr || i.description || '',
      whatIsIt: i.whatIsIt || null,
      whyHappens: i.whyHappens || null,
      commonMistakes: (() => {
        try { return JSON.parse(i.commonMistakes || '[]'); }
        catch { return []; }
      })(),
      preventionTips: (() => {
        try { return JSON.parse(i.preventionTips || '[]'); }
        catch { return []; }
      })(),
      injuryType: i.injuryType || 'general',
      equipment: i.equipment ? {
        id: i.equipment.id,
        name: i.equipment.name,
        nameAr: i.equipment.nameAr,
        imageUrl: i.equipment.imageUrl,
        imageName: i.equipment.imageName,
        thumbnailName: i.equipment.thumbnailName,
      } : null,
    })),
    primaryExercises: muscle.primaryExercises.map(ex => ({
      id: ex.id, name: ex.name, nameAr: ex.nameAr,
      difficulty: ex.difficulty,
      equipment: ex.equipment ? {
        id: ex.equipment.id, name: ex.equipment.name, nameAr: ex.equipment.nameAr,
        imageUrl: ex.equipment.imageUrl, imageName: ex.equipment.imageName,
      } : null,
    })),
    secondaryExercises: muscle.secondaryExercises
      .filter(se => se.exercise)
      .map(se => ({
        id: se.exercise.id, name: se.exercise.name, nameAr: se.exercise.nameAr,
        difficulty: se.exercise.difficulty,
        equipment: se.exercise.equipment ? {
          id: se.exercise.equipment.id, name: se.exercise.equipment.name,
          nameAr: se.exercise.equipment.nameAr, imageUrl: se.exercise.equipment.imageUrl,
        } : null,
      })),
  }));
}

const getLibrary = asyncHandler(async (req, res) => {
  // Phase 3 — global public cache (6h). The muscle library is read-heavy and
  // contains no per-user data; admin CRUD invalidates it via
  // cacheService.invalidatePublicCatalog('muscles'). A cache failure just
  // falls back to the DB factory — never an error.
  const result = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('muscles', 'library'),
    () => buildMuscleLibraryPayload(),
    cacheService.MUSCLES_TTL
  );

  success(res, result, 'Muscle library loaded');
});

const getDevelopment = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const traineeId = traineeProfile?.id;
  if (!traineeId) {
    return res.status(403).json({ success: false, message: 'Only trainees can access development' });
  }

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId },
    include: {
      exercise: {
        include: {
          primaryMuscle: true,
          secondaryMuscles: { include: { muscle: true } }
        }
      }
    },
    orderBy: { loggedAt: 'asc' }
  });

  const muscleData = {};
  logs.forEach(log => {
    if (!log.exercise) return;
    if (log.exercise.primaryMuscleId) {
      const muscleId = log.exercise.primaryMuscleId;
      if (!muscleData[muscleId]) {
        muscleData[muscleId] = { muscle: log.exercise.primaryMuscle, logs: [], status: 'Needs Attention' };
      }
      muscleData[muscleId].logs.push(log);
    }
  });

  const statuses = [];
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  Object.values(muscleData).forEach(data => {
    const recentLogs = data.logs.filter(l => l.loggedAt >= thirtyDaysAgo);
    const freq = recentLogs.length;
    let weightIncreased = false;
    if (recentLogs.length >= 2) {
      const firstWeight = recentLogs[0].weightKg || 0;
      const lastWeight = recentLogs[recentLogs.length - 1].weightKg || 0;
      if (lastWeight > firstWeight) weightIncreased = true;
    }
    if (freq >= 4 && weightIncreased) data.status = 'Progressing';
    else if (freq < 2) data.status = 'Weak Development';
    else data.status = 'Needs Attention';

    statuses.push({
      muscle: data.muscle,
      status: data.status,
      relatedExercises: [...new Set(data.logs.map(l => l.exercise?.name || 'Unknown'))].filter(n => n !== 'Unknown')
    });
  });

  success(res, statuses, 'Development status loaded');
});

// ===================== INJURY DETAIL =====================
const getInjuryDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const injury = await prisma.muscleInjury.findUnique({
    where: { id },
    include: { muscle: true, equipment: true }
  });

  if (!injury) {
    return res.status(404).json({ success: false, error: { message: 'Injury not found' } });
  }

  success(res, {
    id: injury.id,
    name: injury.name,
    nameAr: injury.nameAr || injury.name,
    description: injury.description || '',
    descriptionAr: injury.descriptionAr || injury.description || '',
    whatIsIt: injury.whatIsIt || null,
    whyHappens: injury.whyHappens || null,
    commonMistakes: (() => {
      try { return JSON.parse(injury.commonMistakes || '[]'); }
      catch { return []; }
    })(),
    preventionTips: (() => {
      try { return JSON.parse(injury.preventionTips || '[]'); }
      catch { return []; }
    })(),
    injuryType: injury.injuryType || 'general',
    muscle: injury.muscle ? { id: injury.muscle.id, name: injury.muscle.name, nameAr: injury.muscle.nameAr } : null,
    equipment: injury.equipment ? {
      id: injury.equipment.id, name: injury.equipment.name, nameAr: injury.equipment.nameAr,
      imageUrl: injury.equipment.imageUrl, imageName: injury.equipment.imageName,
    } : null,
  }, 'Injury detail loaded');
});

// ===================== EQUIPMENT EXERCISES FOR MUSCLE =====================
const getEquipmentExercisesForMuscle = asyncHandler(async (req, res) => {
  const { id } = req.params; // equipment id
  const { muscleId } = req.query;

  const where = { equipmentId: id, isGlobal: true };
  if (muscleId) where.primaryMuscleId = muscleId;

  const exercises = await prisma.exercise.findMany({
    where,
    include: {
      primaryMuscle: true,
      equipment: true,
    },
    orderBy: { name: 'asc' }
  });

  success(res, exercises.map(ex => ({
    id: ex.id, name: ex.name, nameAr: ex.nameAr,
    difficulty: ex.difficulty, instructions: ex.instructions,
    defaultSets: ex.defaultSets, defaultReps: ex.defaultReps, defaultRestSeconds: ex.defaultRestSeconds,
    muscle: ex.primaryMuscle ? { id: ex.primaryMuscle.id, name: ex.primaryMuscle.name, nameAr: ex.primaryMuscle.nameAr } : null,
    equipment: ex.equipment ? {
      id: ex.equipment.id, name: ex.equipment.name, nameAr: ex.equipment.nameAr,
      imageUrl: ex.equipment.imageUrl, imageName: ex.equipment.imageName,
    } : null,
  })), 'Equipment exercises for muscle loaded');
});

// ===================== EXERCISE PROGRESS =====================
const getExerciseProgress = asyncHandler(async (req, res) => {
  if (!req.traineeProfile) {
    return res.status(403).json({ success: false, message: 'Only trainees can access exercise progress' });
  }

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId: req.traineeProfile.id, exerciseId: req.params.id },
    orderBy: { loggedAt: 'asc' }
  });

  if (logs.length === 0) {
    return success(res, null, 'No progress data');
  }

  const bestWeight = Math.max(...logs.filter(l => l.weightKg).map(l => l.weightKg));
  const currentWeight = logs[logs.length - 1]?.weightKg || null;
  const dates = [...new Set(logs.map(l => l.loggedAt.toISOString().split('T')[0]))];
  const timesPlayed = dates.length;
  const lastPlayed = logs[logs.length - 1]?.loggedAt;

  success(res, {
    currentWeight,
    bestWeight,
    timesPlayed,
    lastPlayed,
    timeline: logs.map(l => ({
      date: l.loggedAt,
      weight: l.weightKg,
      reps: l.reps,
      sets: l.setNumber
    }))
  }, 'Exercise progress loaded');
});

module.exports = {
  getLibrary,
  getDevelopment,
  getInjuryDetail,
  getEquipmentExercisesForMuscle,
  getExerciseProgress,
};