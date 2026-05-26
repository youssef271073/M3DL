const { getTraineeProfileForUser, traineeHasActiveSubscription } = require('../utils/access');

const requireActiveSubscription = async (req, res, next) => {
  try {
    // Only check subscription for trainees
    if (!req.user || req.user.role !== 'trainee') {
      return next();
    }

    const traineeProfile = await getTraineeProfileForUser(req.user.id);
    if (!traineeProfile) {
      return res.status(404).json({ message: 'Trainee profile not found' });
    }

    const active = await traineeHasActiveSubscription(traineeProfile.id);
    if (!active) {
      return res.status(402).json({
        message: 'Active subscription required',
        code: 'SUBSCRIPTION_REQUIRED',
      });
    }

    req.traineeProfile = traineeProfile;
    next();
  } catch (err) {
    console.error('SUBSCRIPTION_GATE_ERROR:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = { requireActiveSubscription };