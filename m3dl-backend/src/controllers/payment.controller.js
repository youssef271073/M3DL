const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { successWithClientFields } = require('../utils/clientResponse');
const { getTraineeProfileForUser } = require('../utils/access');
const { getSubscriptionStatusForTrainee } = require('../services/subscription.service');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');

const normalizeString = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s || null;
};

const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const addMonths = (date, months) => {
  const result = new Date(date);
  const d = result.getDate();
  result.setMonth(result.getMonth() + Number(months || 1));
  if (result.getDate() !== d) {
    result.setDate(0);
  }
  return result;
};

// ==================== PACKAGES ====================

const createPackage = asyncHandler(async (req, res) => {
  const { name, nameAr, months, price, hasCoach, features, maxTrainees, description } = req.body;

  const pkg = await prisma.subscriptionPackage.create({
    data: {
      name: normalizeString(name),
      nameAr: normalizeString(nameAr),
      months: normalizeNumber(months) || 1,
      price: normalizeNumber(price) || 0,
      hasCoach: !!hasCoach,
      features: Array.isArray(features) ? features : [],
      maxTrainees: normalizeNumber(maxTrainees),
      description: normalizeString(description),
      isActive: true,
    },
  });

  // Phase 4 — a new active package changes the public packages catalog.
  try {
    await cacheService.invalidatePublicCatalog('packages');
  } catch (cacheErr) {
    console.error('[Phase 4] packages catalog invalidation failed:', cacheErr.message);
  }

  success(res, pkg, 'Package created', 201);
});

// Super Owner: edit an existing package (price, name, duration, features...).
// Price changes are global — they affect every trainee's catalog — so this is
// restricted to super_owner at the route level.
const updatePackage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, nameAr, months, price, hasCoach, features, maxTrainees, description, isActive } = req.body;

  const existing = await prisma.subscriptionPackage.findUnique({ where: { id } });
  if (!existing) throw new AppError('Package not found', 404, 'NOT_FOUND');

  const data = {};
  if (name !== undefined) data.name = normalizeString(name);
  if (nameAr !== undefined) data.nameAr = normalizeString(nameAr);
  if (months !== undefined) data.months = normalizeNumber(months) || existing.months;
  if (price !== undefined) data.price = normalizeNumber(price) ?? existing.price;
  if (hasCoach !== undefined) data.hasCoach = !!hasCoach;
  if (features !== undefined) data.features = Array.isArray(features) ? features : existing.features;
  if (maxTrainees !== undefined) data.maxTrainees = normalizeNumber(maxTrainees);
  if (description !== undefined) data.description = normalizeString(description);
  if (isActive !== undefined) data.isActive = !!isActive;

  const pkg = await prisma.subscriptionPackage.update({ where: { id }, data });

  try {
    await cacheService.invalidatePublicCatalog('packages');
  } catch (cacheErr) {
    console.error('[Phase 4] packages catalog invalidation failed:', cacheErr.message);
  }

  success(res, pkg, 'Package updated');
});

// Super Owner: soft-delete (deactivate) a package so it leaves the catalog
// without breaking historical subscriptions/payments that reference it.
const deletePackage = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.subscriptionPackage.findUnique({ where: { id } });
  if (!existing) throw new AppError('Package not found', 404, 'NOT_FOUND');

  const pkg = await prisma.subscriptionPackage.update({
    where: { id },
    data: { isActive: false },
  });

  try {
    await cacheService.invalidatePublicCatalog('packages');
  } catch (cacheErr) {
    console.error('[Phase 4] packages catalog invalidation failed:', cacheErr.message);
  }

  success(res, pkg, 'Package deactivated');
});

const getPackages = asyncHandler(async (req, res) => {
  // Phase 4 — public catalog of active subscription packages (any authenticated
  // user; no PII in the key). Admin package writes invalidate AFTER commit.
  // Super Owner management view: ?all=1 also returns deactivated packages so
  // they can be re-activated / edited from the subscriptions dashboard.
  const wantAll = req.query.all === '1' && req.user && req.user.role === 'super_owner';

  const packages = wantAll
    ? await prisma.subscriptionPackage.findMany({ orderBy: { price: 'asc' } })
    : await cacheService.getOrSet(
        cacheService.keys.publicCatalog('packages'),
        async () => prisma.subscriptionPackage.findMany({
          where: { isActive: true },
          orderBy: { price: 'asc' },
        }),
        cacheService.PACKAGES_TTL
      );

  // Per-user prices set by the super owner (AppSettings key/value). Attached
  // per request on top of the shared cache so the catalog stays cacheable.
  let myPrices = null;
  if (req.user) {
    try {
      const row = await prisma.appSettings.findUnique({ where: { key: `user.prices:${req.user.id}` } });
      if (row) myPrices = JSON.parse(row.value);
    } catch (priceErr) {
      console.warn('[packages] customPrices read failed:', priceErr.message);
    }
  }
  const withMyPrice = myPrices
    ? packages.map((p) => ({ ...p, myPrice: myPrices[p.id] != null ? myPrices[p.id] : null }))
    : packages;

  success(res, withMyPrice, 'Packages loaded');
});

