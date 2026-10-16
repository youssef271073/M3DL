const prisma = require('../config/prisma');
const AppError = require('./AppError');

async function getOwnerGymIds(userId, role) {
  if (role === 'super_owner') {
    const gyms = await prisma.gym.findMany({ select: { id: true } });
    return gyms.map((g) => g.id);
  }

  const gyms = await prisma.gym.findMany({
    where: { ownerId: userId },
    select: { id: true },
  });
  return gyms.map((g) => g.id);
}

async function getCoachTraineePairsForGyms(gymIds) {
  if (!gymIds.length) return [];

  const gyms = await prisma.gym.findMany({
    where: { id: { in: gymIds } },
    include: {
      coaches: { select: { coachId: true } },
      trainees: { select: { traineeId: true } },
    },
  });

  const pairMap = new Map();

  for (const gym of gyms) {
    const coachIds = gym.coaches.map((c) => c.coachId);
    const traineeIds = gym.trainees.map((t) => t.traineeId);
    if (!coachIds.length || !traineeIds.length) continue;

    const relations = await prisma.coachTrainee.findMany({
      where: {
        coachId: { in: coachIds },
        traineeId: { in: traineeIds },
        status: 'active',
      },
      include: {
        coach: {
          include: { user: { select: { id: true, name: true, role: true } } },
        },
        trainee: {
          include: { user: { select: { id: true, name: true, role: true } } },
        },
      },
    });

    relations.forEach((rel) => {
      if (!pairMap.has(rel.id)) {
        pairMap.set(rel.id, { ...rel, gymId: gym.id });
      }
    });
  }

  return [...pairMap.values()];
}

async function getCoachTraineeRelationById(conversationId) {
  return prisma.coachTrainee.findUnique({
    where: { id: conversationId },
    include: {
      coach: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
      trainee: {
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });
}

async function assertOwnerCanAccessConversation(userId, role, conversationId) {
  const relation = await getCoachTraineeRelationById(conversationId);
  if (!relation) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }

  const gymIds = await getOwnerGymIds(userId, role);
  if (!gymIds.length) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  if (role === 'super_owner') {
    return relation;
  }

  const sharedGym = await prisma.gym.findFirst({
    where: {
      id: { in: gymIds },
      coaches: { some: { coachId: relation.coachId } },
      trainees: { some: { traineeId: relation.traineeId } },
    },
  });

  if (!sharedGym) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  return relation;
}

async function assertCoachTraineeShareGym(coachProfileId, traineeProfileId) {
  const sharedGym = await prisma.gym.findFirst({
    where: {
      coaches: { some: { coachId: coachProfileId } },
      trainees: { some: { traineeId: traineeProfileId } },
    },
    select: { id: true },
  });

  if (!sharedGym) {
    throw new AppError('Coach and trainee must belong to the same gym', 403, 'ACCESS_DENIED');
  }

  return sharedGym;
}

async function findActiveRelationByUserIds(userIdA, userIdB) {
  const users = await prisma.user.findMany({
    where: { id: { in: [userIdA, userIdB] } },
    include: { coachProfile: true, traineeProfile: true },
  });

  if (users.length !== 2) return null;

  let coachProfileId = null;
  let traineeProfileId = null;

  users.forEach((u) => {
    if (u.role === 'coach' && u.coachProfile) coachProfileId = u.coachProfile.id;
    if (u.role === 'trainee' && u.traineeProfile) traineeProfileId = u.traineeProfile.id;
  });

  if (!coachProfileId || !traineeProfileId) return null;

  return prisma.coachTrainee.findFirst({
    where: {
      coachId: coachProfileId,
      traineeId: traineeProfileId,
      status: 'active',
    },
  });
}

function conversationRoom(conversationId) {
  return `conversation:${conversationId}`;
}

/**
 * Get or create a DIRECT_CHAT conversation for a two-party pair.
 * Shared by the coach/trainee chat (chat.controller) and the Store module
 * (Ask My Coach) — a Store inquiry is always appended to the SAME existing
 * coach<->trainee conversation. Never a second chat system.
 *
 * Both users must be WRITE participants of the match: owner/super-owner
 * observers sit in coach<->trainee threads as READ_ONLY, and a support chat
 * (لاعب/كوتش ↔ معضل) must never land inside an observed thread.
 */
async function getOrCreateDirectChatForPair(userAId, userBId) {
  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'DIRECT_CHAT',
      AND: [
        { participants: { some: { userId: userAId, permission: 'WRITE' } } },
        { participants: { some: { userId: userBId, permission: 'WRITE' } } },
      ],
    },
    include: {
      participants: { select: { userId: true, permission: true } },
    },
  });

  if (existing) return existing;

  const created = await prisma.conversation.create({
    data: {
      type: 'DIRECT_CHAT',
      participants: {
        create: [
          { userId: userAId, permission: 'WRITE' },
          { userId: userBId, permission: 'WRITE' },
        ],
      },
    },
    include: {
      participants: { select: { userId: true, permission: true } },
    },
  });

  // Invalidate the participant cache for the new conversation (no await: the
  // cache simply self-heals on the next miss if this fires a beat late).
  const cacheService = require('../services/cache.service');
  await cacheService.invalidateConversationParticipants(created.id).catch(() => {});

  return created;
}

