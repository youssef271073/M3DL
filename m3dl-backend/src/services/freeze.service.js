/**
 * Freeze Service — Sprint 18
 *
 * Central business logic for the M3DL Freeze system.
 *
 * Business rules implemented here:
 *  - Every freeze lasts FREEZE_DURATION_DAYS (14) days.
 *  - Trainee may end the freeze early (manual unfreeze).
 *  - Allowances by plan length: 1mo → 1, 3mo → 1, 6mo → 3, 12mo → 5.
 *  - Monthly plan freeze eligibility ONLY on the highest-tier monthly plan
 *    (feature flag "freeze" on the package OR strictly highest-priced active
 *    monthly package — data driven, see isPlanEligible).
 *  - Approver: gym owner when the trainee belongs to a Gym; otherwise the
 *    Super Owner. A Coach NEVER approves.
 *  - Coaches are informed on every lifecycle transition, never approvers.
 *  - Extra paid freeze: 14 EGP linked to a PaymentRequest row.
 *  - Freeze duration is added to subscription end on approval, and the unused
 *    remainder is refunded on early unfreeze (net effect = actual frozen days).
 *
 * State machine: pending → active → ended ;  pending → rejected
 * Legacy statuses kept compatible: "frozen" == active, "resumed" == ended.
 */
const prisma = require('../config/prisma');
const cacheService = require('../services/cache.service');
const notificationService = require('../services/notification.service');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');

const FREEZE_DURATION_DAYS = 14;
const EXTRA_FREEZE_PRICE = 14; // EGP

const FREEZE_STATUS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  REJECTED: 'rejected',
  ENDED: 'ended',
  CANCELLED: 'cancelled',
};

// Legacy statuses map to the new machine.
const LEGACY_ACTIVE = 'frozen';
const LEGACY_ENDED = 'resumed';

/** Add a whole number of days to a Date. */
function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + Number(days));
  return d;
}

/** Floor-days between two dates (never negative). */
function daysBetween(from, to) {
  return Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / (1000 * 60 * 60 * 24)));
}

/**
 * Freeze allowance for a plan length (months).
 * 1 → 1, 3 → 1, 6 → 3, 12 → 5, anything else → 0 (not eligible).
 */
function getFreezeAllowance(months) {
  const m = Number(months);
  if (m === 1) return 1;
  if (m === 3) return 1;
  if (m === 6) return 3;
  if (m === 12) return 5;
  return 0;
}

/**
 * Monthly-plan eligibility — "Freeze is available ONLY on the highest-tier
 * monthly plan". A monthly package is eligible when:
 *   1. its features carry the explicit "freeze" flag, OR
 *   2. it is strictly the highest-priced ACTIVE monthly package
 *      (ties at the max price are ambiguous → NOT eligible unless flagged).
 * Non-monthly packages are always eligible.
 */
async function isPlanEligible(pkg) {
  const months = Number(pkg?.months || 0);
  if (months === 0) return false;
  if (months !== 1) return true; // 3/6/12 all eligible

  if (Array.isArray(pkg.features) && pkg.features.includes('freeze')) return true;

  const monthlyPackages = await prisma.subscriptionPackage.findMany({
    where: { isActive: true, months: 1 },
    select: { id: true, price: true, features: true },
  });
  const maxPrice = Math.max(...monthlyPackages.map((m) => Number(m.price || 0)));
  const topTier = monthlyPackages.filter((m) => Number(m.price || 0) === maxPrice);
  return topTier.length === 1 && topTier[0].id === pkg.id;
}

/** The active subscription must be found + not expired; returns it or null. */
async function loadActiveSubscriptionForTrainee(traineeProfileId) {
  const subscription = await prisma.subscription.findFirst({
    where: { traineeId: traineeProfileId, isActive: true },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });
  if (!subscription) return null;
  if (subscription.endsAt <= new Date()) return null;
  return subscription;
}

/**
 * Gym the trainee is a member of (first active link) — or null (independent).
 */
