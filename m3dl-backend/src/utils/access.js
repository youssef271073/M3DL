const prisma = require('../config/prisma');

// Get coach profile for user
// HIGH-3: Use findUnique (userId is unique) instead of findFirst to prevent wrong-profile bugs
const getCoachProfileForUser = async (userId) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
  return coachProfile;
};

// Get trainee profile for user
// HIGH-3: Use findUnique (userId is unique) instead of findFirst to prevent wrong-profile bugs
const getTraineeProfileForUser = async (userId) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
  return traineeProfile;
};

// Check if trainee has active subscription
// Fix #6: validate BOTH isActive === true AND endsAt > now — never rely on the
// flag alone, always cross-check the timestamp so stale flags cannot grant access.
const traineeHasActiveSubscription = async (traineeId) => {
  const now = new Date();
  const activeSubscription = await prisma.subscription.findFirst({
    where: {
      traineeId,
      isActive: true,
      endsAt: { gt: now },
    },
  });
  return !!activeSubscription;
};

// Check if coach can access trainee
const ensureCoachCanAccessTrainee = async (coachId, traineeId) => {
  const relation = await prisma.coachTrainee.findFirst({
    where: {
      coachId,
      traineeId,
      status: 'active',
    },
  });
  return !!relation;
};

// Get coach profile with trainees
// HIGH-3: Use findUnique (userId is unique) instead of findFirst
const getCoachProfileWithTrainees = async (userId) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
      coachRelations: {
        where: { status: 'active' },
        include: {
          trainee: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
              subscriptions: {
                where: { isActive: true },
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
          },
        },
      },
    },
  });
  return coachProfile;
};

/**
 * Wraps ensureCoachCanAccessTrainee return in { ok, status, message } format
 * to match the signature used by diet.controller.js and others from access.service.js
 */
const ensureCoachCanAccessTraineeWithDetails = async (userId, traineeId) => {
  const coachProfile = await getCoachProfileForUser(userId);
  if (!coachProfile) {
    return { ok: false, status: 404, message: 'Coach profile not found' };
  }

  const hasAccess = await ensureCoachCanAccessTrainee(coachProfile.id, traineeId);
  if (!hasAccess) {
    return { ok: false, status: 403, message: 'Trainee not linked to this coach' };
  }

  return { ok: true, coachProfile };
};

// Alias for backward compatibility with access.service.js consumers
const coachCanAccessTrainee = ensureCoachCanAccessTraineeWithDetails;

module.exports = {
  getCoachProfileForUser,
  getTraineeProfileForUser,
  traineeHasActiveSubscription,
  ensureCoachCanAccessTrainee,
  ensureCoachCanAccessTraineeWithDetails,
  coachCanAccessTrainee,
  getCoachProfileWithTrainees,
};

