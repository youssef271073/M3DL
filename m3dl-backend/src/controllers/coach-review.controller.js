const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');

const createReview = asyncHandler(async (req, res) => {
  const { coachId, rating, comment } = req.body;
  const traineeId = req.user.id;

  if (!coachId || !rating) {
    throw new AppError('coachId and rating are required', 400, 'VALIDATION_ERROR');
  }

  const ratingNum = Number(rating);
  if (ratingNum < 1 || ratingNum > 5 || !Number.isInteger(ratingNum)) {
    throw new AppError('Rating must be an integer between 1 and 5', 400, 'VALIDATION_ERROR');
  }

  // Verify coach exists and has coach role
  const coach = await prisma.user.findUnique({
    where: { id: coachId, role: 'coach' },
  });
  if (!coach) {
    throw new AppError('Coach not found', 404, 'NOT_FOUND');
  }

  // Verify trainee is linked to this coach
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeId },
  });
  if (!traineeProfile) {
    throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  }

  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: coachId },
  });
  if (!coachProfile) {
    throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  }

  const relation = await prisma.coachTrainee.findFirst({
    where: {
      coachId: coachProfile.id,
      traineeId: traineeProfile.id,
      status: 'active',
    },
  });
  if (!relation) {
    throw new AppError('You can only review coaches you are linked to', 403, 'ACCESS_DENIED');
  }

  // Upsert review (one per trainee-coach pair)
  const review = await prisma.coachReview.upsert({
    where: {
      coachId_traineeId: { coachId, traineeId },
    },
    update: { rating: ratingNum, comment: comment || null },
    create: {
      coachId,
      traineeId,
      rating: ratingNum,
      comment: comment || null,
    },
  });

  success(res, review, 'Review submitted', 201);
});

const getCoachReviews = asyncHandler(async (req, res) => {
  const { coachId } = req.params;

  const coach = await prisma.user.findUnique({
    where: { id: coachId, role: 'coach' },
  });
  if (!coach) {
    throw new AppError('Coach not found', 404, 'NOT_FOUND');
  }

  const reviews = await prisma.coachReview.findMany({
    where: { coachId },
    orderBy: { createdAt: 'desc' },
    include: {
      trainee: { select: { id: true, name: true, avatarUrl: true } },
    },
  });

  const aggregation = await prisma.coachReview.aggregate({
    where: { coachId },
    _avg: { rating: true },
    _count: true,
  });

  success(res, {
    reviews,
    averageRating: aggregation._avg.rating || 0,
    reviewsCount: aggregation._count,
  }, 'Reviews loaded');
});

module.exports = { createReview, getCoachReviews };