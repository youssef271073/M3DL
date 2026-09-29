const prisma = require('../config/prisma');
const { getTraineeProfileForUser, traineeHasActiveSubscription } = require('../utils/access');
const cacheService = require('../services/cache.service');

/**
 * Phase 3 — SHORT-lived subscription-gate cache (HARD 15s cap, no jitter).
 *
 * Safety contract:
 *  - ONLY the minimal gate decision `{ hasActive, traineeProfileId }` is cached.
 *    NEVER payment state, never the package, never rows, never PII.
 *  - A cache HIT with hasActive=true still re-loads the trainee profile from
 *    PostgreSQL (authorization stays DB-backed) — only the expense of the
 *    subscription `findFirst` is avoided for ≤15s.
 *  - A cache HIT with hasActive=false denies immediately (still DB-authoritative
 *    for that bounded window; subscription writes invalidate the key).
 *  - This cache is NOT the billing source of truth — TTL bounds any staleness.
 *  - Every known subscription/payment write invalidates the key centrally
 *    (cache.service.invalidatePaymentSubscriptionWrite /
 *    invalidateSubscriptionGateForTraineeProfile).
 */
const GATE_TTL = cacheService.SUBSCRIPTION_GATE_TTL;

/** Persist a gate decision (fire-and-forget; jitter disabled: TTL ≤ 15s). */
function cacheGateDecision(userId, decision) {
  cacheService.set(cacheService.keys.subscriptionGate(userId), decision, GATE_TTL, { jitter: false })
    .catch(() => {});
}

const requireActiveSubscription = async (req, res, next) => {
  try {
    // Only check subscription for trainees
    if (!req.user || req.user.role !== 'trainee') {
      return next();
    }

    // Cache-read ONLY happens after authentication + role resolution.
    const decision = await cacheService.get(cacheService.keys.subscriptionGate(req.user.id));
    if (decision && typeof decision === 'object' && 'hasActive' in decision) {
      if (!decision.hasActive) {
        return res.status(402).json({
          message: 'Active subscription required',
          code: 'SUBSCRIPTION_REQUIRED',
        });
      }
      // hasActive=true from cache: still load a FRESH profile from PostgreSQL so
      // downstream handlers receive complete, current profile data.
      const traineeProfile = await getTraineeProfileForUser(req.user.id);
      if (!traineeProfile) {
        return res.status(404).json({ message: 'Trainee profile not found' });
      }
      req.traineeProfile = traineeProfile;
      return next();
    }

    const traineeProfile = await getTraineeProfileForUser(req.user.id);
    if (!traineeProfile) {
      return res.status(404).json({ message: 'Trainee profile not found' });
    }

    const active = await traineeHasActiveSubscription(traineeProfile.id);
    if (!active) {
      cacheGateDecision(req.user.id, { hasActive: false, traineeProfileId: traineeProfile.id });
      return res.status(402).json({
        message: 'Active subscription required',
        code: 'SUBSCRIPTION_REQUIRED',
      });
    }

    cacheGateDecision(req.user.id, { hasActive: true, traineeProfileId: traineeProfile.id });
    req.traineeProfile = traineeProfile;
    next();
  } catch (err) {
    console.error('SUBSCRIPTION_GATE_ERROR:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const requirePremiumFeature = (featureName) => {
  return async (req, res, next) => {
    try {
      if (!req.user || req.user.role !== 'trainee') {
        return next();
      }

      // Phase 3 — fast-path ONLY a cached FALSE gate decision (no active sub).
      // A cached TRUE is NEVER used to grant a feature: package/features are
      // payment state and must always be re-checked against PostgreSQL.
      const decision = await cacheService.get(cacheService.keys.subscriptionGate(req.user.id));
      if (decision && typeof decision === 'object' && decision.hasActive === false) {
        return res.status(402).json({ message: 'Active subscription required', code: 'SUBSCRIPTION_REQUIRED' });
      }

      const traineeProfile = await getTraineeProfileForUser(req.user.id);
      if (!traineeProfile) return res.status(404).json({ message: 'Trainee profile not found' });

      const activeSub = await prisma.subscription.findFirst({
        where: {
          traineeId: traineeProfile.id,
          isActive: true,
          endsAt: { gte: new Date() }
        },
        include: { package: true }
      });

      // Persist the decision for future gate checks within the 15s window.
      cacheGateDecision(req.user.id, {
        hasActive: !!activeSub,
        traineeProfileId: traineeProfile.id,
      });

      if (!activeSub) {
        return res.status(402).json({ message: 'Active subscription required', code: 'SUBSCRIPTION_REQUIRED' });
      }

      if (!activeSub.package.features.includes(featureName)) {
        return res.status(403).json({ message: `Premium feature ${featureName} required`, code: 'UPGRADE_REQUIRED' });
      }

      req.traineeProfile = traineeProfile;
      next();
    } catch (err) {
      console.error('PREMIUM_FEATURE_ERROR:', err);
      res.status(500).json({ message: 'Server error' });
    }
  };
};

module.exports = { requireActiveSubscription, requirePremiumFeature };