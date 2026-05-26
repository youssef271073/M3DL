const prisma = require('../config/prisma');

// Get coach profile for user
const getCoachProfileForUser = async (userId) => {
  try {
    const coachProfile = await prisma.coachProfile.findFirst({
      where: {
        userId: userId
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });
    return coachProfile;
  } catch (error) {
    console.error('Error getting coach profile:', error);
    return null;
  }
};

// Get trainee profile for user
const getTraineeProfileForUser = async (userId) => {
  try {
    const traineeProfile = await prisma.traineeProfile.findFirst({
      where: {
        userId: userId
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });
    return traineeProfile;
  } catch (error) {
    console.error('Error getting trainee profile:', error);
    return null;
  }
};

// Check if trainee has active subscription
const traineeHasActiveSubscription = async (traineeId) => {
  try {
    const activeSubscription = await prisma.subscription.findFirst({
      where: {
        traineeId: traineeId,
        status: 'active',
        OR: [
          { endDate: { gte: new Date() } },
          { endDate: null }
        ]
      }
    });
    
    return !!activeSubscription;
  } catch (error) {
    console.error('Error checking subscription:', error);
    return false;
  }
};

// Check if coach can access trainee
const ensureCoachCanAccessTrainee = async (coachId, traineeId) => {
  try {
    const relation = await prisma.coachTrainee.findFirst({
      where: {
        coachId: coachId,
        traineeId: traineeId,
        status: 'active'
      }
    });
    
    return !!relation;
  } catch (error) {
    console.error('Error checking coach-trainee access:', error);
    return false;
  }
};

// Get coach profile with trainees
const getCoachProfileWithTrainees = async (userId) => {
  try {
    const coachProfile = await prisma.coachProfile.findFirst({
      where: {
        userId: userId
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        },
        coachTrainees: {
          where: {
            status: 'active'
          },
          include: {
            trainee: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true
                  }
                },
                subscriptions: {
                  where: {
                    status: 'active'
                  },
                  orderBy: {
                    createdAt: 'desc'
                  },
                  take: 1
                }
              }
            }
          }
        }
      }
    });
    
    return coachProfile;
  } catch (error) {
    console.error('Error getting coach profile with trainees:', error);
    return null;
  }
};

module.exports = {
  getCoachProfileForUser,
  getTraineeProfileForUser,
  traineeHasActiveSubscription,
  ensureCoachCanAccessTrainee,
  getCoachProfileWithTrainees
};
