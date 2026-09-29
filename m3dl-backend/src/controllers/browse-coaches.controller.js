const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');

const browseCoaches = asyncHandler(async (req, res) => {
  const { gender, gymId } = req.query;

  // Determine scope based on user role
  let coachUserIds = [];

  if (req.user.role === 'trainee') {
    const traineeProfile = await prisma.traineeProfile.findUnique({
      where: { userId: req.user.id },
      include: { gymLinks: true },
    });

    if (!traineeProfile) {
      throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
    }

    if (traineeProfile.gymLinks.length > 0) {
      // Partner gym trainee: see all gym coaches
      const gymIds = traineeProfile.gymLinks.map(link => link.gymId);
      const gymCoaches = await prisma.gymCoach.findMany({
        where: { gymId: { in: gymIds } },
        select: { coachId: true },
      });
      const coachProfileIds = gymCoaches.map(gc => gc.coachId);
      const profiles = await prisma.coachProfile.findMany({
        where: { id: { in: coachProfileIds } },
        select: { userId: true },
      });
      coachUserIds = profiles.map(p => p.userId);
    } else {
      // Non-partner trainee: see volunteer coaches (no gym links)
      const volunteerProfiles = await prisma.coachProfile.findMany({
        where: { gymLinks: { none: {} } },
        select: { userId: true },
      });
      coachUserIds = volunteerProfiles.map(p => p.userId);
    }
  } else if (req.user.role === 'coach' || req.user.role === 'owner' || req.user.role === 'super_owner') {
    // Coaches/owners can browse all coaches
    const allProfiles = await prisma.coachProfile.findMany({
      select: { userId: true },
    });
    coachUserIds = allProfiles.map(p => p.userId);
  }

  // Apply gender filter
  const userWhere = {
    id: { in: coachUserIds },
    role: 'coach',
  };
  if (gender === 'male' || gender === 'female') {
    userWhere.gender = gender;
  }

  const { page, limit, skip, take } = parsePagination(req.query);
  const [coaches, total] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      skip,
      take,
      select: {
        id: true,
        name: true,
        email: true,
        gender: true,
        avatarUrl: true,
        coachProfile: {
          select: {
            id: true,
            createdAt: true,
            gymLinks: {
              select: {
                gym: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.user.count({ where: userWhere }),
  ]);

  // Attach average rating and review count for each coach (batched)
  const coachIds = coaches.map(c => c.id);
  const reviewAggs = coachIds.length > 0
    ? await prisma.coachReview.groupBy({
        by: ['coachId'],
        where: { coachId: { in: coachIds } },
        _avg: { rating: true },
        _count: true,
      })
    : [];
  const ratingMap = new Map();
  for (const agg of reviewAggs) {
    ratingMap.set(agg.coachId, {
      averageRating: agg._avg.rating || 0,
      reviewsCount: agg._count,
    });
  }

  const coachesWithRatings = coaches.map((coach) => {
    const rating = ratingMap.get(coach.id) || { averageRating: 0, reviewsCount: 0 };
    return {
      id: coach.id,
      name: coach.name,
      email: coach.email,
      gender: coach.gender,
      avatarUrl: coach.avatarUrl,
      specialization: coach.coachProfile?.gymLinks?.[0]?.gym?.name || 'مستقل',
      experience: null,
      averageRating: rating.averageRating,
      reviewsCount: rating.reviewsCount,
      linkedGyms: coach.coachProfile?.gymLinks?.map(gl => gl.gym) || [],
    };
  });

  success(res, coachesWithRatings, 'Coaches loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

module.exports = { browseCoaches };