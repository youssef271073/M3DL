const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

const getDashboard = asyncHandler(async (req, res) => {
  const [usersCount, coachesCount, traineesCount, exercisesCount, plansCount, activeSubscriptions, pendingPayments] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'coach' } }),
    prisma.user.count({ where: { role: 'trainee' } }),
    prisma.exercise.count(),
    prisma.plan.count(),
    prisma.subscription.count({ where: { isActive: true } }),
    prisma.paymentRequest.count({ where: { status: 'pending' } }),
  ]);

  success(res, {
    stats: {
      usersCount,
      coachesCount,
      traineesCount,
      exercisesCount,
      plansCount,
      activeSubscriptions,
      pendingPayments,
    },
  }, 'Owner dashboard loaded');
});

const getUsers = asyncHandler(async (req, res) => {
  const { role } = req.query;
  const where = {};
  if (role) where.role = role;

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      lastLoginAt: true,
      createdAt: true,
      coachProfile: {
        select: { id: true, createdAt: true },
      },
      traineeProfile: {
        select: { id: true, age: true, weightKg: true, goal: true },
      },
    },
  });

  success(res, users, 'Users loaded');
});

const getUserDetails = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      coachProfile: {
        include: {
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
      traineeProfile: {
        include: {
          coachRelations: {
            where: { status: 'active' },
            include: {
              coach: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { package: true },
          },
          assignedPlans: {
            where: { isActive: true },
            include: { plan: true },
          },
        },
      },
    },
  });

  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  success(res, user, 'User details loaded');
});

const getPendingPayments = asyncHandler(async (req, res) => {
  const requests = await prisma.paymentRequest.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      package: true,
    },
  });

  success(res, requests, 'Pending payments loaded');
});

module.exports = { getDashboard, getUsers, getUserDetails, getPendingPayments };