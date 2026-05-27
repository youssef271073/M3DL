const express = require('express');
const { authMiddleware, allowRoles } = require('../middlewares/auth');
const { requireActiveSubscription } = require('../middlewares/subscription');

// Validation middlewares
const {
  registerValidation,
  loginValidation,
  exerciseValidation,
  planValidation,
  workoutLogValidation,
  paymentValidation,
} = require('../middlewares/validator');

// Controllers
const authController = require('../controllers/auth.controller');
const exerciseController = require('../controllers/exercise.controller');
const coachController = require('../controllers/coach.controller');
const planController = require('../controllers/plan.controller');
const workoutController = require('../controllers/workout.controller');
const dietController = require('../controllers/diet.controller');
const paymentController = require('../controllers/payment.controller');
const gymController = require('../controllers/gym.controller');
const chatController = require('../controllers/chat.controller');
const streakController = require('../controllers/streak.controller');
const ownerController = require('../controllers/owner.controller');
const traineeController = require('../controllers/trainee.controller');
const pricingController = require('../controllers/pricing.controller');
const notificationController = require('../controllers/notification.controller');
const { uploadPaymentProof } = require('../middlewares/upload');

const router = express.Router();

function withRole(role, handler) {
  return (req, res, next) => {
    req.query.role = role;
    return handler(req, res, next);
  };
}

function getGymsHandler(req, res, next) {
  if (req.query.active === 'true') {
    return gymController.getActiveGyms(req, res, next);
  }
  return authMiddleware(req, res, () => gymController.getMyGyms(req, res, next));
}

// ================= PUBLIC =================
router.get('/health', (req, res) => {
  res.json({ success: true, message: 'healthy', data: { time: new Date().toISOString() } });
});

// ================= AUTH =================
router.post('/auth/register', registerValidation, authController.register);
router.post('/auth/login', loginValidation, authController.login);
router.get('/auth/me', authMiddleware, authController.getMe);
router.post('/auth/forgot-password', authController.forgotPassword);
router.post('/auth/verify-otp', authController.verifyOtp);
router.post('/auth/reset-password', authController.resetPassword);

// ================= PRICING =================
router.post('/pricing/calculate', pricingController.calculatePrice);

// ================= GYMS & COACHES (registration / lookup) =================
router.get('/gyms', getGymsHandler);
router.get('/coaches', gymController.getCoachesByGym);
router.get('/gyms/code/:code', gymController.getGymByCode);

// ================= GYM MANAGEMENT =================
router.post('/gyms', authMiddleware, allowRoles('owner', 'super_owner'), gymController.createGym);
router.get('/gyms/:id', authMiddleware, allowRoles('owner', 'super_owner'), gymController.getGymDetails);
router.put('/gyms/:id', authMiddleware, allowRoles('owner', 'super_owner'), gymController.updateGym);
router.post('/gym/coaches/link', authMiddleware, allowRoles('owner', 'super_owner'), gymController.linkCoachToGym);
router.post('/gym/coaches/unlink', authMiddleware, allowRoles('owner', 'super_owner'), gymController.unlinkCoachFromGym);
router.post('/gym/trainees/link', authMiddleware, allowRoles('owner', 'super_owner'), gymController.linkTraineeToGym);
router.get('/gym/volunteer-coaches', authMiddleware, allowRoles('owner', 'super_owner'), gymController.getVolunteerCoaches);

// ================= OWNER =================
router.get('/owner/dashboard', authMiddleware, allowRoles('owner', 'super_owner'), ownerController.getDashboard);
router.get('/owner/users', authMiddleware, allowRoles('owner', 'super_owner'), ownerController.getUsers);
router.get('/owner/users/:id', authMiddleware, allowRoles('owner', 'super_owner'), ownerController.getUserDetails);
router.get('/owner/coaches', authMiddleware, allowRoles('owner', 'super_owner'), withRole('coach', ownerController.getUsers));
router.get('/owner/trainees', authMiddleware, allowRoles('owner', 'super_owner'), withRole('trainee', ownerController.getUsers));
router.get('/owner/payment-requests/pending', authMiddleware, allowRoles('owner', 'super_owner'), ownerController.getPendingPayments);

// Super-owner aliases (same handlers)
router.get('/owners', authMiddleware, allowRoles('super_owner'), withRole('owner', ownerController.getUsers));
router.get('/super-owner/snapshot', authMiddleware, allowRoles('super_owner'), ownerController.getDashboard);

// ================= CHAT =================
router.post('/chat/messages', authMiddleware, chatController.sendMessage);
router.get('/chat/conversations', authMiddleware, chatController.getMyConversations);
router.get('/chat/conversations/:userId', authMiddleware, chatController.getConversation);
router.get('/chat/all', authMiddleware, allowRoles('owner', 'super_owner'), chatController.getAllChats);
router.delete('/chat/messages/:messageId', authMiddleware, chatController.deleteMessage);

// Owner read-only: coach ↔ trainee conversations in owner's gym(s)
router.get('/owner/chat/conversations', authMiddleware, allowRoles('owner', 'super_owner'), chatController.getOwnerConversations);
router.get('/owner/chat/conversation/:conversationId', authMiddleware, allowRoles('owner', 'super_owner'), chatController.getOwnerConversation);

