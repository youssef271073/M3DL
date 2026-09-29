const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

/**
 * Global search for Owner
 * GET /owner/search?q=term
 */
const globalSearch = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) {
    throw new AppError('يرجى إدخال على الأقل حرفين للبحث', 400, 'VALIDATION');
  }

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  const term = q.trim();
  const results = {};

  // Search members (trainees)
  const gymTrainees = await prisma.gymTrainee.findMany({
    where: { gymId: myGym.id },
    include: {
      trainee: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      },
    },
  });
  results.members = gymTrainees
    .filter(gt => 
      gt.trainee.user.name.toLowerCase().includes(term.toLowerCase()) ||
      gt.trainee.user.email.toLowerCase().includes(term.toLowerCase()) ||
      (gt.trainee.user.phone && gt.trainee.user.phone.includes(term))
    )
    .map(gt => ({
      id: gt.trainee.user.id,
      name: gt.trainee.user.name,
      email: gt.trainee.user.email,
      phone: gt.trainee.user.phone,
      type: 'member',
      url: 'owner-trainees.html',
    }))
    .slice(0, 10);

  // Search coaches
  const gymCoaches = await prisma.gymCoach.findMany({
    where: { gymId: myGym.id },
    include: {
      coach: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      },
    },
  });
  results.coaches = gymCoaches
    .filter(gc =>
      gc.coach.user.name.toLowerCase().includes(term.toLowerCase()) ||
      gc.coach.user.email.toLowerCase().includes(term.toLowerCase())
    )
    .map(gc => ({
      id: gc.coach.user.id,
      name: gc.coach.user.name,
      email: gc.coach.user.email,
      type: 'coach',
      url: 'owner-coaches.html',
    }))
    .slice(0, 10);

  // Search plans
  results.plans = await prisma.plan.findMany({
    where: {
      createdById: req.user.id,
      OR: [
        { title: { contains: term } },
        { description: { contains: term } },
      ],
    },
    select: { id: true, title: true, description: true },
    take: 10,
  });
  results.plans = results.plans.map(p => ({ ...p, type: 'plan', url: 'coach-plans.html' }));

  // Search payment requests
  results.payments = await prisma.paymentRequest.findMany({
    where: {
      trainee: {
        gymLinks: { some: { gymId: myGym.id } },
      },
      OR: [
        { transactionId: { contains: term } },
        { note: { contains: term } },
      ],
    },
    select: { id: true, transactionId: true, amount: true, status: true },
    take: 10,
  });
  results.payments = results.payments.map(p => ({ ...p, type: 'payment', url: 'owner-financial.html' }));

  // Search conversations
  results.conversations = await prisma.chatMessage.findMany({
    where: {
      OR: [
        { senderId: req.user.id, message: { contains: term } },
        { receiverId: req.user.id, message: { contains: term } },
      ],
    },
    select: { id: true, message: true, senderId: true, receiverId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  results.conversations = results.conversations.map(c => ({ ...c, type: 'conversation', url: 'owner-chat.html' }));

  // Search branches
  results.branches = await prisma.branch.findMany({
    where: {
      gymId: myGym.id,
      OR: [
        { name: { contains: term } },
        { address: { contains: term } },
      ],
    },
    select: { id: true, name: true, address: true },
    take: 10,
  });
  results.branches = results.branches.map(b => ({ ...b, type: 'branch', url: 'owner-settings.html' }));

  success(res, results, 'نتائج البحث');
});

module.exports = { globalSearch };