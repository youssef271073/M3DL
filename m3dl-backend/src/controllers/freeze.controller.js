/**
 * Freeze Controller — Sprint 18
 * HTTP handlers for the Freeze system.
 *
 * Authz flow (enforced in service layer + route guards):
 *   Authentication → role → scope (gym owner / super owner) → cache → DB
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { getTraineeProfileForUser, getCoachProfileForUser } = require('../utils/access');
const cacheService = require('../services/cache.service');
const freezeService = require('../services/freeze.service');
const crypto = require('crypto');

/** Build a stable hash of list filters so filter variants never collide. */
function filterHash(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

/** Include blocks reused by management lists. */
const freezeInclude = {
  trainee: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
  subscription: { include: { package: true } },
  gym: { select: { id: true, name: true, code: true } },
  coach: { include: { user: { select: { id: true, name: true, email: true } } } },
  extraPaymentRequest: true,
};

/** Shared where-builder for owner freezes (single gym) + super-owner view. */
function buildFreezeWhere(query = {}, scope) {
  const where = {};
  if (query.status && query.status !== 'all') where.status = query.status;
  if (query.gymId && query.gymId !== 'all' && scope === 'super') where.gymId = query.gymId;
  if (query.isExtra === 'true') where.isExtra = true;
  if (query.isExtra === 'false') where.isExtra = false;
  // Date range on the requested date.
  if (query.from || query.to) {
    where.freezeDate = {};
    if (query.from) where.freezeDate.gte = new Date(query.from);
    if (query.to) where.freezeDate.lte = new Date(query.to);
  }
  return where;
}

// ==================== TRAINEE ====================

/**
 * GET /freeze/status — trainee freeze dashboard payload (cached 60s).
 */
const getMyFreezeStatus = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const payload = await cacheService.getOrSet(
    cacheService.keys.freezeSummary(req.user.id),
    () => freezeService.getFreezeSummary(traineeProfile.id),
    cacheService.FREEZE_SUMMARY_TTL,
  );

  success(res, payload, 'حالة التجميد');
});

/**
 * POST /freeze/request — trainee requests a freeze.
 * Server validates: active subscription, eligibility, allowance, duplicates.
 */
const requestFreeze = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : null;
  const freeze = await freezeService.requestFreeze({
    user: req.user,
    traineeProfile,
    reason,
    isExtra: false,
  });

  success(res, freeze, 'تم إرسال طلب التجميد — بانتظار موافقة ' + (freeze.gymId ? 'مالك الجيم' : 'المشرف'), 201);
});

/**
 * POST /freeze/extra-payment — trainee requests an ADDITIONAL PAID freeze
 * (14 EGP) when the allowance is exhausted. This is a REAL backend flow:
 * a PaymentRequest row (amount=14) is created and linked to the freeze request.
 * The freeze is NOT activated until the approver approves BOTH.
 */
const requestExtraFreezePayment = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const subscription = await freezeService.loadActiveSubscriptionForTrainee(traineeProfile.id);
  if (!subscription) {
    throw new AppError('لا يوجد اشتراك نشط', 402, 'NO_ACTIVE_SUBSCRIPTION');
  }

  // Server-side guard: extra freeze ONLY when the trainee has exhausted the
  // standard allowance. Never a frontend-only flag.
  const summary = await freezeService.getFreezeSummary(traineeProfile.id);
  if (!summary.eligible || summary.canRequest) {
    throw new AppError('التجميد الإضافي متاح فقط عند استنفاد الرصيد المسموح', 403, 'EXTRA_FREEZE_NOT_ALLOWED');
  }
  if (summary.currentFreezeStatus || summary.pendingRequest) {
    throw new AppError('لديك تجميد نشط أو طلب قيد المراجعة', 409, 'FREEZE_CONFLICT');
  }
  const allow = freezeService.getFreezeAllowance(subscription.package?.months);
  if (summary.used < allow) {
    throw new AppError('لا يزال لديك رصيد تجميد متاح', 409, 'ALLOWANCE_NOT_EXHAUSTED');
  }

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : null;
  const idempotencyKey = typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey
    ? req.body.idempotencyKey
    : `extra-freeze-${traineeProfile.id}-${Date.now()}`;

  // Duplicate pending extra-freeze request for the same trainee+subscription.
  const dup = await prisma.subscriptionFreeze.findFirst({
    where: {
      traineeId: traineeProfile.id,
      subscriptionId: subscription.id,
      isExtra: true,
      status: freezeService.FREEZE_STATUS.PENDING,
    },
  });
  if (dup) {
    throw new AppError('يوجد طلب تجميد إضافي قيد المراجعة بالفعل', 409, 'DUPLICATE_PENDING_REQUEST');
  }

  // Create the linked PaymentRequest FIRST (the transaction record).
  const paymentRequest = await prisma.paymentRequest.create({
    data: {
      traineeId: traineeProfile.id,
      packageId: subscription.packageId,
      amount: freezeService.EXTRA_FREEZE_PRICE,
      paymentMethod: typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : 'vodafone_cash',
      note: 'تجميد إضافي 14 يوماً (14 ج.م)',
      status: 'pending',
      idempotencyKey,
    },
  });

  // Then create the freeze request linked to the payment.
  const gymLink = await freezeService.getGymForTrainee(traineeProfile.id);
  const coachId = await freezeService.getCoachForTrainee(traineeProfile.id);

  const freeze = await prisma.subscriptionFreeze.create({
    data: {
      subscriptionId: subscription.id,
      traineeId: traineeProfile.id,
      requestedById: req.user.id,
      gymId: gymLink?.gym?.id || null,
      coachId,
      reason: reason || 'تجميد إضافي مدفوع',
      status: freezeService.FREEZE_STATUS.PENDING,
      durationDays: freezeService.FREEZE_DURATION_DAYS,
      isExtra: true,
      extraAmount: freezeService.EXTRA_FREEZE_PRICE,
      extraStatus: 'pending',
      extraPaymentRequestId: paymentRequest.id,
    },
  });

  const { userId: approverUserId, role } = await freezeService.resolveApproverUser(freeze);
  await prisma.subscriptionFreeze.update({ where: { id: freeze.id }, data: { approverRole: role } });
  await notifyApproverExtra(freeze, approverUserId);

  await cacheService.invalidateFreezeForTrainee(traineeProfile.id);

  success(res, { freezeId: freeze.id, paymentRequestId: paymentRequest.id }, 'تم رفع طلب التجميد الإضافي', 201);
});