// ================= STREAK =================
router.get('/streak/me', authMiddleware, allowRoles('trainee'), streakController.getMyStreak);
router.get('/streak/trainees', authMiddleware, allowRoles('coach'), streakController.getTraineesStreaks);
router.get('/streak/best-trainee', authMiddleware, allowRoles('coach'), streakController.getBestTrainee);
router.get('/streak/leaderboard/yearly', authMiddleware, streakController.getYearlyLeaderboard);
router.get('/streak/yearly-best', authMiddleware, allowRoles('coach'), streakController.getCoachYearlyBest);

// ================= EXERCISES =================
router.get('/exercises', authMiddleware, exerciseController.getExercises);
router.get('/exercises/:id', authMiddleware, exerciseController.getExercise);
router.post('/exercises', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), exerciseValidation, exerciseController.createExercise);
router.put('/exercises/:id', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), exerciseController.updateExercise);
router.delete('/exercises/:id', authMiddleware, allowRoles('owner', 'super_owner'), exerciseController.deleteExercise);

// ================= COACH =================
router.post('/coach/trainees', authMiddleware, allowRoles('coach'), coachController.linkTrainee);
router.get('/coach/trainees', authMiddleware, allowRoles('coach'), coachController.getMyTrainees);
router.get('/coach/dashboard', authMiddleware, allowRoles('coach'), coachController.getDashboard);

// ================= COACH - TRAINEE PLANS & LOGS =================
router.get('/coach/trainees/:traineeId/workout-logs', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), workoutController.getTraineeLogs);
router.get('/coach/trainees/:traineeId/diet', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), dietController.getTraineeDiet);

// ================= PLANS =================
router.post('/plans', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planValidation, planController.createPlan);
router.get('/plans', authMiddleware, planController.getPlans);
router.get('/plans/:id', authMiddleware, planController.getPlan);
router.put('/plans/:id', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.updatePlan);
router.delete('/plans/:id', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.deletePlan);
router.post('/plans/:planId/exercises', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.addExerciseToPlan);
router.post('/plans/:planId/assign', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.assignPlan);

// ================= TRAINEE - PROFILE & PLAN =================
router.put('/trainee/profile', authMiddleware, allowRoles('trainee'), traineeController.updateProfile);
router.get('/trainee/plan/current', authMiddleware, allowRoles('trainee'), traineeController.getCurrentPlan);

// ================= TRAINEE - WORKOUT =================
router.post('/workout-logs', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutLogValidation, workoutController.createWorkoutLog);
router.get('/trainee/workout-logs', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.getMyLogs);

// ================= TRAINEE - DIET =================
router.get('/trainee/diet', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.getMyDiet);
router.post('/diet/meals/:mealId/done', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.markMealDone);
router.post('/diet/meals/:mealId/undo', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.markMealUndo);
router.post('/water-logs', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.logWater);

// ================= DIET - COACH MANAGEMENT =================
router.post('/diet-plans', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), dietController.createDietPlan);
router.post('/diet-plans/:dietPlanId/days', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), dietController.addDietDay);
router.post('/diet-days/:dietDayId/meals', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), dietController.addDietMeal);

// ================= PAYMENT & SUBSCRIPTION =================
router.get('/packages', authMiddleware, paymentController.getPackages);
router.post('/packages', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.createPackage);
router.post('/payment-requests', authMiddleware, allowRoles('trainee'), paymentValidation, paymentController.createPaymentRequest);
router.get('/payment-requests', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getPaymentRequests);
router.get('/payments', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getPaymentRequests);
router.get('/trainee/payment-requests', authMiddleware, allowRoles('trainee'), paymentController.getMyPaymentRequests);
router.post('/payment-requests/:id/approve', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.approvePayment);
router.post('/payment-requests/:id/reject', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.rejectPayment);
router.post('/payments/:id/approve', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.approvePayment);
router.post('/payments/:id/reject', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.rejectPayment);
router.get('/trainee/subscription', authMiddleware, allowRoles('trainee'), paymentController.getMySubscription);
router.get('/subscriptions/current', authMiddleware, allowRoles('trainee'), paymentController.getCurrentSubscription);
router.post('/payments/vodafone-cash', authMiddleware, allowRoles('trainee'), uploadPaymentProof, paymentController.submitVodafoneCash);

// ================= REFUNDS =================
router.post('/refunds/request', authMiddleware, allowRoles('trainee'), paymentController.requestRefund);
router.get('/refunds', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getRefundRequests);
router.post('/refunds/:id/approve', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.approveRefund);
router.post('/refunds/:id/reject', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.rejectRefund);

// ================= PAYMENT ANALYTICS =================
router.get('/payments/analytics', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getPaymentAnalytics);
router.get('/super-owner/top-packages', authMiddleware, allowRoles('super_owner'), paymentController.getPackages);

// ================= NOTIFICATIONS =================
router.post('/notifications/broadcast', authMiddleware, allowRoles('super_owner'), notificationController.broadcastNotification);

module.exports = router;
