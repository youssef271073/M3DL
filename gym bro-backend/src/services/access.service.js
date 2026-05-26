const prisma = require('../config/prisma');

async function getCoachProfileForUser(userId) {
  return prisma.coachProfile.findUnique({ where: { userId } });
}

async function getTraineeProfileForUser(userId) {
  return prisma.traineeProfile.findUnique({ where: { userId } });
}

async function ensureCoachCanAccessTrainee(userId, traineeId) {
  const coachProfile = await getCoachProfileForUser(userId);
  if (!coachProfile) {
    return { ok: false, status: 404, message: 'Coach profile not found' };
  }

  const relation = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId, status: 'active' },
  });

  if (!relation) {
    return { ok: false, status: 403, message: 'Trainee not linked to this coach' };
  }

  return { ok: true, coachProfile };
}

module.exports = {
  getCoachProfileForUser,
  getTraineeProfileForUser,
  ensureCoachCanAccessTrainee,
};