/** Notify the correct approver about an extra freeze payment request. */
async function notifyApproverExtra(freeze, approverUserId) {
  const notificationService = require('../services/notification.service');
  try {
    const trainee = await prisma.traineeProfile.findUnique({
      where: { id: freeze.traineeId },
      include: { user: { select: { name: true } } },
    });
    await notificationService.notifyUser({
      userId: approverUserId,
      title: 'طلب تجميد إضافي (14 ج.م)',
      message: `${trainee?.user?.name || 'متدرب'} يطلب تجميداً إضافياً مدفوعاً بمبلغ ${freezeService.EXTRA_FREEZE_PRICE} ج.م — بانتظار مراجعتك.`,
      category: 'memberships',
      priority: 'high',
      actionUrl: '/owner-freezes.html',
      metadata: { type: 'freeze_extra_request', freezeId: freeze.id, paymentRequestId: freeze.extraPaymentRequestId },
    });
  } catch (err) {
    console.error('[Freeze] extra approver notify failed:', err.message);
  }
}

/**
 * POST /freeze/:id/unfreeze — trainee ends their own active freeze early.
 */
const earlyUnfreeze = asyncHandler(async (req, res) => {
  const freeze = await freezeService.earlyUnfreeze({ user: req.user, freezeId: req.params.id, io: req.io });
  success(res, freeze, 'تم إنهاء التجميد مبكراً — اشتراكك نشط');
});

// ==================== OWNER / SUPER-OWNER (APPROVALS) ====================

/**
 * GET /owner/freezes — freeze requests of the owner's OWN gym.
 * The gym is resolved server-side (never client-supplied) for scope safety.
 */
const getOwnerFreezes = asyncHandler(async (req, res) => {
  if (!['owner', 'super_owner'].includes(req.user.role)) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  const gyms = await prisma.gym.findMany({
    where: req.user.role === 'super_owner' ? undefined : { ownerId: req.user.id },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  const gymIds = gyms.map((g) => g.id);

  if (req.user.role !== 'super_owner' && gymIds.length === 0) {
    return success(res, { items: [], total: 0, page: 1, limit: 50, hasMore: false }, 'لا يوجد جيم');
  }

  const { page, limit, skip, take } = parsePagination(req.query);
  const filter = { status: req.query.status || 'all', page, limit, gymId: req.query.gymId || 'all' };
  const scopeId = req.user.role === 'super_owner' ? 'all-gyms' : gymIds.join(',');
  const cacheKey = cacheService.keys.freezeList('gym', scopeId, filterHash(filter));

  const payload = await cacheService.getOrSet(
    cacheKey,
    async () => {
      const baseWhere = req.user.role === 'super_owner' ? {} : { gymId: { in: gymIds } };
      const where = buildFreezeWhere(req.query, req.user.role === 'super_owner' ? 'super' : 'gym');
      if (req.user.role !== 'super_owner') delete where.gymId; // never accept client gymId for owners
      Object.assign(where, baseWhere);
      const [items, total] = await Promise.all([
        prisma.subscriptionFreeze.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: freezeInclude }),
        prisma.subscriptionFreeze.count({ where }),
      ]);
      return { items, total, page, limit, hasMore: page * take < total };
    },
    cacheService.FREEZE_LIST_TTL,
  );

  success(res, payload.items, 'طلبات التجميد', 200, { page: payload.page, limit: payload.limit, total: payload.total, hasMore: payload.hasMore });
});

