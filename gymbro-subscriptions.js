const GYMBRO_TRIAL_DAYS = 15;
const GYMBRO_PAYMENT_METHOD = "Vodafone Cash";
const GYMBRO_PAYMENT_PHONE = "01023877924";

const GYMBRO_PACKAGES = [
  { id: "solo_month", name: "Solo - شهر", type: "solo", months: 1, price: 50, hasCoach: false },
  { id: "solo_3", name: "Solo - 3 شهور", type: "solo", months: 3, price: 120, hasCoach: false },
  { id: "solo_6", name: "Solo - 6 شهور", type: "solo", months: 6, price: 220, hasCoach: false },
  { id: "solo_year", name: "Solo - سنة", type: "solo", months: 12, price: 400, hasCoach: false },

  { id: "coach_month", name: "With Coach - شهر", type: "coach", months: 1, price: 250, hasCoach: true },
  { id: "coach_3", name: "With Coach - 3 شهور", type: "coach", months: 3, price: 600, hasCoach: true },
  { id: "coach_6", name: "With Coach - 6 شهور", type: "coach", months: 6, price: 1000, hasCoach: true },
  { id: "coach_year", name: "With Coach - سنة", type: "coach", months: 12, price: 1800, hasCoach: true }
];

function getGymBroPackages() {
  return GYMBRO_PACKAGES.slice();
}

function getGymBroPackageById(packageId) {
  return GYMBRO_PACKAGES.find(function (item) {
    return String(item.id) === String(packageId);
  }) || null;
}

function isPartnerGymTrainee(trainee) {
  return !!(trainee && trainee.gymId);
}

function addDaysToIso(startIso, days) {
  const base = startIso ? new Date(startIso) : new Date();
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    now.setDate(now.getDate() + Number(days || 0));
    return now.toISOString();
  }

  base.setDate(base.getDate() + Number(days || 0));
  return base.toISOString();
}

function addMonthsToIso(startIso, months) {
  const base = startIso ? new Date(startIso) : new Date();
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    now.setMonth(now.getMonth() + Number(months || 0));
    return now.toISOString();
  }

  base.setMonth(base.getMonth() + Number(months || 0));
  return base.toISOString();
}

