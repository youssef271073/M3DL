const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser, getCoachProfileForUser } = require('../utils/access');

const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const normalizeString = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s || null;
};

const createWorkoutLog = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  const body = req.body;

  const log = await prisma.workoutLog.create({
    data: {
      traineeId: traineeProfile.id,
      exerciseId: normalizeString(body.exerciseId),
      planId: normalizeString(body.planId) || null,
      dayNumber: normalizeNumber(body.dayNumber),
      setNumber: normalizeNumber(body.setNumber) || 1,
      weightKg: normalizeNumber(body.weightKg),
      reps: normalizeNumber(body.reps),
      note: normalizeString(body.note),
    },
    include: { exercise: true },
  });

  success(res, {
    id: log.id,
    exerciseId: log.exerciseId,
    exerciseName: log.exercise?.name,
    setNumber: log.setNumber,
    weightKg: log.weightKg,
    reps: log.reps,
    note: log.note,
    loggedAt: log.loggedAt,
  }, 'Workout log created', 201);
});

const getMyLogs = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId: traineeProfile.id },
    orderBy: { loggedAt: 'desc' },
    include: { exercise: true },
  });

  success(res, logs.map((log) => ({
    id: log.id,
    exerciseId: log.exerciseId,
    exerciseName: log.exercise?.name,
    muscle: log.exercise?.muscle,
    setNumber: log.setNumber,
    weightKg: log.weightKg,
    reps: log.reps,
    note: log.note,
    loggedAt: log.loggedAt,
  })), 'Workout logs loaded');
});

const getTraineeLogs = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;

  // Authorization: only the trainee themselves, their coach, owner, or super_owner
  let hasAccess = false;

  if (req.user.role === 'trainee') {
    const traineeProfile = await getTraineeProfileForUser(req.user.id);
    if (traineeProfile && traineeProfile.id === traineeId) {
      hasAccess = true;
    }
  } else if (req.user.role === 'coach') {
    const coachProfile = await getCoachProfileForUser(req.user.id);
    if (coachProfile) {
      const link = await prisma.coachTrainee.findFirst({
        where: {
          coachId: coachProfile.id,
          traineeId: traineeId,
          status: 'active',
        },
      });
      if (link) hasAccess = true;
    }
  } else if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    hasAccess = true;
  }

  if (!hasAccess) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  const logs = await prisma.workoutLog.findMany({
    where: { traineeId },
    orderBy: { loggedAt: 'desc' },
    include: { exercise: true },
  });

  success(res, logs.map((log) => ({
    id: log.id,
    exerciseId: log.exerciseId,
    exerciseName: log.exercise?.name,
    muscle: log.exercise?.muscle,
    setNumber: log.setNumber,
    weightKg: log.weightKg,
    reps: log.reps,
    note: log.note,
    loggedAt: log.loggedAt,
  })), 'Trainee logs loaded');
});

module.exports = { createWorkoutLog, getMyLogs, getTraineeLogs };