// ==================== PAYMENT REQUESTS ====================

const createPaymentRequest = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { packageId, paymentMethod, note, transactionId, screenshot, idempotencyKey } = req.body;

  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  const pkg = await prisma.subscriptionPackage.findFirst({
    where: { id: packageId, isActive: true },
  });

  if (!pkg) throw new AppError('Package not found', 404, 'NOT_FOUND');

  // Fix #4 (HIGH): idempotent creation. A double-click / refresh within a short
  // window (or a repeat of the same idempotencyKey) must NOT create a duplicate
  // pending request. A duplicate recent request is returned as the existing one.
  const DUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - DUP_WINDOW_MS);

  let existingPending = null;
  if (idempotencyKey) {
    existingPending = await prisma.paymentRequest.findFirst({
      where: { traineeId: traineeProfile.id, idempotencyKey: String(idempotencyKey) },
      include: { package: true },
    });
  } else {
    existingPending = await prisma.paymentRequest.findFirst({
      where: {
        traineeId: traineeProfile.id,
        status: 'pending',
        packageId: pkg.id,
        amount: pkg.price,
        createdAt: { gte: fiveMinutesAgo },
      },
      include: { package: true },
    });
  }

  if (existingPending) {
    // Idempotent hit: return the already-created request with 200 (not 201).
    return success(res, existingPending, 'Existing payment request returned');
  }

  const request = await prisma.paymentRequest.create({
    data: {
      traineeId: traineeProfile.id,
      packageId: pkg.id,
      paymentMethod: normalizeString(paymentMethod) || 'vodafone_cash',
      transactionId: normalizeString(transactionId),
      screenshot: normalizeString(screenshot),
      note: normalizeString(note),
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
      status: 'pending',
      amount: pkg.price,
    },
    include: { package: true },
  });

  // Phase 3 — a new pending payment changes the owner dashboard V2 pending
  // payments / financial pending payout. Invalidate AFTER the DB commit.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] payment cache invalidation failed:', cacheErr.message);
  }

  success(res, request, 'Payment request created', 201);
});

const getPaymentRequests = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {};
  if (status) where.status = status;

  // Fix #3 (CRITICAL): scope an owner/super_owner's view to payment requests
  // belonging to trainees of the gyms they manage.
  if (['owner', 'super_owner'].includes(req.user.role)) {
    if (req.user.role !== 'super_owner') {
      const { getOwnerGymIds } = require('../middlewares/scopeGuard');
      const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
      const gymTrainees = gymIds.length
        ? await prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } })
        : [];
      const traineeIds = gymTrainees.map(t => t.traineeId);
      where.traineeId = { in: traineeIds };
    }
    // super_owner sees all gyms (no extra filter).
  }

  const [requests, total] = await Promise.all([
    prisma.paymentRequest.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        package: true,
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.paymentRequest.count({ where }),
  ]);

  success(res, requests, 'Payment requests loaded', 200, {
    page, limit, total,
    hasMore: page * take < total,
    pages: Math.ceil(total / take),
  });
});

