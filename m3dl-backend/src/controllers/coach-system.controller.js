const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

// ===================== MY COACH (Trainee side) =====================

const getMyCoach = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!traineeProfile) throw new AppError('Trainee not found', 404);

  // Check active coach relation
  const activeRelation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: {
      coach: {
        include: {
          user: { select: { id: true, name: true, avatarUrl: true, email: true } },
        },
      },
    },
  });

  // Check pending request
  const pendingRequest = await prisma.coachRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
  });

  // Check rejected requests
  const rejectedRequests = await prisma.coachRequest.findMany({
    where: { traineeId: traineeProfile.id, status: 'rejected' },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  // Check cancelled
  const cancelledRequests = await prisma.coachRequest.findMany({
    where: { traineeId: traineeProfile.id, status: 'cancelled' },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  // Past coach relations
  const pastRelations = await prisma.coachTrainee.findMany({
    where: { traineeId: traineeProfile.id, status: { not: 'active' } },
    include: {
      coach: { include: { user: { select: { id: true, name: true } } } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 10,
  });

  let state = 'none';
  let coach = null;
  if (activeRelation) { state = 'active'; coach = activeRelation.coach; }
  else if (pendingRequest) state = 'pending';
  else if (rejectedRequests.length > 0) state = 'rejected';

  success(res, {
    state,
    coach: coach ? {
      id: coach.user.id,
      name: coach.user.name,
      avatarUrl: coach.user.avatarUrl,
      email: coach.user.email,
      specialization: coach.specialization,
      verifiedCoach: coach.verifiedCoach,
      linkedGyms: coach.gymLinks?.map(gl => gl.gym?.name).filter(Boolean) || [],
    } : null,
    pendingRequest: pendingRequest ? {
      id: pendingRequest.id,
      coachId: pendingRequest.coachId,
      coachName: pendingRequest.coach?.user?.name || '',
      createdAt: pendingRequest.createdAt,
    } : null,
    rejectedRequests: rejectedRequests.map(r => ({
      id: r.id,
      coachId: r.coachId,
      coachName: r.coach?.user?.name || '',
      createdAt: r.createdAt,
    })),
    cancelledRequests: cancelledRequests.map(r => ({ id: r.id, createdAt: r.createdAt })),
    pastCoaches: pastRelations.map(r => ({
      id: r.coach.user.id,
      name: r.coach.user.name,
      status: r.status,
      endedAt: r.updatedAt,
    })),
  }, 'Coach status loaded');
});

// ===================== COACH INBOX (Coach side) =====================

const getCoachInbox = asyncHandler(async (req, res) => {
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!coachProfile) throw new AppError('Coach not found', 404);

  const { status, page, limit } = req.query;
  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;

  const where = { coachId: coachProfile.id };
  if (status) where.status = status;

  const [requests, total] = await Promise.all([
    prisma.coachRequest.findMany({
      where,
      skip,
      take,
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true, avatarUrl: true, phone: true } },
          },
        },
        exercise: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.coachRequest.count({ where }),
  ]);

  success(res, requests.map(r => ({
    id: r.id,
    traineeId: r.trainee.id,
    userId: r.trainee.user.id,
    name: r.trainee.user.name,
    avatarUrl: r.trainee.user.avatarUrl,
    phone: r.trainee.user.phone,
    requestType: r.requestType,
    status: r.status,
    notes: r.notes,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    exerciseName: r.exercise?.name || null,
  })), 'Inbox loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
});

// ===================== PRIVATE NOTES (System Chat) =====================

const sendPrivateNote = asyncHandler(async (req, res) => {
  const { traineeUserId, message } = req.body;
  if (!traineeUserId || !message) throw new AppError('traineeUserId and message are required', 400);

  // Verify coach can access this trainee
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!coachProfile) throw new AppError('Coach not found', 404);

  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee not found', 404);

  const relation = await prisma.coachTrainee.findFirst({
    where: { coachId: coachProfile.id, traineeId: traineeProfile.id, status: 'active' },
  });
  if (!relation) throw new AppError('Trainee not linked to you', 403);

  // Create system message to trainee
  const sysMsg = await prisma.systemMessage.create({
    data: {
      userId: traineeUserId,
      message: `📝 ملاحظة من مدربك: ${message}`,
      type: 'coach_note',
      icon: '📝',
      action: null,
    },
  });

  success(res, sysMsg, 'Private note sent', 201);
});

const getPrivateNotes = asyncHandler(async (req, res) => {
  const { traineeUserId } = req.params;

  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: req.user.id },
  });
  if (!coachProfile) throw new AppError('Coach not found', 404);

  const notes = await prisma.systemMessage.findMany({
    where: { userId: traineeUserId, type: 'coach_note' },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  success(res, notes, 'Private notes loaded');
});

// When trainee views their private notes
const getMyPrivateNotes = asyncHandler(async (req, res) => {
  const notes = await prisma.systemMessage.findMany({
    where: { userId: req.user.id, type: 'coach_note' },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  success(res, notes, 'Private notes loaded');
});

// ===================== BADGE COUNTS =====================

const getUnifiedBadgeCounts = asyncHandler(async (req, res) => {
  const counts = {};

  // System messages (unread)
  counts.systemUnread = await prisma.systemMessage.count({
    where: { userId: req.user.id, isRead: false },
  });

  if (req.user.role === 'coach') {
    const coachProfile = await prisma.coachProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (coachProfile) {
      // Pending requests
      counts.pendingRequests = await prisma.coachRequest.count({
        where: { coachId: coachProfile.id, status: 'pending' },
      });

      // Unread chats from trainees
      const traineeRelations = await prisma.coachTrainee.findMany({
        where: { coachId: coachProfile.id, status: 'active' },
        select: { trainee: { select: { userId: true } } },
      });
      const traineeUserIds = traineeRelations.map(r => r.trainee.userId);
      if (traineeUserIds.length > 0) {
        counts.unreadChats = await prisma.chatMessage.count({
          where: {
            senderId: { in: traineeUserIds },
            receiverId: req.user.id,
            isRead: false,
          },
        });
      } else {
        counts.unreadChats = 0;
      }
    }
  }

  if (req.user.role === 'trainee') {
    // Unread messages from coach
    const coachRelation = await prisma.coachTrainee.findFirst({
      where: { trainee: { userId: req.user.id }, status: 'active' },
      include: { coach: { select: { userId: true } } },
    });
    if (coachRelation) {
      counts.unreadChats = await prisma.chatMessage.count({
        where: {
          senderId: coachRelation.coach.userId,
          receiverId: req.user.id,
          isRead: false,
        },
      });
    } else {
      counts.unreadChats = 0;
    }
  }

  // Chat messages (general unread)
  if (!counts.unreadChats) {
    counts.unreadChats = await prisma.chatMessage.count({
      where: { receiverId: req.user.id, isRead: false },
    });
  }

  // Subscription status
  if (req.user.role === 'trainee') {
    const sub = await prisma.subscription.findFirst({
      where: { trainee: { userId: req.user.id }, isActive: true },
      orderBy: { endsAt: 'desc' },
    });
    if (sub && sub.endsAt) {
      const daysLeft = Math.ceil((new Date(sub.endsAt) - new Date()) / 86400000);
      counts.subscriptionExpiring = daysLeft <= 7 ? daysLeft : 0;
    } else {
      counts.subscriptionExpiring = -1; // No active subscription
    }
  }

  success(res, counts, 'Badge counts loaded');
});

module.exports = {
  getMyCoach,
  getCoachInbox,
  sendPrivateNote,
  getPrivateNotes,
  getMyPrivateNotes,
  getUnifiedBadgeCounts,
};