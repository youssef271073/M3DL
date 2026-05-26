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

const router = express.Router();

// ================= PUBLIC =================
router.get('/health', (req, res) => {
  res.json({ status: 'healthy', time: new Date().toISOString() });
});

// ================= AUTH =================
router.post('/auth/register', registerValidation, authController.register);
router.post('/auth/login', loginValidation, authController.login);
router.get('/auth/me', authMiddleware, authController.getMe);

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

// ================= PLANS =================
router.post('/plans', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planValidation, planController.createPlan);
router.get('/plans', authMiddleware, planController.getPlans);
router.get('/plans/:id', authMiddleware, planController.getPlan);
router.put('/plans/:id', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.updatePlan);
router.delete('/plans/:id', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.deletePlan);
router.post('/plans/:planId/exercises', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.addExerciseToPlan);
router.post('/plans/:planId/assign', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), planController.assignPlan);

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
router.get('/trainee/payment-requests', authMiddleware, allowRoles('trainee'), paymentController.getMyPaymentRequests);
router.post('/payment-requests/:id/approve', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.approvePayment);
router.post('/payment-requests/:id/reject', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.rejectPayment);
router.get('/trainee/subscription', authMiddleware, allowRoles('trainee'), paymentController.getMySubscription);

// ================= REFUNDS =================
router.post('/refunds/request', authMiddleware, allowRoles('trainee'), paymentController.requestRefund);
router.get('/refunds', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getRefundRequests);
router.post('/refunds/:id/approve', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.approveRefund);
router.post('/refunds/:id/reject', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.rejectRefund);

// ================= PAYMENT ANALYTICS =================
router.get('/payments/analytics', authMiddleware, allowRoles('owner', 'super_owner'), paymentController.getPaymentAnalytics);

module.exports = router;