const getMyPaymentRequests = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  const { page, limit, skip, take } = parsePagination(req.query);

  const [requests, total] = await Promise.all([
    prisma.paymentRequest.findMany({
      where: { traineeId: traineeProfile.id },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { package: true, subscription: true },
    }),
    prisma.paymentRequest.count({ where: { traineeId: traineeProfile.id } }),
  ]);

  success(res, requests, 'My payment requests loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

// ==================== PAYMENT APPROVAL/REJECTION ====================

const approvePayment = asyncHandler(async (req, res) => {
  const request = await prisma.paymentRequest.findUnique({
    where: { id: req.params.id },
    include: { package: true, trainee: true },
  });

  if (!request) throw new AppError('Payment request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') {
    throw new AppError('Payment request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  // Fix #3 (CRITICAL): owner may only approve payment requests for trainees of
  // their own gym. Super_owner bypasses gym scoping.
  const { assertOwnerCanAccessPayment } = require('../middlewares/scopeGuard');
  await assertOwnerCanAccessPayment(req.user.id, req.user.role, request);

  const startsAt = new Date();
  const endsAt = addMonths(startsAt, request.package.months);

  // Deactivate old subscriptions
  await prisma.subscription.updateMany({
    where: { traineeId: request.traineeId, isActive: true },
    data: { isActive: false },
  });

  const subscription = await prisma.subscription.create({
    data: {
      traineeId: request.traineeId,
      packageId: request.packageId,
      startsAt,
      endsAt,
      isActive: true,
      paymentRequestId: request.id,
    },
    include: { package: true },
  });

  const updatedRequest = await prisma.paymentRequest.update({
    where: { id: request.id },
    data: {
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  // Phase 2 — payment approved -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(request.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — payment approved -> subscription gate + dashboard V2 + financial
  // aggregates + super-owner aggregates are all stale (AFTER the DB commit).
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(request.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, {
    request: updatedRequest,
    subscription,
  }, 'Payment approved and subscription activated');
});

const rejectPayment = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const request = await prisma.paymentRequest.findUnique({
    where: { id: req.params.id },
  });

  if (!request) throw new AppError('Payment request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') {
    throw new AppError('Payment request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  // Fix #3 (CRITICAL): owner may only reject payment requests for trainees of
  // their own gym.
  const { assertOwnerCanAccessPayment } = require('../middlewares/scopeGuard');
  await assertOwnerCanAccessPayment(req.user.id, req.user.role, request);

  const updated = await prisma.paymentRequest.update({
    where: { id: request.id },
    data: {
      status: 'rejected',
      note: normalizeString(reason) || request.note,
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  // Phase 2 — payment rejected -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(request.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — payment rejected -> gate + dashboard V2 + financial aggregates stale.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(request.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Payment rejected');
});

// ==================== SUBSCRIPTION ====================

const getMySubscription = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  const subscription = await prisma.subscription.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const history = await prisma.paymentRequest.findMany({
    where: { 
      traineeId: traineeProfile.id,
      status: { in: ['approved', 'rejected'] },
    },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const now = new Date();
  const isExpired = subscription ? subscription.endsAt < now : true;

  if (subscription && isExpired && subscription.isActive) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { isActive: false },
    });
    // Phase 2 — subscription deactivated -> owner dashboard invalidated
    try {
      await cacheService.invalidateGymDashboardsForTrainee(traineeProfile.id);
    } catch (cacheErr) {
      console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
    }
    // Phase 3 — expiry processed -> the short-lived subscription gate must be
    // dropped immediately (never serve "hasActive=true" after deactivation).
    try {
      await cacheService.invalidateSubscriptionGateForTraineeProfile(traineeProfile.id);
    } catch (cacheErr) {
      console.error('[Phase 3] subscription gate invalidation failed:', cacheErr.message);
    }
  }

  success(res, {
    subscription,
    pendingRequest,
    history,
    status: {
      hasActiveSubscription: !!subscription && !isExpired,
      isExpired,
      hasPendingPayment: !!pendingRequest,
    },
  }, 'Subscription status loaded');
});

const getCurrentSubscription = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { subscription, pendingRequest, status } = await getSubscriptionStatusForTrainee(traineeProfile.id);

  const pkg = pendingRequest?.package || subscription?.package || null;

  const payload = {
    amountDue: pendingRequest?.amount ?? pkg?.price ?? 0,
    planName: pkg?.nameAr || pkg?.name || 'اشتراك في معضل',
    duration: pkg?.months ?? 1,
    planBadge: pkg?.name || 'معضل',
    isActive: status.hasActiveSubscription,
    hasPendingPayment: status.hasPendingPayment,
    subscriptionId: subscription?.id || null,
    packageId: pkg?.id || null,
    pendingRequestId: pendingRequest?.id || null,
  };

  successWithClientFields(res, payload, 'Current subscription loaded');
});

const submitVodafoneCash = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const body = req.body || {};

  const transactionCode = normalizeString(body.transactionCode);
  const transferAmount = normalizeNumber(body.transferAmount);
  const senderPhone = normalizeString(body.senderPhone);
  const packageId = normalizeString(body.packageId);

  if (!transactionCode) {
    throw new AppError('Transaction code is required', 400, 'VALIDATION_ERROR');
  }

  let pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const screenshotFile = req.files?.screenshot?.[0] || req.files?.paymentScreenshot?.[0];
  const screenshotData = screenshotFile
    ? `data:${screenshotFile.mimetype};base64,${screenshotFile.buffer.toString('base64')}`
    : null;

  const paymentNote = [
    senderPhone ? `Sender phone: ${senderPhone}` : null,
    transferAmount ? `Transfer amount: ${transferAmount}` : null,
  ].filter(Boolean).join(' | ');

  if (pendingRequest) {
    pendingRequest = await prisma.paymentRequest.update({
      where: { id: pendingRequest.id },
      data: {
        transactionId: transactionCode,
        paymentMethod: 'vodafone_cash',
        amount: transferAmount || pendingRequest.amount,
        screenshot: screenshotData || pendingRequest.screenshot,
        note: paymentNote || pendingRequest.note,
      },
      include: { package: true },
    });
  } else {
    let pkg = null;
    if (packageId) {
      pkg = await prisma.subscriptionPackage.findFirst({
        where: { id: packageId, isActive: true },
      });
    }
    if (!pkg) {
      pkg = await prisma.subscriptionPackage.findFirst({
        where: { isActive: true },
        orderBy: { price: 'asc' },
      });
    }
    if (!pkg) {
      throw new AppError('No subscription package available', 404, 'NOT_FOUND');
    }

    pendingRequest = await prisma.paymentRequest.create({
      data: {
        traineeId: traineeProfile.id,
        packageId: pkg.id,
        paymentMethod: 'vodafone_cash',
        transactionId: transactionCode,
        screenshot: screenshotData,
        note: paymentNote,
        status: 'pending',
        amount: transferAmount || pkg.price,
      },
      include: { package: true },
    });
  }

  // Phase 3 — a new/updated pending payment changes dashboard V2 pending counts
  // + financial pending payout. Invalidate AFTER the DB commit.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] payment cache invalidation failed:', cacheErr.message);
  }

  success(res, pendingRequest, 'Vodafone Cash payment submitted', 201);
});

// ==================== REFUND (New Feature) ====================

const requestRefund = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { subscriptionId, reason } = req.body;

  const subscription = await prisma.subscription.findFirst({
    where: { 
      id: subscriptionId,
      traineeId: traineeProfile.id,
      isActive: true,
    },
    include: { package: true },
  });

  if (!subscription) {
    throw new AppError('Active subscription not found', 404, 'NOT_FOUND');
  }

  const existingRefund = await prisma.refundRequest.findFirst({
    where: { subscriptionId, status: 'pending' },
  });

  if (existingRefund) {
    throw new AppError('You already have a pending refund request', 400, 'PENDING_REFUND_EXISTS');
  }

  const refund = await prisma.refundRequest.create({
    data: {
      subscriptionId,
      traineeId: traineeProfile.id,
      reason: normalizeString(reason),
      amount: subscription.package.price,
      status: 'pending',
    },
    include: { subscription: { include: { package: true } } },
  });

  // Phase 2 — refund requested -> pendingRefunds changed on owner dashboard
  try {
    await cacheService.invalidateGymDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  success(res, refund, 'Refund request created', 201);
});

