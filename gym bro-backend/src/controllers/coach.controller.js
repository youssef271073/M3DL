const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getCoachProfileForUser, ensureCoachCanAccessTrainee } = require('../utils/access');

const linkTrainee = asyncHandler(async (req, res) => {
  const { traineeId } = req.body;
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const trainee = await prisma.traineeProfile.findUnique({
    where: { id: traineeId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  if (!trainee) throw new AppError('Trainee not found', 404, 'NOT_FOUND');

  const relation = await prisma.coachTrainee.upsert({
    where: {
      coachId_traineeId: {
        coachId: coachProfile.id,
        traineeId: trainee.id,
      },
    },
    update: { status: 'active' },
    create: {
      coachId: coachProfile.id,
      traineeId: trainee.id,
      status: 'active',
    },
  });

  success(res, relation, 'Trainee linked', 201);
});

const getMyTrainees = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const relations = await prisma.coachTrainee.findMany({
    where: {
      coachId: coachProfile.id,
      status: 'active',
    },
    include: {
      trainee: {
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  success(res, relations.map((item) => ({
    relationId: item.id,
    traineeId: item.trainee.id,
    userId: item.trainee.user.id,
    name: item.trainee.user.name,
    age: item.trainee.age,
    heightCm: item.trainee.heightCm,
    weightKg: item.trainee.weightKg,
    goal: item.trainee.goal,
    experience: item.trainee.experience,
    linkedAt: item.createdAt,
  })), 'Trainees loaded');
});

const getDashboard = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);

  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const traineeRelations = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfile.id, status: 'active' },
    select: { traineeId: true },
  });

  const traineeIds = traineeRelations.map((item) => item.traineeId);

  const [traineesCount, plansCount, activePlans, logsCount] = await Promise.all([
    prisma.coachTrainee.count({ where: { coachId: coachProfile.id, status: 'active' } }),
    prisma.plan.count({ where: { createdById: req.user.id } }),
    prisma.assignedPlan.count({ where: { isActive: true, traineeId: { in: traineeIds } } }),
    prisma.workoutLog.count({ where: { traineeId: { in: traineeIds } } }),
  ]);

  success(res, {
    stats: { traineesCount, plansCount, activePlans, logsCount },
  }, 'Dashboard loaded');
});

module.exports = { linkTrainee, getMyTrainees, getDashboard };