async function getGymForTrainee(traineeProfileId) {
  return prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfileId },
    include: { gym: true },
    orderBy: { createdAt: 'desc' },
  });
}

/** CoachProfile id of an active coach-trainee relation — or null. */
async function getCoachForTrainee(traineeProfileId) {
  const link = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfileId, status: 'active' },
    select: { coachId: true },
  });
  return link?.coachId || null;
}

/**
 * Resolve the approver auth user id for a freeze (gym owner OR super owner).
 * Independent trainees (no gym) → first Super Owner.
 */
async function resolveApproverUser(freeze) {
  if (freeze.gymId) {
    const gym = await prisma.gym.findUnique({ where: { id: freeze.gymId }, select: { ownerId: true } });
    return { userId: gym?.ownerId, role: 'owner' };
  }
  const superOwners = await prisma.user.findMany({
    where: { role: 'super_owner' },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  return { userId: superOwners[0]?.id, role: 'super_owner' };
}

/** Run cache invalidation after a successful freeze write (never throws). */
async function invalidateFreezeCaches(traineeProfileId, gymId) {
  try {
    await cacheService.invalidateFreezeForTrainee(traineeProfileId, gymId ? { gymIds: [gymId] } : {});
    if (gymId) await cacheService.invalidateGymFreezeLists(gymId);
    await cacheService.invalidateSuperFreezeDashboard();
  } catch (err) {
    logger.warn(`[Freeze] cache invalidation failed: ${err.message}`);
  }
}

/** Notify the freeze approver that a request is waiting for review. */
async function notifyApprover(approverUserId, freeze, kind) {
  if (!freeze || !approverUserId) return;
  const trainee = await prisma.traineeProfile.findUnique({
    where: { id: freeze.traineeId },
    include: { user: { select: { id: true, name: true } } },
  });
  const name = trainee?.user?.name || 'متدرب';
  try {
    await notificationService.notifyUser({
      userId: approverUserId,
      title: kind === 'extra' ? 'طلب تجميد إضافي (14 ج.م)' : 'طلب تجميد جديد بانتظار موافقتك',
      message: `${name} يطلب تجميد الاشتراك لمدة ${FREEZE_DURATION_DAYS} يوماً${kind === 'extra' ? ' (تجميد إضافي مدفوع)' : ''}.`,
      category: 'memberships',
      priority: 'high',
      actionUrl: '/owner-freezes.html',
      metadata: { type: 'freeze_request', freezeId: freeze.id, traineeId: freeze.traineeId, isExtra: freeze.isExtra },
    });
  } catch (err) {
    logger.warn(`[Freeze] approver notification failed: ${err.message}`);
  }
}

/**
 * Build the trainee freeze summary: plan, allowance, used/remaining, current
 * freeze state, pending request and history. The canonical payload every UI
 * (trainee page, owner details) derives from.
 */
async function getFreezeSummary(traineeProfileId) {
  const subscription = await loadActiveSubscriptionForTrainee(traineeProfileId);

  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { id: traineeProfileId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  if (!subscription) {
    return {
      hasActiveSubscription: false,
      eligible: false,
      allowance: 0,
      used: 0,
      remaining: 0,
      plan: null,
      freeze: null,
      pendingRequest: null,
      history: [],
      canRequest: false,
      extraFreezeAvailable: false,
    };
  }

  const pkg = subscription.package;
  const allowance = getFreezeAllowance(pkg?.months);

  // Everything fetched for the CURRENT subscription so renewals reset the
  // allowance naturally (a new plan = a new allowance period).
  const freezeRows = await prisma.subscriptionFreeze.findMany({
    where: { traineeId: traineeProfileId, subscriptionId: subscription.id },
    orderBy: { createdAt: 'desc' },
  });

  const isLegacyActive = (f) => f.status === LEGACY_ACTIVE;
  const isLegacyEnded = (f) => f.status === LEGACY_ENDED;
  const consumed = freezeRows.filter(
    (f) => f.status === FREEZE_STATUS.ACTIVE || f.status === FREEZE_STATUS.ENDED || isLegacyActive(f) || isLegacyEnded(f),
  );
  const used = consumed.length;
  const remaining = Math.max(0, allowance - used);

  const active = freezeRows.find((f) => f.status === FREEZE_STATUS.ACTIVE || isLegacyActive(f));
  const pending = freezeRows.find((f) => f.status === FREEZE_STATUS.PENDING);
  const rejected = freezeRows.find((f) => f.status === FREEZE_STATUS.REJECTED);

  const isMonthlyEligible = pkg.months === 1 ? await isPlanEligible(pkg) : true;
  const eligible = allowance > 0 && (pkg.months !== 1 || isMonthlyEligible);

  return {
    hasActiveSubscription: true,
    eligible,
    plan: {
      subscriptionId: subscription.id,
      packageId: pkg.id,
      name: pkg.name,
      nameAr: pkg.nameAr,
      months: pkg.months,
      price: pkg.price,
      endsAt: subscription.endsAt,
      startsAt: subscription.startsAt,
    },
    allowance,
    used,
    remaining,
    freezeDurationDays: FREEZE_DURATION_DAYS,
    extraFreezePrice: EXTRA_FREEZE_PRICE,
    canRequest: eligible && remaining > 0 && !active && !pending,
    extraFreezeAvailable: eligible && !active && !pending && remaining <= 0,
    currentFreezeStatus: active
      ? {
          status: 'active',
          startedAt: active.frozenAt,
          endsAt: active.endsAt,
          remainingDays: active.endsAt ? Math.max(0, daysBetween(new Date(), active.endsAt)) : null,
          isExtra: active.isExtra,
          freezeId: active.id,
        }
      : null,
    pendingRequest: pending
      ? {
          id: pending.id,
          requestedAt: pending.freezeDate,
          reason: pending.reason,
          isExtra: pending.isExtra,
          extraStatus: pending.extraStatus,
          approver: pending.gymId ? 'owner' : 'super_owner',
        }
      : null,
    lastRejection: rejected ? { id: rejected.id, rejectedAt: rejected.rejectedAt, reason: rejected.rejectionReason } : null,
    requestedBy: traineeProfile?.user?.id,
    gymId: active?.gymId || pending?.gymId,
    history: freezeRows.map((f) => ({
      id: f.id,
      requestedAt: f.freezeDate,
      status: f.status,
      startedAt: f.frozenAt,
      endDate: f.endsAt,
      endedAt: f.endedAt,
      endedNaturally: f.endedNaturally,
      isExtra: f.isExtra,
      rejectionReason: f.rejectionReason,
      approverName: f.approverName,
      approverRole: f.approverRole,
    })),
  };
}

/**
 * Create a freeze request for a trainee.
 * Strictly server-side validation — a trainee can never approve their own
 * request or bypass the allowance/eligibility via a direct API call.
 */
async function requestFreeze({ user, traineeProfile, reason = null, isExtra = false }) {
  if (!user || !traineeProfile) throw new AppError('Unauthorized — trainee profile required', 403, 'FORBIDDEN');

  const subscription = await loadActiveSubscriptionForTrainee(traineeProfile.id);
  if (!subscription) {
    throw new AppError('لا يوجد اشتراك نشط — التجميد يتطلب اشتراكاً سارياً', 402, 'NO_ACTIVE_SUBSCRIPTION');
  }

  // 1. Already frozen / pending — a trainee cannot stack freezes.
  const existing = await prisma.subscriptionFreeze.findFirst({
    where: {
      traineeId: traineeProfile.id,
      subscriptionId: subscription.id,
      status: { in: [FREEZE_STATUS.ACTIVE, FREEZE_STATUS.PENDING, LEGACY_ACTIVE] },
    },
  });
  if (existing) {
    const isPending = existing.status === FREEZE_STATUS.PENDING;
    throw new AppError(
      isPending ? 'يوجد طلب تجميد قيد المراجعة بالفعل' : 'الاشتراك مجمّد حالياً',
      409,
      isPending ? 'DUPLICATE_PENDING_REQUEST' : 'ALREADY_FROZEN',
    );
  }

  // 2. Plan eligibility + allowance.
  const allowance = getFreezeAllowance(subscription.package?.months);
  const monthlyEligible = subscription.package?.months === 1 ? await isPlanEligible(subscription.package) : true;
  if (allowance <= 0 || (subscription.package?.months === 1 && !monthlyEligible)) {
    throw new AppError('الباقة الحالية غير مؤهلة لطلب التجميد', 403, 'PLAN_NOT_ELIGIBLE');
  }

  if (!isExtra) {
    const used = await prisma.subscriptionFreeze.count({
      where: {
        traineeId: traineeProfile.id,
        subscriptionId: subscription.id,
        status: { in: [FREEZE_STATUS.ACTIVE, FREEZE_STATUS.ENDED, LEGACY_ACTIVE, LEGACY_ENDED] },
      },
    });
    if (used >= allowance) {
      throw new AppError('لقد استنفدت جميع أيام التجميد المسموحة', 409, 'FREEZE_ALLOWANCE_EXHAUSTED');
    }
  }

  // 3. Gym scope / approver resolution (server-side, never client-supplied).
  const gymLink = await getGymForTrainee(traineeProfile.id);
  const gymId = gymLink?.gym?.id || null;
  const coachId = await getCoachForTrainee(traineeProfile.id);

  // 4. Persist the request.
  const freeze = await prisma.subscriptionFreeze.create({
    data: {
      subscriptionId: subscription.id,
      traineeId: traineeProfile.id,
      requestedById: user.id,
      gymId,
      coachId,
      reason: reason || null,
      status: FREEZE_STATUS.PENDING,
      durationDays: FREEZE_DURATION_DAYS,
      isExtra: !!isExtra,
      extraAmount: isExtra ? EXTRA_FREEZE_PRICE : undefined,
      extraStatus: isExtra ? 'pending' : undefined,
    },
  });

  // 5. Notify the correct approver (gym owner OR super owner).
  const { userId: approverUserId, role } = await resolveApproverUser(freeze);
  await prisma.subscriptionFreeze.update({
    where: { id: freeze.id },
    data: { approverRole: role },
  });
  freeze.approverRole = role;
  await notifyApprover(approverUserId, freeze, isExtra ? 'extra' : 'normal');

  await invalidateFreezeCaches(traineeProfile.id, gymId);

  return prisma.subscriptionFreeze.findUnique({
    where: { id: freeze.id },
    include: {
      trainee: { include: { user: { select: { id: true, name: true, email: true } } } },
      subscription: { include: { package: true } },
    },
  });
}

/** Validate the caller is the correct approver for this freeze. */
async function assertApprover({ approverUser, freeze }) {
  if (!approverUser) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
  const role = approverUser.role;
  const isSuper = role === 'super_owner';
  const isOwner = role === 'owner';

  if (freeze.gymId) {
    // Gym trainee → only that gym's owner. (Super Owner may NOT approve a gym
    // trainee's freeze — the business rule names the gym owner as approver.)
    if (!isOwner) throw new AppError('صلاحية خاطئة — فقط مالك الجيم يمكنه الموافقة على هذا الطلب', 403, 'WRONG_APPROVER');
    const gym = await prisma.gym.findUnique({ where: { id: freeze.gymId }, select: { ownerId: true } });
    if (!gym || gym.ownerId !== approverUser.id) {
      throw new AppError('صلاحية خاطئة — ليس لديك صلاحية على هذا الطلب', 403, 'WRONG_APPROVER');
    }
  } else {
    // Independent trainee → only the Super Owner.
    if (!isSuper) throw new AppError('صلاحية خاطئة — هذا الطلب يخص المتدرب المستقل', 403, 'WRONG_APPROVER');
  }
}

/**
 * Approve a pending (or extra-pending) freeze request.
 * - activates the freeze (frozenAt/endsAt = +14d)
 * - extends the subscription end date by the freeze duration
 * - for extra freezes, approves the linked PaymentRequest row
 * - notifies the trainee (and coach when present)
 */
async function approveFreeze({ approverUser, freezeId, io }) {
  const freeze = await prisma.subscriptionFreeze.findUnique({
    where: { id: freezeId },
    include: {
      trainee: { include: { user: { select: { id: true, name: true, email: true } } } },
      subscription: { include: { package: true } },
    },
  });
  if (!freeze) throw new AppError('طلب التجميد غير موجود', 404, 'NOT_FOUND');
  await assertApprover({ approverUser, freeze });

  if (![FREEZE_STATUS.PENDING].includes(freeze.status)) {
    throw new AppError('هذا الطلب لم يعد قيد المراجعة', 409, 'INVALID_FREEZE_STATE');
  }
  if (freeze.subscription.endsAt <= new Date()) {
    throw new AppError('اشتراك المتدرب منتهي — لا يمكن تفعيل التجميد', 409, 'SUBSCRIPTION_EXPIRED');
  }

  const now = new Date();
  const endDate = addDays(now, freeze.durationDays || FREEZE_DURATION_DAYS);

  // Extra freeze → approve the linked payment (transaction record audit).
  if (freeze.isExtra && freeze.extraPaymentRequestId) {
    const extraRequest = await prisma.paymentRequest.findUnique({ where: { id: freeze.extraPaymentRequestId } });
    if (!extraRequest || extraRequest.status !== 'pending') {
      throw new AppError('طلب الدفع الإضافي غير صالح للمراجعة', 409, 'INVALID_EXTRA_PAYMENT');
    }
    await prisma.paymentRequest.update({
      where: { id: extraRequest.id },
      data: { status: 'approved', reviewedById: approverUser.id, reviewedAt: now },
    });
  }

  const updated = await prisma.subscriptionFreeze.update({
    where: { id: freeze.id },
    data: {
      status: FREEZE_STATUS.ACTIVE,
      frozenAt: now,
      endsAt: endDate,
      approverId: approverUser.id,
      approverRole: approverUser.role,
      approverName: approverUser.name,
      approvedAt: now,
      extraStatus: freeze.isExtra ? 'approved' : undefined,
      preFreezeEndsAt: freeze.subscription.endsAt,
      // Extend the subscription end by the freeze window up front (refunded on
      // early unfreeze) so a freeze never outlives an active membership.
      resumeDate: null,
    },
  });

  const newEndsAt = addDays(freeze.subscription.endsAt, freeze.durationDays || FREEZE_DURATION_DAYS);
  await prisma.subscription.update({
    where: { id: freeze.subscriptionId },
    data: { endsAt: newEndsAt },
  });

  // Notify trainee (+ coach) of approval/activation.
  try {
    await notificationService.notifyUser({
      userId: freeze.trainee.user.id,
      title: 'تمت الموافقة على التجميد',
      message: `تم تجميد اشتراكك لمدة ${freeze.durationDays || FREEZE_DURATION_DAYS} يوماً حتى ${endDate.toLocaleDateString('ar-EG')}`,
      category: 'memberships',
      priority: 'high',
      actionUrl: '/trainee-freeze.html',
      metadata: { type: 'freeze_approved', freezeId: freeze.id, endsAt: endDate.toISOString() },
    });
  } catch (err) { logger.warn(`[Freeze] trainee notify failed: ${err.message}`); }

  await notifyCoach(freeze, 'started');

  await invalidateFreezeCaches(freeze.traineeId, freeze.gymId);

  return prisma.subscriptionFreeze.findUnique({
    where: { id: freeze.id },
    include: {
      trainee: { include: { user: { select: { id: true, name: true, email: true } } } },
      subscription: { include: { package: true } },
      extraPaymentRequest: true,
    },
  });
}

/** Reject a pending freeze request (approver only). */
async function rejectFreeze({ approverUser, freezeId, rejectionReason, io }) {
  const freeze = await prisma.subscriptionFreeze.findUnique({
    where: { id: freezeId },
    include: { trainee: { include: { user: { select: { id: true, name: true, email: true } } } } },
  });
  if (!freeze) throw new AppError('طلب التجميد غير موجود', 404, 'NOT_FOUND');
  await assertApprover({ approverUser, freeze });

  if (freeze.status !== FREEZE_STATUS.PENDING) {
    throw new AppError('هذا الطلب لم يعد قيد المراجعة', 409, 'INVALID_FREEZE_STATE');
  }

  const now = new Date();
  const updated = await prisma.subscriptionFreeze.update({
    where: { id: freeze.id },
    data: {
      status: FREEZE_STATUS.REJECTED,
      approverId: approverUser.id,
      approverRole: approverUser.role,
      approverName: approverUser.name,
      rejectedAt: now,
      rejectionReason: rejectionReason || null,
      extraStatus: freeze.isExtra ? 'rejected' : undefined,
    },
  });

  // Extra freeze → also reject the linked payment request (audit consistency).
  if (freeze.isExtra && freeze.extraPaymentRequestId) {
    try {
      await prisma.paymentRequest.update({
        where: { id: freeze.extraPaymentRequestId },
        data: { status: 'rejected', reviewedById: approverUser.id, reviewedAt: now },
      });
    } catch (err) { logger.warn(`[Freeze] extra payment rollback failed: ${err.message}`); }
  }

  try {
    await notificationService.notifyUser({
      userId: freeze.trainee.user.id,
      title: 'تم رفض طلب التجميد',
      message: rejectionReason ? `تم رفض طلب التجميد: ${rejectionReason}` : 'لم تتم الموافقة على طلب التجميد الخاص بك',
      category: 'memberships',
      priority: 'normal',
      actionUrl: '/trainee-freeze.html',
      metadata: { type: 'freeze_rejected', freezeId: freeze.id, rejectionReason },
    });
  } catch (err) { logger.warn(`[Freeze] rejection notify failed: ${err.message}`); }

  await invalidateFreezeCaches(freeze.traineeId, freeze.gymId);

  return updated;
}

/** Early unfreeze by the trainee — ends the freeze and refunds unused days. */
async function earlyUnfreeze({ user, freezeId, io }) {
  const freeze = await prisma.subscriptionFreeze.findUnique({
    where: { id: freezeId },
    include: {
      trainee: { include: { user: { select: { id: true, name: true, email: true } } } },
      subscription: { include: { package: true } },
    },
  });
  if (!freeze) throw new AppError('طلب التجميد غير موجود', 404, 'NOT_FOUND');
  if (!freeze.trainee || freeze.trainee.user.id !== user.id) {
    throw new AppError('ليس لديك صلاحية لهذا التجميد', 403, 'FORBIDDEN');
  }
  const isActiveStatus = freeze.status === FREEZE_STATUS.ACTIVE || freeze.status === LEGACY_ACTIVE;
  if (!isActiveStatus) {
    throw new AppError('لا يوجد تجميد نشط لإنهائه مبكراً', 409, 'NO_ACTIVE_FREEZE');
  }
  if (!freeze.frozenAt) {
    throw new AppError('بيانات التجميد غير مكتملة', 409, 'INVALID_FREEZE_STATE');
  }

  const now = new Date();
  const usedDays = daysBetween(freeze.frozenAt, now);
  const totalDays = freeze.durationDays || FREEZE_DURATION_DAYS;
  const refundDays = Math.max(0, totalDays - usedDays);

  const updated = await prisma.subscriptionFreeze.update({
    where: { id: freeze.id },
    data: {
      status: FREEZE_STATUS.ENDED,
      endedAt: now,
      endedNaturally: false,
      unfrozenByUserId: user.id,
      resumeDate: now,
    },
  });

  // Refund the unused freeze window from the subscription end date.
  if (refundDays > 0) {
    const base = await prisma.subscription.findUnique({ where: { id: freeze.subscriptionId }, select: { endsAt: true } });
    if (base) {
      const refunded = addDays(base.endsAt, -refundDays);
      await prisma.subscription.update({
        where: { id: freeze.subscriptionId },
        data: { endsAt: refunded },
      });
    }
  }

  await notifyCoach(freeze, 'ended_early');
  try {
    await notificationService.notifyUser({
      userId: freeze.trainee.user.id,
      title: 'تم إنهاء التجميد مبكراً',
      message: 'تم إلغاء تجميد اشتراكك مبكراً. اشتراكك نشط الآن.',
      category: 'memberships',
      priority: 'normal',
      actionUrl: '/trainee-freeze.html',
      metadata: { type: 'freeze_unfrozen', freezeId: freeze.id, endedAt: now.toISOString() },
    });
  } catch (err) { logger.warn(`[Freeze] unfreeze notify failed: ${err.message}`); }

  await invalidateFreezeCaches(freeze.traineeId, freeze.gymId);

  return updated;
}

/** Natural expiry of active freezes (scheduler entry point). */
async function processExpiredFreezes() {
  const now = new Date();
  const expired = await prisma.subscriptionFreeze.findMany({
    where: { status: FREEZE_STATUS.ACTIVE, endsAt: { lte: now } },
    include: { trainee: { include: { user: { select: { id: true, name: true } } } } },
  });

  if (expired.length === 0) return { processed: 0 };

  for (const freeze of expired) {
    await prisma.subscriptionFreeze.update({
      where: { id: freeze.id },
      data: { status: FREEZE_STATUS.ENDED, endedAt: now, endedNaturally: true, resumeDate: now },
    });
    try {
      await notifyCoach(freeze, 'ended_natural');
      await notificationService.notifyUser({
        userId: freeze.trainee.user.id,
        title: 'انتهت فترة التجميد',
        message: 'انتهت فترة تجميد اشتراكك. اشتراكك عاد للنشاط الطبيعي.',
        category: 'memberships',
        priority: 'normal',
        actionUrl: '/trainee-freeze.html',
        metadata: { type: 'freeze_expired', freezeId: freeze.id },
      });
    } catch (err) { logger.warn(`[Freeze] expiry notify failed: ${err.message}`); }
    await invalidateFreezeCaches(freeze.traineeId, freeze.gymId);
  }

  return { processed: expired.length };
}

/** Inform the trainee's coach about a freeze lifecycle transition. */
async function notifyCoach(freeze, type) {
  if (!freeze?.coachId) return;
  try {
    const coachProfile = await prisma.coachProfile.findUnique({ where: { id: freeze.coachId } });
    if (coachProfile) {
      await notificationService.notifyUser({
        userId: coachProfile.userId,
        title: 'تحديث حالة التجميد لمتدربك',
        message: 'أحد المتدربين لديك ' + (type === 'started' ? 'بدأ فترة تجميد' : type === 'ended_early' ? 'أنهى التجميد مبكراً' : 'انتهت فترة تجميده') + ' — الحالة محدّثة في قائمتك.',
        category: 'trainees',
        priority: 'normal',
        actionUrl: '/coach-trainees.html',
        metadata: { type: 'freeze_' + type, freezeId: freeze.id, traineeId: freeze.traineeId },
      });
      if (freeze.id) {
        await prisma.subscriptionFreeze.update({ where: { id: freeze.id }, data: { coachInformed: true } });
      }
    }
  } catch (err) {
    logger.warn(`[Freeze] coach notify failed: ${err.message}`);
  }
}

module.exports = {
  FREEZE_DURATION_DAYS,
  EXTRA_FREEZE_PRICE,
  FREEZE_STATUS,
  addDays,
  daysBetween,
  getFreezeAllowance,
  isPlanEligible,
  loadActiveSubscriptionForTrainee,
  getGymForTrainee,
  getCoachForTrainee,
  resolveApproverUser,
  getFreezeSummary,
  requestFreeze,
  approveFreeze,
  rejectFreeze,
  earlyUnfreeze,
  processExpiredFreezes,
};