function getRemainingDays(endIso) {
  if (!endIso) return 0;

  const now = new Date();
  const end = new Date(endIso);

  if (Number.isNaN(end.getTime())) return 0;

  const diffMs = end.getTime() - now.getTime();
  if (diffMs <= 0) return 0;

  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function ensurePaymentRequestsShape(db) {
  if (!db.paymentRequests || !Array.isArray(db.paymentRequests)) {
    db.paymentRequests = [];
  }
}

function buildDefaultSoloTrialSubscription() {
  const trialStartedAt = new Date().toISOString();

  return {
    isTrial: true,
    trialStartedAt: trialStartedAt,
    trialEndsAt: addDaysToIso(trialStartedAt, GYMBRO_TRIAL_DAYS),
    trialDays: GYMBRO_TRIAL_DAYS,
    paymentStatus: "trial",
    packageId: "",
    label: "Free Trial",
    monthsCount: 0,
    monthlyPrice: 0,
    totalPrice: 0,
    hasCoach: false,
    paymentMethod: GYMBRO_PAYMENT_METHOD,
    paymentPhone: GYMBRO_PAYMENT_PHONE,
    isActive: true,
    isSuspended: false,
    startedAt: trialStartedAt,
    endsAt: addDaysToIso(trialStartedAt, GYMBRO_TRIAL_DAYS)
  };
}

function normalizeSubscriptionForTrainee(trainee) {
  const sub = trainee && trainee.subscription && typeof trainee.subscription === "object"
    ? trainee.subscription
    : {};

  const hasCoach = typeof sub.hasCoach === "boolean"
    ? sub.hasCoach
    : !!(trainee && (trainee.hasCoach || trainee.coachSlug));

  if (isPartnerGymTrainee(trainee)) {
    const monthsCount = Number(sub.monthsCount || 0);
    const totalPrice = Number(sub.totalPrice || 0);
    const monthlyPrice = Number(sub.monthlyPrice || 0);

    return {
      isTrial: false,
      isPartnerGym: true,
      isActive: sub.isActive !== false,
      isExpired: false,
      isPendingPayment: false,
      paymentStatus: sub.paymentStatus || "approved",
      trialDays: 0,
      trialEndsAt: null,
      trialRemainingDays: 0,
      packageId: sub.packageId || "",
      label: sub.label || (hasCoach ? "Partner Gym + Coach" : "Partner Gym بدون كوتش"),
      monthsCount: monthsCount,
      monthlyPrice: monthlyPrice,
      totalPrice: totalPrice,
      hasCoach: hasCoach,
      startedAt: sub.startedAt || trainee.createdAt || new Date().toISOString(),
      endsAt: sub.endsAt || null,
      paymentMethod: sub.paymentMethod || GYMBRO_PAYMENT_METHOD,
      isSuspended: !!sub.isSuspended
    };
  }

  const paymentStatus = sub.paymentStatus || "trial";
  const isSuspended = !!sub.isSuspended;

  if (paymentStatus === "approved") {
    const packageInfo = getGymBroPackageById(sub.packageId);

    if (packageInfo) {
      const startedAt = sub.startedAt || sub.approvedAt || new Date().toISOString();
      const endsAt = sub.endsAt || addMonthsToIso(startedAt, packageInfo.months);
      const expired = getRemainingDays(endsAt) <= 0;

      return {
        isTrial: false,
        isPartnerGym: false,
        isActive: !expired && !isSuspended,
        isExpired: expired,
        isPendingPayment: false,
        paymentStatus: "approved",
        trialDays: 0,
        trialEndsAt: null,
        trialRemainingDays: 0,
        packageId: packageInfo.id,
        label: packageInfo.name,
        monthsCount: packageInfo.months,
        monthlyPrice: Number((packageInfo.price / packageInfo.months).toFixed(2)),
        totalPrice: packageInfo.price,
        hasCoach: packageInfo.hasCoach,
        startedAt: startedAt,
        endsAt: endsAt,
        paymentMethod: sub.paymentMethod || GYMBRO_PAYMENT_METHOD,
        isSuspended: isSuspended
      };
    }
  }

  if (paymentStatus === "pending") {
    const packageInfo = getGymBroPackageById(sub.packageId);

    if (packageInfo) {
      return {
        isTrial: false,
        isPartnerGym: false,
        isActive: false,
        isExpired: false,
        isPendingPayment: true,
        paymentStatus: "pending",
        trialDays: 0,
        trialEndsAt: null,
        trialRemainingDays: 0,
        packageId: packageInfo.id,
        label: packageInfo.name,
        monthsCount: packageInfo.months,
        monthlyPrice: Number((packageInfo.price / packageInfo.months).toFixed(2)),
        totalPrice: packageInfo.price,
        hasCoach: packageInfo.hasCoach,
        startedAt: sub.startedAt || null,
        endsAt: null,
        paymentMethod: GYMBRO_PAYMENT_METHOD,
        isSuspended: false
      };
    }
  }

  const trialStartedAt = sub.trialStartedAt || sub.startedAt || trainee?.createdAt || new Date().toISOString();
  const trialEndsAt = sub.trialEndsAt || addDaysToIso(trialStartedAt, GYMBRO_TRIAL_DAYS);
  const trialRemainingDays = getRemainingDays(trialEndsAt);
  const trialExpired = trialRemainingDays <= 0;

  return {
    isTrial: true,
    isPartnerGym: false,
    isActive: !trialExpired,
    isExpired: trialExpired,
    isPendingPayment: false,
    paymentStatus: "trial",
    trialDays: GYMBRO_TRIAL_DAYS,
    trialEndsAt: trialEndsAt,
    trialRemainingDays: trialRemainingDays,
    packageId: "",
    label: "Free Trial",
    monthsCount: 0,
    monthlyPrice: 0,
    totalPrice: 0,
    hasCoach: false,
    startedAt: trialStartedAt,
    endsAt: trialEndsAt,
    paymentMethod: GYMBRO_PAYMENT_METHOD,
    isSuspended: false
  };
}

function getTraineeSubscriptionSummary(trainee) {
  return normalizeSubscriptionForTrainee(trainee);
}

function traineeNeedsSubscriptionGate(trainee) {
  const summary = getTraineeSubscriptionSummary(trainee);
  return !summary.isActive;
}

function getTraineeSubscriptionGateReason(trainee) {
  const summary = getTraineeSubscriptionSummary(trainee);

  if (summary.isPendingPayment) return "pending-payment";
  if (summary.isTrial && summary.isExpired) return "trial-expired";
  if (!summary.isTrial && summary.isExpired) return "subscription-expired";
  if (summary.isSuspended) return "suspended";
  if (!summary.isActive) return "inactive";
  return "active";
}

function createTraineePaymentRequest(traineeSlug, packageId) {
  const db = getGymBroDB();
  ensurePaymentRequestsShape(db);

  const trainee = db.trainees?.[traineeSlug];
  const packageInfo = getGymBroPackageById(packageId);

  if (!trainee || !packageInfo) {
    return {
      ok: false,
      message: "بيانات الدفع غير صحيحة."
    };
  }

  const existingPending = db.paymentRequests.find(function (item) {
    return item.traineeSlug === traineeSlug && item.status === "pending";
  });

  if (existingPending) {
    return {
      ok: false,
      message: "يوجد طلب دفع معلق بالفعل لهذا المتدرب."
    };
  }

  const requestId = "pay_" + Date.now() + "_" + Math.floor(Math.random() * 100000);

  const request = {
    id: requestId,
    traineeSlug: trainee.slug,
    traineeName: trainee.fullName || trainee.name || "Trainee",
    packageId: packageInfo.id,
    packageName: packageInfo.name,
    packageType: packageInfo.type,
    months: packageInfo.months,
    amount: packageInfo.price,
    paymentMethod: GYMBRO_PAYMENT_METHOD,
    paymentPhone: GYMBRO_PAYMENT_PHONE,
    status: "pending",
    requestedAt: new Date().toISOString(),
    approvedAt: null,
    approvedBy: null,
    assignedCoachSlug: null
  };

  db.paymentRequests.unshift(request);

  trainee.subscription = Object.assign({}, trainee.subscription || {}, {
    isTrial: false,
    paymentStatus: "pending",
    packageId: packageInfo.id,
    label: packageInfo.name,
    monthsCount: packageInfo.months,
    monthlyPrice: Number((packageInfo.price / packageInfo.months).toFixed(2)),
    totalPrice: packageInfo.price,
    hasCoach: packageInfo.hasCoach,
    paymentMethod: GYMBRO_PAYMENT_METHOD,
    paymentPhone: GYMBRO_PAYMENT_PHONE,
    isActive: false,
    isSuspended: false
  });

  saveGymBroDB(db);

  return {
    ok: true,
    request: request
  };
}