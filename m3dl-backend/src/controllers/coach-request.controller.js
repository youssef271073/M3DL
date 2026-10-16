const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser, getCoachProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');

const createRequest = asyncHandler(async (req, res) => {
  const { coachId, exerciseId, requestType, notes } = req.body;
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const traineeId = traineeProfile?.id;

  if (!traineeId) throw new AppError('Only trainees can request coaches', 403, 'ACCESS_DENIED');

  // Check for existing pending request (prevent duplicates)
  const pendingRequest = await prisma.coachRequest.findFirst({
    where: { traineeId, status: 'pending' }
  });
  if (pendingRequest) {
    throw new AppError('You already have a pending request', 400, 'DUPLICATE_REQUEST');
  }

  // "طلب تعديل الخطة" — a coached trainee asks the CURRENT coach to adjust the
  // plan. Routed to the active coach directly (no coachId from the client).
  if (requestType === 'plan_edit') {
    const activeRelation = await prisma.coachTrainee.findFirst({
      where: { traineeId, status: 'active' },
      include: { coach: { select: { id: true, userId: true } } },
    });
    if (!activeRelation) {
      throw new AppError('No active coach to receive this request', 400, 'NO_COACH');
    }

    const planEditReq = await prisma.coachRequest.create({
      data: {
        traineeId,
        coachId: activeRelation.coach.id,
        requestType: 'plan_edit',
        notes: notes || 'طلب تعديل الخطة',
        status: 'pending',
      },
    });

    try {
      await prisma.systemMessage.create({
        data: {
          userId: activeRelation.coach.userId,
          message: '📝 طلب تعديل خطة من متدرب',
          type: 'plan_edit_request',
          icon: '📝',
        },
      });
    } catch (msgErr) {
      console.error('[coach-request] plan_edit notify failed:', msgErr.message);
    }

    try {
      const links = await prisma.gymTrainee.findMany({ where: { traineeId }, select: { gymId: true } });
      await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
    } catch (cacheErr) {
      console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
    }

    return success(res, planEditReq, 'Request created', 201);
  }

  // Check if sending to current coach
  const activeRelation = await prisma.coachTrainee.findFirst({
    where: { traineeId, status: 'active' },
    include: { coach: { select: { userId: true } } }
  });
  if (activeRelation && activeRelation.coach.userId === coachId) {
    throw new AppError('This is already your current coach', 400, 'SAME_COACH');
  }

  const coachReq = await prisma.coachRequest.create({
    data: {
      traineeId,
      coachId,
      exerciseId,
      requestType: requestType || (activeRelation ? 'change' : 'coach'),
      notes: activeRelation ? `Change request from current coach` : notes,
      status: 'pending'
    }
  });

  // Phase 3 — a pending coach request changes the owner dashboard V2
  // pendingCoachRequests KPI. Invalidate the trainee's gym dashboard V2 AFTER
  // the DB commit (never throws).
  try {
    const links = await prisma.gymTrainee.findMany({ where: { traineeId }, select: { gymId: true } });
    await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
  }

  success(res, coachReq, 'Request created', 201);
});