async function assertCanAccessDirectChat(viewerId, viewerRole, otherUserId) {
  if (viewerId === otherUserId) {
    throw new AppError('Invalid conversation', 400, 'VALIDATION_ERROR');
  }

  const otherUser = await prisma.user.findUnique({
    where: { id: otherUserId },
    include: { coachProfile: true, traineeProfile: true },
  });

  if (!otherUser) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  if (viewerRole === 'owner' || viewerRole === 'super_owner') {
    throw new AppError('Owners have read-only chat access', 403, 'READ_ONLY');
  }

  // 💬 Support chat: any trainee/coach can read their معضل (super owner) thread.
  if (otherUser.role === 'super_owner') {
    return;
  }

  if (viewerRole === 'trainee') {
    // Trainee ↔ gym owner chat (the owner initiates from the owner chat UI).
    if (otherUser.role === 'owner') {
      const traineeProfileForGym = await prisma.traineeProfile.findUnique({
        where: { userId: viewerId },
        select: { id: true },
      });
      if (!traineeProfileForGym) {
        throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
      }
      const sharedGym = await prisma.gym.findFirst({
        where: {
          ownerId: otherUserId,
          trainees: { some: { traineeId: traineeProfileForGym.id } },
        },
        select: { id: true },
      });
      if (!sharedGym) {
        throw new AppError('You can only message your gym owner', 403, 'ACCESS_DENIED');
      }
      return;
    }

    if (otherUser.role !== 'coach') {
      throw new AppError('Trainees can only message coaches', 403, 'ACCESS_DENIED');
    }
    const traineeProfile = await prisma.traineeProfile.findUnique({
      where: { userId: viewerId },
    });
    if (!traineeProfile) {
      throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
    }
    const relation = await prisma.coachTrainee.findFirst({
      where: {
        traineeId: traineeProfile.id,
        coachId: otherUser.coachProfile?.id,
        status: 'active',
      },
    });
    if (!relation) {
      throw new AppError('You can only message your assigned coach', 403, 'ACCESS_DENIED');
    }
    await assertCoachTraineeShareGym(otherUser.coachProfile.id, traineeProfile.id);
    return;
  }

  if (viewerRole === 'coach') {
    const coachProfile = await prisma.coachProfile.findUnique({
      where: { userId: viewerId },
    });
    if (!coachProfile) {
      throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
    }

    // Coach ↔ gym owner chat (coach can reach the owner of his gym).
    if (otherUser.role === 'owner') {
      const sharedGym = await prisma.gym.findFirst({
        where: {
          ownerId: otherUserId,
          coaches: { some: { coachId: coachProfile.id } },
        },
        select: { id: true },
      });
      if (!sharedGym) {
        throw new AppError('You can only message the owner of your gym', 403, 'ACCESS_DENIED');
      }
      return;
    }

    if (otherUser.role === 'trainee') {
      const relation = await prisma.coachTrainee.findFirst({
        where: {
          coachId: coachProfile.id,
          traineeId: otherUser.traineeProfile?.id,
          status: 'active',
        },
      });
      if (!relation) {
        throw new AppError('This trainee is not assigned to you', 403, 'ACCESS_DENIED');
      }
      await assertCoachTraineeShareGym(coachProfile.id, otherUser.traineeProfile.id);
      return;
    }

    throw new AppError('Coaches can only message assigned trainees', 403, 'ACCESS_DENIED');
  }

  throw new AppError('Access denied', 403, 'ACCESS_DENIED');
}

module.exports = {
  getOwnerGymIds,
  getCoachTraineePairsForGyms,
  getCoachTraineeRelationById,
  assertOwnerCanAccessConversation,
  assertCoachTraineeShareGym,
  assertCanAccessDirectChat,
  findActiveRelationByUserIds,
  getOrCreateDirectChatForPair,
  conversationRoom,
};
