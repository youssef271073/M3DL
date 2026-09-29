const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

/**
 * Get owner's/trainee's payment methods
 * GET /owner/payment-methods
 * For trainees: finds the gym they belong to
 */
const getPaymentMethods = asyncHandler(async (req, res) => {
  let gymId;

  if (req.user.role === 'trainee') {
    // Find trainee's gym
    const traineeProfile = await prisma.traineeProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

    const gymTrainee = await prisma.gymTrainee.findFirst({
      where: { traineeId: traineeProfile.id },
      include: { gym: true },
    });
    if (!gymTrainee) throw new AppError('المتدرب غير مرتبط بأي جيم', 404, 'NO_GYM');
    gymId = gymTrainee.gymId;
  } else {
    const myGym = await prisma.gym.findFirst({
      where: { ownerId: req.user.id },
      orderBy: { createdAt: 'asc' },
    });
    if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
    gymId = myGym.id;
  }

  const methods = await prisma.paymentMethod.findMany({
    where: { gymId, isActive: true },
    orderBy: { createdAt: 'desc' },
  });

  // Parse details JSON
  const parsed = methods.map(m => ({ ...m, details: safeJsonParse(m.details) }));
  success(res, parsed, 'تم تحميل طرق الدفع');
});

/**
 * Create payment method
 * POST /owner/payment-methods
 */
const createPaymentMethod = asyncHandler(async (req, res) => {
  const { type, label, details } = req.body;
  if (!type || !['vodafone_cash', 'instapay'].includes(type)) {
    throw new AppError('نوع الدفع غير صالح', 400, 'VALIDATION');
  }

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const method = await prisma.paymentMethod.create({
    data: {
      gymId: myGym.id,
      type,
      label: label || type,
      details: JSON.stringify(details || {}),
    },
  });

  success(res, { ...method, details }, 'تم إضافة طريقة الدفع', 201);
});

/**
 * Update payment method
 * PUT /owner/payment-methods/:id
 */
const updatePaymentMethod = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { type, label, details, isActive } = req.body;

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const method = await prisma.paymentMethod.findFirst({ where: { id, gymId: myGym.id } });
  if (!method) throw new AppError('طريقة الدفع غير موجودة', 404, 'NOT_FOUND');

  const updated = await prisma.paymentMethod.update({
    where: { id },
    data: {
      type: type || method.type,
      label: label !== undefined ? label : method.label,
      details: details ? JSON.stringify(details) : method.details,
      isActive: isActive !== undefined ? isActive : method.isActive,
    },
  });

  success(res, { ...updated, details: safeJsonParse(updated.details) }, 'تم تحديث طريقة الدفع');
});

/**
 * Delete payment method
 * DELETE /owner/payment-methods/:id
 */
const deletePaymentMethod = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const method = await prisma.paymentMethod.findFirst({ where: { id, gymId: myGym.id } });
  if (!method) throw new AppError('طريقة الدفع غير موجودة', 404, 'NOT_FOUND');

  await prisma.paymentMethod.delete({ where: { id } });
  success(res, null, 'تم حذف طريقة الدفع');
});

function safeJsonParse(str) {
  try { return JSON.parse(str); } catch { return str || {}; }
}

module.exports = { getPaymentMethods, createPaymentMethod, updatePaymentMethod, deletePaymentMethod };