const getMyRequests = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const traineeId = traineeProfile?.id;
  const { page, limit } = req.query;
  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;

  const [requests, total] = await Promise.all([
    prisma.coachRequest.findMany({
      where: { traineeId },
      skip,
      take,
      include: { coach: { include: { user: true } }, exercise: true },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.coachRequest.count({ where: { traineeId } }),
  ]);
  success(res, requests, 'Requests loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
});

const getCoachRequests = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  const coachId = coachProfile?.id;
  const { page, limit } = req.query;
  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;

  const [requests, total] = await Promise.all([
    prisma.coachRequest.findMany({
      where: { coachId },
      skip,
      take,
      include: { trainee: { include: { user: true } }, exercise: true },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.coachRequest.count({ where: { coachId } }),
  ]);
  success(res, requests, 'Requests loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
});

const approveRequest = asyncHandler(async (req, res) => {
  const reqId = req.params.id;
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const coachReq = await prisma.coachRequest.findUnique({
    where: { id: reqId },
    include: { trainee: { select: { userId: true, id: true } } }
  });

  if (!coachReq) throw new AppError('Request not found', 404, 'NOT_FOUND');
  if (coachReq.coachId !== coachProfile.id) {
    throw new AppError('This request was not sent to you', 403, 'ACCESS_DENIED');
  }
  if (coachReq.status !== 'pending') {
    throw new AppError('Request already processed', 400, 'ALREADY_PROCESSED');
  }

  // "طلب تعديل الخطة" — approving only acknowledges the request (the coach
  // updates the plan through the chat/planning flow); no relation changes.
  if (coachReq.requestType === 'plan_edit') {
    const updated = await prisma.coachRequest.update({
      where: { id: reqId },
      data: { status: 'approved' },
    });

    await prisma.systemMessage.create({
      data: {
        userId: coachReq.trainee.userId,
        message: '✅ المدرب قبل طلب تعديل الخطة',
        type: 'plan_edit_approved',
        icon: '✅',
      },
    });

    try {
      const links = await prisma.gymTrainee.findMany({ where: { traineeId: coachReq.traineeId }, select: { gymId: true } });
      await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
    } catch (cacheErr) {
      console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
    }

    return success(res, updated, 'Request approved');
  }

  // If this is a change request, close old active relation
  let oldCoachUserId = null;
  if (coachReq.requestType === 'change') {
    const oldRelation = await prisma.coachTrainee.findFirst({
      where: { traineeId: coachReq.traineeId, status: 'active' },
      include: { coach: { select: { userId: true } } }
    });

    if (oldRelation) {
      oldCoachUserId = oldRelation.coach.userId;
      // Close old relation with reason (+ frozen snapshot for سابه view)
      const changedSnapshot = await require('../utils/traineeSnapshot')
        .buildTraineeSnapshot(coachReq.traineeId);
      await prisma.coachTrainee.update({
        where: { id: oldRelation.id },
        data: { 
          status: 'inactive',
          endedReason: 'trainee_changed_coach',
          endedAt: new Date(),
          traineeSnapshot: changedSnapshot,
          exitFeedbackCategory: coachReq.notes?.includes('exit_feedback:') 
            ? coachReq.notes.split('exit_feedback:')[1]?.split('|')[0]?.trim() 
            : null,
          exitFeedbackText: coachReq.notes?.includes('exit_feedback:')
            ? coachReq.notes.split('exit_feedback:')[1]?.split('|')[1]?.trim()
            : null
        }
      });

      // Notify old coach
      await prisma.systemMessage.create({
        data: {
          userId: oldRelation.coach.userId,
          message: `📋 متدرب انتقل إلى مدرب آخر`,
          type: 'coach_change',
          icon: '📋',
        }
      });
    }
  }

  // Create new active relation
  await prisma.coachTrainee.upsert({
    where: {
      coachId_traineeId: {
        coachId: coachProfile.id,
        traineeId: coachReq.traineeId,
      }
    },
    update: { status: 'active' },
    create: {
      coachId: coachProfile.id,
      traineeId: coachReq.traineeId,
      status: 'active',
    }
  });

  // Approve the request
  const updated = await prisma.coachRequest.update({
    where: { id: reqId },
    data: { status: 'approved' }
  });

  // Notify trainee
  await prisma.systemMessage.create({
    data: {
      userId: coachReq.trainee.userId,
      message: `✅ تم قبول طلبك — المدرب الجديد جاهز`,
      type: 'coach_approved',
      icon: '✅',
    }
  });

  // Phase 2 — trainee (re)assigned -> coach dashboards invalidated
  try {
    // New coach's dashboard + leaderboard scope changed (membership)
    await cacheService.invalidateCoachDashboardByCoachId(coachProfile.id);
    await cacheService.invalidateLeaderboard('coach', coachProfile.id);
    // Old coach (change request) — relation is now inactive, invalidate explicitly
    if (oldCoachUserId) {
      const oldProfile = await prisma.coachProfile.findUnique({
        where: { userId: oldCoachUserId },
        select: { id: true },
      });
      if (oldProfile) {
        await cacheService.invalidateCoachDashboardByCoachId(oldProfile.id);
        await cacheService.invalidateLeaderboard('coach', oldProfile.id);
      }
    }
  } catch (cacheErr) {
    console.error('[Phase 2] coach dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — request no longer pending -> the owner dashboard V2 KPI changed.
  try {
    const links = await prisma.gymTrainee.findMany({ where: { traineeId: coachReq.traineeId }, select: { gymId: true } });
    await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Request approved');
});

const rejectRequest = asyncHandler(async (req, res) => {
  const reqId = req.params.id;
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const coachReq = await prisma.coachRequest.findUnique({
    where: { id: reqId },
    include: { trainee: { select: { userId: true } } }
  });

  if (!coachReq) throw new AppError('Request not found', 404, 'NOT_FOUND');
  if (coachReq.coachId !== coachProfile.id) {
    throw new AppError('This request was not sent to you', 403, 'ACCESS_DENIED');
  }
  if (coachReq.status !== 'pending') {
    throw new AppError('Request already processed', 400, 'ALREADY_PROCESSED');
  }

  const updated = await prisma.coachRequest.update({
    where: { id: reqId },
    data: { status: 'rejected' }
  });

  // Notify trainee
  await prisma.systemMessage.create({
    data: {
      userId: coachReq.trainee.userId,
      message: coachReq.requestType === 'plan_edit' ? `✕ تم رفض طلب تعديل الخطة` : `✕ تم رفض طلب الانضمام`,
      type: coachReq.requestType === 'plan_edit' ? 'plan_edit_rejected' : 'coach_rejected',
      icon: '✕',
    }
  });

  // Phase 3 — request no longer pending -> the owner dashboard V2 KPI changed.
  try {
    const links = await prisma.gymTrainee.findMany({ where: { traineeId: coachReq.traineeId }, select: { gymId: true } });
    await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Request rejected');
});

const cancelRequest = asyncHandler(async (req, res) => {
  const reqId = req.params.id;
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const coachReq = await prisma.coachRequest.findUnique({
    where: { id: reqId },
  });

  if (!coachReq) throw new AppError('Request not found', 404, 'NOT_FOUND');
  if (coachReq.traineeId !== traineeProfile.id) {
    throw new AppError('You can only cancel your own requests', 403, 'ACCESS_DENIED');
  }
  if (coachReq.status !== 'pending') {
    throw new AppError('Can only cancel pending requests', 400, 'INVALID_STATUS');
  }

  const updated = await prisma.coachRequest.update({
    where: { id: reqId },
    data: { status: 'cancelled' }
  });

  // Phase 3 — request no longer pending -> the owner dashboard V2 KPI changed.
  try {
    const links = await prisma.gymTrainee.findMany({ where: { traineeId: coachReq.traineeId }, select: { gymId: true } });
    await Promise.all(links.map((l) => cacheService.invalidateDashboardV2ForGym(l.gymId)));
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Request cancelled');
});

module.exports = { createRequest, getMyRequests, getCoachRequests, approveRequest, rejectRequest, cancelRequest };