/**
 * GET /owner/freezes/:id — full freeze detail (approver scope enforced).
 */
const getFreezeDetail = asyncHandler(async (req, res) => {
  const freeze = await prisma.subscriptionFreeze.findUnique({ where: { id: req.params.id }, include: freezeInclude });
  if (!freeze) throw new AppError('طلب التجميد غير موجود', 404, 'NOT_FOUND');

  if (req.user.role === 'owner') {
    const gyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    const gymIds = gyms.map((g) => g.id);
    if (freeze.gymId && !gymIds.includes(freeze.gymId)) throw new AppError('Access denied', 403, 'GYM_SCOPE_DENIED');
    if (!freeze.gymId) throw new AppError('Access denied — independent trainee request not in your scope', 403, 'GYM_SCOPE_DENIED');
  }

  success(res, freeze, 'تفاصيل طلب التجميد');
});

/**
 * POST /owner/freezes/:id/approve — correct approver only.
 */
const approveFreeze = asyncHandler(async (req, res) => {
  const freeze = await freezeService.approveFreeze({ approverUser: req.user, freezeId: req.params.id, io: req.io });
  success(res, freeze, 'تمت الموافقة على التجميد وتفعيله');
});

/**
 * POST /owner/freezes/:id/reject — correct approver only.
 */
const rejectFreeze = asyncHandler(async (req, res) => {
  const reason = typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim().slice(0, 500) : null;
  const freeze = await freezeService.rejectFreeze({ approverUser: req.user, freezeId: req.params.id, rejectionReason: reason, io: req.io });
  success(res, freeze, 'تم رفض طلب التجميد');
});

// ==================== SUPER-OWNER PLATFORM DASHBOARD ====================

/**
 * GET /super-owner/freezes — platform-wide freeze management with filters
 * (gym, coach, trainee, plan, status, date).
 */
const getSuperOwnerFreezes = asyncHandler(async (req, res) => {
  if (req.user.role !== 'super_owner') throw new AppError('Access denied', 403, 'FORBIDDEN');

  const { page, limit, skip, take } = parsePagination(req.query);
  const filter = {
    status: req.query.status || 'all',
    gymId: req.query.gymId || 'all',
    coachId: req.query.coachId || 'all',
    traineeId: req.query.traineeId || 'all',
    planId: req.query.planId || 'all',
    from: req.query.from || 'all',
    to: req.query.to || 'all',
    page,
    limit,
  };
  const cacheKey = cacheService.keys.freezeList('super', 'all', filterHash(filter));

  const payload = await cacheService.getOrSet(
    cacheKey,
    async () => {
      const where = buildFreezeWhere(req.query, 'super');
      if (req.query.coachId) where.coachId = req.query.coachId;
      if (req.query.traineeId) where.traineeId = req.query.traineeId;
      if (req.query.planId) where.subscription = { packageId: req.query.planId };

      const [items, total] = await Promise.all([
        prisma.subscriptionFreeze.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: freezeInclude }),
        prisma.subscriptionFreeze.count({ where }),
      ]);
      return { items, total, page, limit, hasMore: page * take < total };
    },
    cacheService.FREEZE_LIST_TTL,
  );

  success(res, payload.items, 'طلبات التجميد (منصة)', 200, { page: payload.page, limit: payload.limit, total: payload.total, hasMore: payload.hasMore });
});

// ==================== COACH (READ-ONLY VISIBILITY) ====================

/**
 * GET /coach/freezes — coach sees the freeze state of THEIR trainee list
 * (no approval power).
 */
const getCoachTraineeFreezes = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const links = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfile.id, status: 'active' },
    select: { traineeId: true, trainee: { select: { userId: true, user: { select: { name: true } } } } },
  });
  const traineeIds = links.map((l) => l.traineeId);

  const activeFreezes = traineeIds.length
    ? await prisma.subscriptionFreeze.findMany({
        where: {
          traineeId: { in: traineeIds },
          status: { in: [freezeService.FREEZE_STATUS.ACTIVE, 'frozen'] },
        },
        select: { id: true, traineeId: true, frozenAt: true, endsAt: true, isExtra: true, durationDays: true, status: true },
      })
    : [];

  success(res, {
    freezes: activeFreezes.map((f) => ({
      freezeId: f.id,
      traineeId: f.traineeId,
      status: f.status,
      frozenAt: f.frozenAt,
      endsAt: f.endsAt,
      remainingDays: f.endsAt ? Math.max(0, Math.floor((f.endsAt.getTime() - Date.now()) / 86400000)) : null,
      isExtra: f.isExtra,
    })),
  }, 'حالة التجميد لمتدربيك');
});

module.exports = {
  getMyFreezeStatus,
  requestFreeze,
  requestExtraFreezePayment,
  earlyUnfreeze,
  getOwnerFreezes,
  getFreezeDetail,
  approveFreeze,
  rejectFreeze,
  getSuperOwnerFreezes,
  getCoachTraineeFreezes,
};