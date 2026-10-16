const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser } = require('../utils/access');
const { buildTraineeSnapshot } = require('../utils/traineeSnapshot');
const cacheService = require('../services/cache.service');

const endCoachRelationship = asyncHandler(async (req, res) => {
  const { exitCategory, exitText } = req.body;
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee not found', 404);

  const activeRelation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: { coach: { select: { userId: true } } }
  });

  if (!activeRelation) throw new AppError('No active coach relationship', 404);

  const relationSnapshot = await buildTraineeSnapshot(traineeProfile.id);

  await prisma.coachTrainee.update({
    where: { id: activeRelation.id },
    data: {
      status: 'inactive',
      endedReason: 'subscription_expired',
      endedAt: new Date(),
      exitFeedbackCategory: exitCategory || null,
      exitFeedbackText: exitText || null,
      traineeSnapshot: relationSnapshot,
    }
  });

  // Phase 2 — trainee unassigned -> coach dashboard + leaderboard invalidated
  try {
    const relation = await prisma.coachProfile.findUnique({
      where: { userId: activeRelation.coach.userId },
      select: { id: true },
    });
    if (relation) {
      await cacheService.invalidateCoachDashboardByCoachId(relation.id);
      // The coach's leaderboard scope no longer contains this trainee.
      await cacheService.invalidateLeaderboard('coach', relation.id);
    }
    // The trainee's other scopes (gym memberships) may also reflect a changed view.
    await cacheService.invalidateLeaderboardForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  // Notify old coach
  await prisma.systemMessage.create({
    data: {
      userId: activeRelation.coach.userId,
      message: `📋 متدرب أنهى العلاقة بسبب: ${exitCategory || 'انتهاء الاشتراك'}`,
      type: 'coach_ended',
      icon: '📋',
    }
  });

  success(res, { message: 'Coach relationship ended' }, 'Coach relationship ended');
});

module.exports = { endCoachRelationship };