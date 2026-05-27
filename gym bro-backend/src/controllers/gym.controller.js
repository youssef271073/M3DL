const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { normalizeString } = require('../utils/helpers');

// ================= CREATE GYM =================

const createGym = asyncHandler(async (req, res) => {
  const { name, code, address, phone } = req.body;

  const existing = await prisma.gym.findUnique({
    where: { code: normalizeString(code) },
  });

  if (existing) {
    throw new AppError('Gym code already exists', 409, 'CODE_EXISTS');
  }

  const gym = await prisma.gym.create({
    data: {
      name: normalizeString(name),
      code: normalizeString(code),
      address: normalizeString(address),
      phone: normalizeString(phone),
      ownerId: req.user.id,
      isActive: true,
    },
  });

  success(res, gym, 'Gym created', 201);
});

const getActiveGyms = asyncHandler(async (req, res) => {
  const where = { isActive: true };

  const gyms = await prisma.gym.findMany({
    where,
    select: {
      id: true,
      name: true,
      code: true,
      address: true,
      phone: true,
      isActive: true,
    },
    orderBy: { name: 'asc' },
  });

  success(res, gyms, 'Gyms loaded');
});

const getCoachesByGym = asyncHandler(async (req, res) => {
  const { gymId } = req.query;

  if (!gymId) {
    throw new AppError('gymId is required', 400, 'VALIDATION_ERROR');
  }

  const links = await prisma.gymCoach.findMany({
    where: { gymId: String(gymId) },
    include: {
      coach: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  const coaches = links.map((link) => ({
    id: link.coach.id,
    userId: link.coach.userId,
    name: link.coach.user.name,
    email: link.coach.user.email,
  }));

  success(res, coaches, 'Coaches loaded');
});

// ================= GET GYMS =================

const getMyGyms = asyncHandler(async (req, res) => {
  const where = {};
  
  if (req.user.role === 'owner' || req.user.role === 'super_owner') {
    where.ownerId = req.user.id;
  }
  
  const gyms = await prisma.gym.findMany({
    where,
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: {
        select: { coaches: true, trainees: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  
  success(res, gyms, 'Gyms loaded');
});

const getGymByCode = asyncHandler(async (req, res) => {
  const { code } = req.params;

  const gym = await prisma.gym.findFirst({
    where: { code: normalizeString(code), isActive: true },
    include: {
      owner: { select: { id: true, name: true } },
      coaches: {
        include: {
          coach: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
      _count: {
        select: { coaches: true, trainees: true },
      },
    },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  success(res, gym, 'Gym loaded');
});

// ================= UPDATE GYM =================

const updateGym = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  // Only owner of this gym or super_owner
  if (gym.ownerId !== req.user.id && req.user.role !== 'super_owner') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  const updated = await prisma.gym.update({
    where: { id },
    data: {
      name: body.name !== undefined ? normalizeString(body.name) : gym.name,
      address: body.address !== undefined ? normalizeString(body.address) : gym.address,
      phone: body.phone !== undefined ? normalizeString(body.phone) : gym.phone,
      isActive: body.isActive !== undefined ? body.isActive : gym.isActive,
    },
  });
  
  success(res, updated, 'Gym updated');
});

// ================= COACH GYM LINK =================

const linkCoachToGym = asyncHandler(async (req, res) => {
  const { gymId, coachId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  // Check ownership
  if (gym.ownerId !== req.user.id && req.user.role !== 'super_owner') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  const coach = await prisma.coachProfile.findUnique({
    where: { id: coachId },
    include: { user: true },
  });
  
  if (!coach) {
    throw new AppError('Coach not found', 404, 'NOT_FOUND');
  }
  
  // Check if coach is already linked
  const existing = await prisma.gymCoach.findUnique({
    where: {
      gymId_coachId: { gymId, coachId },
    },
  });
  
  if (existing) {
    throw new AppError('Coach already linked to this gym', 409, 'ALREADY_LINKED');
  }
  
  const link = await prisma.gymCoach.create({
    data: {
      gymId,
      coachId,
    },
    include: {
      coach: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  success(res, link, 'Coach linked to gym', 201);
});

const unlinkCoachFromGym = asyncHandler(async (req, res) => {
  const { gymId, coachId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  if (gym.ownerId !== req.user.id && req.user.role !== 'super_owner') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  await prisma.gymCoach.delete({
    where: {
      gymId_coachId: { gymId, coachId },
    },
  });
  
  success(res, null, 'Coach unlinked from gym');
});

// ================= TRAINEE GYM LINK =================

const linkTraineeToGym = asyncHandler(async (req, res) => {
  const { gymId, traineeId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  const trainee = await prisma.traineeProfile.findUnique({
    where: { id: traineeId },
    include: { user: true },
  });
  
  if (!trainee) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }
  
  const existing = await prisma.gymTrainee.findUnique({
    where: {
      gymId_traineeId: { gymId, traineeId },
    },
  });
  
  if (existing) {
    throw new AppError('Trainee already linked to this gym', 409, 'ALREADY_LINKED');
  }
  
  const link = await prisma.gymTrainee.create({
    data: {
      gymId,
      traineeId,
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  
  success(res, link, 'Trainee linked to gym', 201);
});

// ================= GET GYM DETAILS (OWNER) =================

const getGymDetails = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const gym = await prisma.gym.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      coaches: {
        include: {
          coach: {
            include: {
              user: { select: { id: true, name: true, email: true } },
              coachRelations: {
                where: { status: 'active' },
                include: {
                  trainee: {
                    include: { user: { select: { id: true, name: true, email: true } } },
                  },
                },
              },
            },
          },
        },
      },
      trainees: {
        include: {
          trainee: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
    },
  });
  
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }
  
  // Owner can only see his gym
  if (gym.ownerId !== req.user.id && req.user.role !== 'super_owner') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  success(res, gym, 'Gym details loaded');
});

// ================= GET VOLUNTEER COACHES =================

const getVolunteerCoaches = asyncHandler(async (req, res) => {
  const coaches = await prisma.coachProfile.findMany({
    where: {
      gymLinks: { none: {} },
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      _count: {
        select: { coachRelations: true },
      },
    },
  });

  success(res, coaches, 'Volunteer coaches loaded');
});

module.exports = {
  createGym,
  getActiveGyms,
  getCoachesByGym,
  getMyGyms,
  getGymByCode,
  updateGym,
  linkCoachToGym,
  unlinkCoachFromGym,
  linkTraineeToGym,
  getGymDetails,
  getVolunteerCoaches,
};