const getRefundRequests = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = {};
  if (status) where.status = status;

  // Fix #3 (CRITICAL): scope an owner/super_owner's refund view to trainees of
  // the gyms they manage (same rule as payment requests).
  if (['owner', 'super_owner'].includes(req.user.role) && req.user.role !== 'super_owner') {
    const { getOwnerGymIds } = require('../middlewares/scopeGuard');
    const gymIds = await getOwnerGymIds(req.user.id, req.user.role);
    const gymTrainees = gymIds.length
      ? await prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { traineeId: true } })
      : [];
    const traineeIds = gymTrainees.map(t => t.traineeId);
    where.traineeId = { in: traineeIds };
  }

  const [refunds, total] = await Promise.all([
    prisma.refundRequest.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        subscription: { include: { package: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.refundRequest.count({ where }),
  ]);

  success(res, refunds, 'Refund requests loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const approveRefund = asyncHandler(async (req, res) => {
  const refund = await prisma.refundRequest.findUnique({
    where: { id: req.params.id },
    include: { subscription: true },
  });

  if (!refund) throw new AppError('Refund request not found', 404, 'NOT_FOUND');
  if (refund.status !== 'pending') {
    throw new AppError('Refund request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  // Task 2 (IDOR): owner may only approve refunds for trainees of their own gym.
  const { assertOwnerCanAccessTrainee } = require('../middlewares/scopeGuard');
  if (['owner', 'super_owner'].includes(req.user.role) && refund.traineeId) {
    await assertOwnerCanAccessTrainee({ ownerUserId: req.user.id, role: req.user.role, traineeId: refund.traineeId });
  }

  // Deactivate subscription
  await prisma.subscription.update({
    where: { id: refund.subscriptionId },
    data: { isActive: false },
  });

  const updatedRefund = await prisma.refundRequest.update({
    where: { id: refund.id },
    data: {
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  // Phase 2 — refund approved (subscription deactivated) -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(refund.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 5 — deactivating the subscription also changes the trainee's
  // subscription gate, the financial aggregates and the dashboard V2 / legacy
  // dashboards. After the DB commit; cache failures never break the response.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(refund.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 5] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, updatedRefund, 'Refund approved and subscription cancelled');
});

const rejectRefund = asyncHandler(async (req, res) => {
  const { note } = req.body;
  const refund = await prisma.refundRequest.findUnique({
    where: { id: req.params.id },
    include: { subscription: true },
  });

  if (!refund) throw new AppError('Refund request not found', 404, 'NOT_FOUND');
  if (refund.status !== 'pending') {
    throw new AppError('Refund request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  // Task 2 (IDOR): owner may only reject refunds for trainees of their own gym.
  const { assertOwnerCanAccessTrainee } = require('../middlewares/scopeGuard');
  if (['owner', 'super_owner'].includes(req.user.role) && refund.traineeId) {
    await assertOwnerCanAccessTrainee({ ownerUserId: req.user.id, role: req.user.role, traineeId: refund.traineeId });
  }

  const updated = await prisma.refundRequest.update({
    where: { id: refund.id },
    data: {
      status: 'rejected',
      note: normalizeString(note),
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  // Phase 2 — refund rejected -> pendingRefunds changed on owner dashboard
  try {
    await cacheService.invalidateGymDashboardsForTrainee(refund.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Refund rejected');
});

// ==================== ANALYTICS (Admin) ====================

/** Phase 4 — normalized hash so distinct analytics date windows never collide. */
function analyticsRangeHash(startDate, endDate) {
  return require('crypto')
    .createHash('sha256')
    .update(JSON.stringify({ start: startDate || 'all', end: endDate || 'all' }))
    .digest('hex')
    .slice(0, 8);
}

const getPaymentAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  // Phase 4 — aggregate only (no payment rows are cached). Key lives under the
  // m3dl:financial:global: prefix, so every existing financial/payment write
  // already invalidates it via invalidateFinancialForGym.
  const payload = await cacheService.getOrSet(
    cacheService.keys.paymentAnalytics() + ':' + analyticsRangeHash(startDate, endDate),
    async () => {
      const where = {};
      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) where.createdAt.gte = new Date(startDate);
        if (endDate) where.createdAt.lte = new Date(endDate);
      }

      const [totalRevenue, totalRequests, approvedCount, rejectedCount, pendingCount] = await Promise.all([
        prisma.paymentRequest.aggregate({
          where: { ...where, status: 'approved' },
          _sum: { amount: true },
        }),
        prisma.paymentRequest.count({ where }),
        prisma.paymentRequest.count({ where: { ...where, status: 'approved' } }),
        prisma.paymentRequest.count({ where: { ...where, status: 'rejected' } }),
        prisma.paymentRequest.count({ where: { ...where, status: 'pending' } }),
      ]);

      const monthlyRevenue = await prisma.paymentRequest.groupBy({
        by: ['createdAt'],
        where: { status: 'approved', ...where },
        _sum: { amount: true },
      });

      return {
        totalRevenue: totalRevenue._sum.amount || 0,
        totalRequests,
        approvedCount,
        rejectedCount,
        pendingCount,
        monthlyRevenue,
      };
    },
    cacheService.FINANCIAL_TTL
  );

  success(res, payload, 'Payment analytics loaded');
});

module.exports = {
  createPackage,
  updatePackage,
  deletePackage,
  getPackages,
  createPaymentRequest,
  getPaymentRequests,
  getMyPaymentRequests,
  approvePayment,
  rejectPayment,
  getMySubscription,
  getCurrentSubscription,
  submitVodafoneCash,
  requestRefund,
  getRefundRequests,
  approveRefund,
  rejectRefund,
  getPaymentAnalytics,
};
