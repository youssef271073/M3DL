const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { successWithClientFields } = require('../utils/clientResponse');
const { getDiscountForCode, FALLBACK_MONTHLY } = require('../constants/pricing');

const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const calculatePrice = asyncHandler(async (req, res) => {
  const { gymId, months, coachId, discountCode, role } = req.body;

  const monthsCount = normalizeNumber(months) || 1;
  const hasCoach = !!coachId;

  let pkg = await prisma.subscriptionPackage.findFirst({
    where: {
      months: monthsCount,
      hasCoach,
      isActive: true,
    },
    orderBy: { price: 'asc' },
  });

  let basePrice = pkg?.price;
  if (basePrice === null || basePrice === undefined) {
    const monthly = hasCoach ? FALLBACK_MONTHLY.coach : FALLBACK_MONTHLY.solo;
    basePrice = monthly * monthsCount;
  }

  let discountPercent = 0;
  let discountApplied = false;
  const discount = getDiscountForCode(discountCode);
  if (discount) {
    discountPercent = discount.percent;
    discountApplied = true;
  }

  const discountAmount = Math.round((basePrice * discountPercent) / 100);
  const price = Math.max(0, Math.round(basePrice - discountAmount));

  const payload = {
    price,
    basePrice: Math.round(basePrice),
    discountApplied,
    discountPercent,
    months: monthsCount,
    hasCoach,
    gymId: gymId || null,
    coachId: coachId || null,
    role: role || 'trainee',
    packageId: pkg?.id || null,
  };

  successWithClientFields(res, payload, 'Price calculated');
});

module.exports = { calculatePrice };
