const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { auditLog } = require('../utils/securityAudit');

const SUPER_OWNER = 'super_owner';

/**
 * Secure super_owner detection (Task 5).
 * The bypass must ONLY be granted when req.user.role === 'super_owner' AND the
 * role originates from the authenticated Supabase JWT (req.user is populated by
 * authMiddleware from a verified session + matching Prisma row — never from the
 * client). We also defensively reject a mismatched client-sent role field.
 */
function isTrustedSuperOwner(req) {
  if (!req.user || !req.user.id) return false;
  const tokenRole = req.user.role;
  const clientRole = req.body?.role || req.query?.role;
  if (clientRole && clientRole !== tokenRole) return false;
  return tokenRole === SUPER_OWNER;
}

/** Audit a super_owner's cross-gym access (Task 5 / Task 2 requirement). */
function logSuperOwnerAccess({ userId, role, target, targetId, action }) {
  auditLog({
    event: 'scope_guard.super_owner_bypass',
    userId,
    role,
    targetResource: target,
    targetId: targetId ?? null,
    action: action || 'GYM_SCOPE_BYPASS',
    timestamp: new Date().toISOString(),
  });
  try {
    logger.info('scope-guard: super_owner cross-gym access', {
      userId,
      role,
      targetResource: target,
      targetId,
      action,
      timestamp: new Date().toISOString(),
    });
  } catch (e) { /* audit must never break a request */ }
}

/** Map a user to the gym ids they can access. */
async function getOwnerGymIds(userId, role) {
  if (role === SUPER_OWNER) {
    const gyms = await prisma.gym.findMany({ select: { id: true } });
    return gyms.map((g) => g.id);
  }
  if (role !== 'owner') return [];
  const gyms = await prisma.gym.findMany({
    where: { ownerId: userId },
    select: { id: true },
  });
  return gyms.map((g) => g.id);
}

/** Return the list of gymIds a trainee (TraineeProfile.id) belongs to. */
async function getGymIdsForTrainee(traineeId) {
  const links = await prisma.gymTrainee.findMany({
    where: { traineeId },
    select: { gymId: true },
  });
  return links.map((l) => l.gymId);
}

/** Return the list of gymIds a coach (CoachProfile.id) belongs to. */
async function getGymIdsForCoach(coachId) {
  const links = await prisma.gymCoach.findMany({
    where: { coachId },
    select: { gymId: true },
  });
  return links.map((l) => l.gymId);
}

function hasIntersection(a, b) {
  return a.some((x) => b.includes(x));
}

/**
 * Assert an owner/super_owner may access a trainee by TraineeProfile.id.
 * Super_owner bypasses gym scoping (JWT-trusted), otherwise throws 403.
 */
async function assertOwnerCanAccessTrainee({ ownerUserId, role, traineeId }) {
  if (role === SUPER_OWNER) {
    logSuperOwnerAccess({ userId: ownerUserId, role, targetId: traineeId, target: 'trainee', action: 'GYM_SCOPE_BYPASS' });
    return { ok: true };
  }
  const gymIds = await getOwnerGymIds(ownerUserId, role);
  if (gymIds.length === 0) throw new AppError('Access denied', 403, 'GYM_SCOPE_DENIED');
  const traineeGyms = await getGymIdsForTrainee(traineeId);
  if (!traineeGyms.length || !hasIntersection(gymIds, traineeGyms)) {
    throw new AppError('Access denied', 403, 'GYM_SCOPE_DENIED');
  }
  return { ok: true };
}

/**
 * Assert an owner/super_owner may access a coach by CoachProfile.id.
 * Super_owner bypasses gym scoping (JWT-trusted), otherwise throws 403.
 */
async function assertOwnerCanAccessCoach(userId, ownerRole, coachProfileId) {
  if (ownerRole === SUPER_OWNER) {
    logSuperOwnerAccess({ userId, role: ownerRole, targetId: coachProfileId, target: 'coach', action: 'GYM_SCOPE_BYPASS' });
    return { ok: true };
  }
  const gymIds = await getOwnerGymIds(userId, ownerRole);
  if (gymIds.length === 0) throw new AppError('Access denied', 403, 'GYM_SCOPE_DENIED');
  const coachGymIds = await getGymIdsForCoach(coachProfileId);
  if (!coachGymIds.length || !hasIntersection(gymIds, coachGymIds)) {
    throw new AppError('Access denied', 403, 'GYM_SCOPE_DENIED');
  }
  return { ok: true };
}

/**
 * Assert an owner/super_owner may access a payment request (via its trainee).
 */
async function assertOwnerCanAccessPayment(userId, ownerRole, paymentRequest) {
  if (ownerRole === SUPER_OWNER) {
    logSuperOwnerAccess({ userId, role: ownerRole, targetId: paymentRequest?.id, target: 'payment', action: 'GYM_SCOPE_BYPASS' });
    return { ok: true };
  }
  if (!paymentRequest?.traineeId) throw new AppError('Payment not found', 404, 'NOT_FOUND');
  return assertOwnerCanAccessTrainee({ ownerUserId: userId, role: ownerRole, traineeId: paymentRequest.traineeId });
}

/**
 * Express middleware factory. Only scopes owners (and JWT-trusted super_owner).
 *   requireGymScope('trainee') | ('coach')
 */
function requireGymScope(resource = 'trainee') {
  return async (req, res, next) => {
    try {
      const role = req.user?.role;
      if (isTrustedSuperOwner(req)) {
        logSuperOwnerAccess({ userId: req.user.id, role, targetId: req.params?.id || req.params?.traineeId || req.params?.coachId, target: resource, action: 'GYM_SCOPE_BYPASS' });
        return next();
      }
      if (!['owner', 'super_owner'].includes(role)) return next();

      const id = req.params?.id || req.params?.traineeId || req.params?.coachId;
      if (!id) return next(new AppError('Resource id is required', 400, 'VALIDATION_ERROR'));

      if (resource === 'trainee') {
        await assertOwnerCanAccessTrainee({ ownerUserId: req.user.id, role, traineeId: id });
      } else if (resource === 'coach') {
        await assertOwnerCanAccessCoach(req.user.id, role, id);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  isTrustedSuperOwner,
  logSuperOwnerAccess,
  getOwnerGymIds,
  getGymIdsForTrainee,
  getGymIdsForCoach,
  hasIntersection,
  assertOwnerCanAccessTrainee,
  assertOwnerCanAccessCoach,
  assertOwnerCanAccessPayment,
  requireGymScope,
};