const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { serializePlan } = require('../utils/serializers');
const { getTraineeProfileForUser } = require('../services/access.service');
const { normalizeString, normalizeNumber } = require('../utils/helpers');

const updateProfile = asyncHandler(async (req, res) => {
  const body = req.body;
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const updated = await prisma.traineeProfile.update({
    where: { id: traineeProfile.id },
    data: {
      age: body.age !== undefined ? normalizeNumber(body.age) : traineeProfile.age,
      heightCm: body.heightCm !== undefined ? normalizeNumber(body.heightCm) : traineeProfile.heightCm,
      weightKg: body.weightKg !== undefined ? normalizeNumber(body.weightKg) : traineeProfile.weightKg,
      goal: body.goal !== undefined ? normalizeString(body.goal) : traineeProfile.goal,
      experience: body.experience !== undefined ? normalizeString(body.experience) : traineeProfile.experience,
    },
  });

  success(res, updated, 'Profile updated');
});

const getCurrentPlan = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);

  const assignedPlan = await prisma.assignedPlan.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    include: {
      plan: {
        include: {
          exercises: { include: { exercise: true } },
        },
      },
    },
    orderBy: { assignedAt: 'desc' },
  });

  if (!assignedPlan) throw new AppError('No active plan assigned', 404, 'NOT_FOUND');

  success(res, {
    assignedPlanId: assignedPlan.id,
    plan: serializePlan(assignedPlan.plan),
  }, 'Current plan loaded');
});

module.exports = { updateProfile, getCurrentPlan };