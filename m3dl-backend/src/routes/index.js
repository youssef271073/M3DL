const express = require('express');
const prisma = require('../config/prisma');
const cacheService = require('../services/cache.service');
const authService = require('../auth/auth.service');
const { authMiddleware, allowRoles, requireApprovedOwner } = require('../middlewares/auth');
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
const exerciseController = require('../controllers/exercise.controller');
const coachController = require('../controllers/coach.controller');
const coachTasksController = require('../controllers/coach-tasks.controller');
const planController = require('../controllers/plan.controller');
const selfPlanController = require('../controllers/selfplan.controller');
const workoutController = require('../controllers/workout.controller');
const dietController = require('../controllers/diet.controller');
const paymentController = require('../controllers/payment.controller');
const gymController = require('../controllers/gym.controller');
const chatController = require('../controllers/chat.controller');
const chatEnhancedController = require('../controllers/chat-enhanced.controller');
const streakController = require('../controllers/streak.controller');
const ownerController = require('../controllers/owner.controller');
const traineeController = require('../controllers/trainee.controller');
const pricingController = require('../controllers/pricing.controller');
const notificationController = require('../controllers/notification.controller');
const equipmentController = require('../controllers/equipment.controller');
const muscleController = require('../controllers/muscle.controller');
const muscleCrudController = require('../controllers/muscle-crud.controller');
const browseCoachesController = require('../controllers/browse-coaches.controller');
const coachReviewController = require('../controllers/coach-review.controller');
const coachRequestController = require('../controllers/coach-request.controller');
const ownerApprovalController = require('../controllers/owner-approval.controller');
const uploadController = require('../controllers/upload.controller');
const generatorController = require('../controllers/generator.controller');
const pushController = require('../controllers/push.controller');
const ownerActionsController = require('../controllers/owner-actions.controller');
const leaderboardController = require('../controllers/leaderboard.controller');
const settingsController = require('../controllers/settings.controller');
const reminderController = require('../controllers/reminder.controller');
const achievementController = require('../controllers/achievement.controller');
const systemChatController = require('../controllers/system-chat.controller');
const tipsController = require('../controllers/tips.controller');
const exerciseGuideController = require('../controllers/exercise-guide.controller');
const notesController = require('../controllers/notes.controller');
const announcementsController = require('../controllers/announcements.controller');
const featureFlagsController = require('../controllers/feature-flags.controller');
const { uploadPaymentProof, uploadAvatar, uploadCertificate, uploadRegister } = require('../middlewares/upload');
const {
  requireConversationParticipant,
} = require('../middlewares/chatGuard');
const { otpVerifyLimiter } = require('../middlewares/otpRateLimiter');
const { codeSendLimiter, codeVerifyLimiter } = require('../middlewares/codeSendLimiter');
const { validate, schemas } = require('../middlewares/validate');
const { z } = require('zod');

const router = express.Router();

function withRole(role, handler) {
  return (req, res, next) => {
    req.roleFilter = role;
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
const healthController = require('../controllers/health.controller');
router.get('/health', healthController.healthCheck);

// ================= AUTH =================
const authControllerNew = require('../auth/auth.controller');

router.post('/auth/complete-registration', authControllerNew.completeRegistration);
// uploadRegister parses multipart (create-account-coach.html sends FormData);
// JSON requests pass straight through multer untouched.
router.post('/auth/register', uploadRegister, authControllerNew.register);
router.post('/auth/login', authControllerNew.login);
// Coach invite-code claim (login-coach.html "فعّل حسابك بالكود")
router.post('/auth/coach/claim', otpVerifyLimiter, authControllerNew.claimInvite);
// Asking for a code and checking a code have separate budgets: a member who
// asks twice must still be able to check his code.
router.post('/auth/verify-email', codeVerifyLimiter(), otpVerifyLimiter, authControllerNew.verifyEmail);
router.post('/auth/send-verification', codeSendLimiter(), authControllerNew.sendVerification);
// Password reset is handled by the self-service code flow below
// (POST /auth/forgot-password + POST /auth/reset-password) — it works even
// before a mail provider is connected, and no one but the member ever sees
// or sets their password.
router.post('/auth/logout', authControllerNew.logout);
router.get('/auth/me', authMiddleware, authControllerNew.getMe);
router.post('/auth/welcome-seen', authMiddleware, authControllerNew.markWelcomeSeen);
router.get('/auth/profile', authMiddleware, authControllerNew.getProfile);
router.put('/auth/profile', authMiddleware, authControllerNew.updateProfile);
router.post('/auth/logout-all', authMiddleware, authControllerNew.logoutAll);
// Social sign-in (Google/Apple) — same Supabase Auth, no second auth system.
const oauthController = require('../auth/oauth.controller');
router.post('/auth/oauth/start', codeSendLimiter(), oauthController.start);
router.post('/auth/oauth/select-role', otpVerifyLimiter, oauthController.selectRole);
router.post('/auth/oauth/refresh', oauthController.refresh);
router.delete('/auth/profile', authMiddleware, authControllerNew.deleteAccount);

// ================= COACH SIGNUP REQUESTS =================
const coachSignupController = require('../controllers/coach-signup.controller');
router.get(
  '/coach-signup/requests',
  authMiddleware,
  allowRoles('owner', 'super_owner'),
  coachSignupController.listRequests
);
router.post(
  '/coach-signup/requests/:id/approve',
  authMiddleware,
  allowRoles('owner', 'super_owner'),
  coachSignupController.approveRequest
);
router.post(
  '/coach-signup/requests/:id/reject',
  authMiddleware,
  allowRoles('owner', 'super_owner'),
  coachSignupController.rejectRequest
);

// ================= PRICING =================
router.post('/pricing/calculate', validate(z.object({
  months: schemas.months.optional(),
  discountPercent: schemas.discount.optional(),
})), pricingController.calculatePrice);

// ================= GYMS & COACHES (registration / lookup) =================
router.get('/gyms', getGymsHandler);
router.get('/coaches', gymController.getCoachesByGym);
router.get('/gyms/code/:code', gymController.getGymByCode);

// ================= GYM MANAGEMENT =================
router.post('/gyms', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.createGym);
router.get('/gyms/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.getGymDetails);
router.put('/gyms/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.updateGym);
router.post('/gym/coaches/link', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.linkCoachToGym);
router.post('/gym/coaches/unlink', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.unlinkCoachFromGym);
router.post('/gym/trainees/link', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.linkTraineeToGym);
router.get('/gym/volunteer-coaches', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), gymController.getVolunteerCoaches);

// ================= OWNER =================
router.get('/owner/dashboard', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerController.getDashboard);
router.get('/owner/users', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerController.getUsers);
router.get('/owner/users/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerController.getUserDetails);
router.get('/owner/coaches', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), withRole('coach', ownerController.getUsers));
router.get('/owner/trainees', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), withRole('trainee', ownerController.getUsers));
router.get('/owner/payment-requests/pending', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerController.getPendingPayments);

// Super-owner aliases (same handlers)
const superOwnerOwnersController = require('../controllers/super-owner-owners.controller');
router.get('/owners', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.listOwners);
router.post('/owners', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.createOwner);
router.patch('/owners/:id', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.updateOwner);
router.patch('/owners/:id/status', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.updateOwnerStatus);
router.post('/owners/:id/message', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.messageOwner);
router.post('/super-owners', authMiddleware, allowRoles('super_owner'), superOwnerOwnersController.createSuperOwner);
router.get('/super-owner/snapshot', authMiddleware, allowRoles('super_owner'), ownerController.getDashboard);

// ================= SUPER OWNER: DIRECT USER ACCOUNTS =================
// Create any user (email + password + two-part name), optionally gift a
// trainee package with a custom duration/coach/price (first-open popup),
// and manage the per-user catalog prices at any time.
const superOwnerUsersController = require('../controllers/super-owner-users.controller');
router.post('/super-owner/users', authMiddleware, allowRoles('super_owner'), superOwnerUsersController.createUser);
router.put('/super-owner/users/:id/prices', authMiddleware, allowRoles('super_owner'), superOwnerUsersController.updateUserPrices);
router.get('/super-owner/users/:id/prices', authMiddleware, allowRoles('super_owner'), superOwnerUsersController.getUserPrices);
router.get('/super-owner/coaches', authMiddleware, allowRoles('super_owner'), superOwnerUsersController.listCoaches);

// ================= CHAT =================
router.post('/chat/messages', authMiddleware, chatController.sendMessage);
router.get('/chat/conversations', authMiddleware, chatController.getMyConversations);

// Chat moderation (Play Store requirement: report + block)
const moderationController = require('../controllers/moderation.controller');
router.post('/chat/blocks', authMiddleware, moderationController.blockUser);
router.get('/chat/blocks', authMiddleware, moderationController.getMyBlocks);
router.delete('/chat/blocks/:userId', authMiddleware, moderationController.unblockUser);
router.post('/chat/reports', authMiddleware, moderationController.createReport);
router.get('/chat/conversations/:id/peer', authMiddleware, moderationController.getConversationPeer);
router.get('/super-owner/reports', authMiddleware, allowRoles('super_owner'), moderationController.listReports);
router.patch('/super-owner/reports/:id', authMiddleware, allowRoles('super_owner'), moderationController.resolveReport);

// Command Center handoff: mint a single-use ticket for control.m3dl.app
const controlHandoffController = require('../controllers/control-handoff.controller');
router.post('/super-owner/control-handoff', authMiddleware, allowRoles('super_owner'), controlHandoffController.createControlHandoff);
router.get('/chat/conversations/:userId', authMiddleware, chatController.getConversation);
router.get('/chat/all', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), chatController.getAllChats);
router.delete('/chat/messages/:messageId', authMiddleware, chatController.deleteMessage);

// معضل support + contact profiles + coach ex-players (سابه)
router.get('/chat/support-target', authMiddleware, chatController.getSupportTarget);
router.get('/chat/ex-trainees', authMiddleware, chatController.getExTrainees);
router.get('/chat/ex-trainees/:userId', authMiddleware, chatController.getExTraineeProfile);
router.get('/chat/contact-profile/:userId', authMiddleware, chatController.getContactProfile);

// Chat enhanced
router.post('/chat/typing', authMiddleware, chatEnhancedController.sendTypingIndicator);
router.put('/chat/messages/:messageId/read', authMiddleware, chatEnhancedController.markAsRead);
router.get('/chat/search', authMiddleware, chatEnhancedController.searchMessages);
router.get('/chat/conversations/search', authMiddleware, chatEnhancedController.searchConversations);
router.post('/chat/upload', authMiddleware, uploadAvatar, chatEnhancedController.uploadChatAttachment);
router.get('/chat/attachment/:messageId', authMiddleware, chatEnhancedController.getAttachmentDownload);

// Owner read-only: coach ↔ trainee conversations in owner's gym(s)
router.get('/owner/chat/conversations', authMiddleware, allowRoles('owner', 'super_owner'), chatController.getOwnerConversations);
router.get('/owner/chat/conversation/:conversationId', authMiddleware, allowRoles('owner', 'super_owner'), chatController.getOwnerConversation);

// ================= CONVERSATION-BASED CHAT (Sprint 17.7) =================
const ownerChatController = require('../controllers/owner-chat.controller');

// Conversation CRUD
router.get('/conversations', authMiddleware, ownerChatController.listConversations);
router.get('/conversations/:id', authMiddleware, requireConversationParticipant('READ'), ownerChatController.getConversation);
router.get('/conversations/:id/messages', authMiddleware, requireConversationParticipant('READ'), ownerChatController.getConversationMessages);
router.post('/conversations', authMiddleware, ownerChatController.createConversation);
router.post('/conversations/:id/messages', authMiddleware, requireConversationParticipant('WRITE'), ownerChatController.sendConversationMessage);
router.put('/conversations/:id/read', authMiddleware, requireConversationParticipant('READ'), ownerChatController.markConversationRead);
router.put('/conversations/:id/pin', authMiddleware, requireConversationParticipant('WRITE'), ownerChatController.togglePin);
router.post('/conversations/:id/participants', authMiddleware, ownerChatController.addParticipant);
router.get('/conversations/search', authMiddleware, ownerChatController.searchUsers);

// Owner system broadcast
router.post('/conversations/system/broadcast', authMiddleware, allowRoles('owner', 'super_owner'), ownerChatController.systemBroadcast);

// ================= STREAK =================
router.get('/streak/me', authMiddleware, allowRoles('trainee'), streakController.getMyStreak);
router.get('/streak/trainees', authMiddleware, allowRoles('coach'), streakController.getTraineesStreaks);
router.get('/streak/best-trainee', authMiddleware, allowRoles('coach'), streakController.getBestTrainee);
router.get('/streak/leaderboard/yearly', authMiddleware, streakController.getYearlyLeaderboard);
router.get('/streak/yearly-best', authMiddleware, allowRoles('coach'), streakController.getCoachYearlyBest);

// ================= EXERCISES =================
router.get('/exercises', authMiddleware, exerciseController.getExercises);
router.get('/exercises/search', authMiddleware, exerciseController.searchExercises);
router.get('/exercises/filters', authMiddleware, exerciseController.getExerciseFilters);
router.get('/exercises/:id', authMiddleware, exerciseController.getExercise);
router.post('/exercises', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner', 'trainee'), exerciseValidation, exerciseController.createExercise);
router.put('/exercises/:id', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner', 'trainee'), exerciseController.updateExercise);
router.delete('/exercises/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), exerciseController.deleteExercise);
router.post('/exercises/:id/approve', authMiddleware, allowRoles('super_owner'), exerciseController.approveUserExercise);

// ================= COACH =================
router.post('/coach/trainees', authMiddleware, allowRoles('coach'), coachController.linkTrainee);
router.get('/coach/trainees', authMiddleware, allowRoles('coach'), coachController.getMyTrainees);
router.get('/coach/dashboard', authMiddleware, allowRoles('coach'), coachController.getDashboard);
router.get('/coach/settings', authMiddleware, allowRoles('coach'), coachController.getSettings);
router.put('/coach/settings', authMiddleware, allowRoles('coach'), coachController.updateSettings);

// ================= COACH - TRAINEE PLANS & LOGS =================
router.get('/coach/trainees/:traineeId/workout-logs', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), workoutController.getTraineeLogs);
router.get('/coach/trainees/:traineeId/diet', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), dietController.getTraineeDiet);
router.get('/coach/trainees/:traineeId/skipped-meals', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), dietController.getSkippedMeals);
router.put('/coach/trainees/:id', authMiddleware, allowRoles('coach'), coachController.updateTraineeTargets);
router.get('/coach/trainees/:traineeId/plans', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), coachController.getTraineePlans);
router.get('/coach/trainees/:traineeId/stats', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), coachController.getTraineeStats);
router.get('/coach/trainees/:traineeId/activity', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), coachController.getTraineeActivity);

// Coach calendar tasks (coach-calendar.html) — list / create / delete.
router.get('/coach/tasks', authMiddleware, allowRoles('coach'), coachTasksController.listTasks);
router.post('/coach/tasks', authMiddleware, allowRoles('coach'), coachTasksController.createTask);
router.delete('/coach/tasks/:id', authMiddleware, allowRoles('coach'), coachTasksController.deleteTask);

// ================= TRAINEE SELF-BUILT PLANS ("خطتك" / "خطتك الغذائية") ==========
// Must be registered BEFORE the generic /plans/:id routes below.
router.get('/plans/mine', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.getMyPlans);
router.get('/plans/mine/:id', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.getMyPlan);
router.post('/plans/mine', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.saveMyPlan);
router.post('/plans/mine/:id/publish', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.publishMyPlan);
router.delete('/plans/mine/:id', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.deleteMyPlan);
router.get('/diet-plans/mine', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.getMyDietPlans);
router.get('/diet-plans/mine/:id', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.getMyDietPlan);
router.post('/diet-plans/mine', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.saveMyDietPlan);
router.post('/diet-plans/mine/:id/activate', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.activateMyDietPlan);
router.delete('/diet-plans/mine/:id', authMiddleware, allowRoles('trainee'), requireActiveSubscription, selfPlanController.deleteMyDietPlan);

// ================= PLANS =================
router.post('/plans', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), planValidation, planController.createPlan);
router.get('/plans', authMiddleware, planController.getPlans);
router.get('/plans/:id', authMiddleware, planController.getPlan);
router.put('/plans/:id', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), planController.updatePlan);
router.delete('/plans/:id', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), planController.deletePlan);
router.post('/plans/:planId/exercises', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), planController.addExerciseToPlan);
router.post('/plans/:planId/assign', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), planController.assignPlan);

// ================= TRAINEE - PROFILE & PLAN =================
router.put('/trainee/profile', authMiddleware, allowRoles('trainee'), traineeController.updateProfile);
router.get('/trainee/plan/current', authMiddleware, allowRoles('trainee'), requireActiveSubscription, traineeController.getCurrentPlan);
router.get('/trainee/progress', authMiddleware, allowRoles('trainee'), requireActiveSubscription, traineeController.getProgress);

// ================= TRAINEE - WORKOUT =================
router.post('/workout-logs', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutLogValidation, workoutController.createWorkoutLog);
router.get('/trainee/workout-logs', authMiddleware, allowRoles('trainee'), workoutController.getMyLogs);

// ================= TRAINEE - WORKOUT ENHANCED =================
router.get('/trainee/workout/today', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.getTodayWorkout);
router.post('/trainee/workout/session/start', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.startWorkoutSession);
router.post('/trainee/workout/session/complete', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.completeWorkoutSession);
router.post('/trainee/workout/log-set', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.logWorkoutSet);
router.post('/trainee/workout/progressive-overload', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.handleProgressiveOverload);
router.get('/trainee/workout/session/current', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.getCurrentSession);
router.get('/trainee/workout/exercise-progress/:exerciseId', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutController.getExerciseProgress);

// ================= WORKOUT HISTORY & SKIP =================
const workoutHistoryController = require('../controllers/workout-history.controller');
router.get('/trainee/workout/history', authMiddleware, allowRoles('trainee'), workoutHistoryController.getWorkoutHistory);
router.post('/trainee/workout/skip', authMiddleware, allowRoles('trainee'), workoutHistoryController.skipWorkout);
router.post('/trainee/workout/abandon-check', authMiddleware, allowRoles('trainee'), workoutHistoryController.checkAbandonedSessions);
router.post('/trainee/workout/complete-with-reminder', authMiddleware, allowRoles('trainee'), requireActiveSubscription, workoutHistoryController.completeWorkoutWithReminder);
router.get('/trainee/workout/stats', authMiddleware, allowRoles('trainee'), workoutHistoryController.getWorkoutStats);

// ================= TRAINEE - DIET =================
router.get('/trainee/diet', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.getMyDiet);
router.post('/diet/meals/:mealId/done', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.markMealDone);
router.post('/diet/meals/:mealId/undo', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.markMealUndo);
router.post('/diet/meals/:mealId/skip', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.skipMeal);
router.post('/diet/plans/meal-check/:mealId', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.mealCheck);
router.get('/diet/skipped/:traineeId', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), dietController.getSkippedMeals);
router.post('/water-logs', authMiddleware, allowRoles('trainee'), requireActiveSubscription, dietController.logWater);

// ================= FOOD CATALOG (self-built diets) =================
const foodController = require('../controllers/food.controller');
router.get('/foods/search', authMiddleware, foodController.searchFoods);
router.get('/foods/favorites', authMiddleware, foodController.getFavorites);
router.put('/foods/favorites', authMiddleware, foodController.toggleFavorite);
router.get('/foods/recent', authMiddleware, foodController.getRecent);
router.post('/foods/use', authMiddleware, foodController.useFood);
router.post('/foods/batch', authMiddleware, foodController.getBatch);
router.post('/foods/custom', authMiddleware, allowRoles('trainee'), foodController.submitCustomMeal);
router.get('/custom-meals/mine', authMiddleware, foodController.getMyCustomMeals);
router.get('/custom-meals', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), foodController.listCustomMeals);
router.post('/custom-meals/:id/approve', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), foodController.approveCustomMeal);
router.post('/custom-meals/:id/reject', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), foodController.rejectCustomMeal);

// ================= DIET - COACH MANAGEMENT =================
router.post('/diet-plans', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), dietController.createDietPlan);
router.post('/diet-plans/:dietPlanId/days', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), dietController.addDietDay);
router.post('/diet-days/:dietDayId/meals', authMiddleware, requireApprovedOwner, allowRoles('coach', 'owner', 'super_owner'), dietController.addDietMeal);

// ================= PAYMENT & SUBSCRIPTION =================
router.get('/packages', authMiddleware, paymentController.getPackages);
router.post('/packages', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.createPackage);
// Super Owner owns platform-wide pricing: edit / deactivate packages freely.
router.put('/packages/:id', authMiddleware, allowRoles('super_owner'), paymentController.updatePackage);
router.delete('/packages/:id', authMiddleware, allowRoles('super_owner'), paymentController.deletePackage);
router.post('/payment-requests', authMiddleware, allowRoles('trainee'), paymentValidation, paymentController.createPaymentRequest);
router.get('/payment-requests', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.getPaymentRequests);
router.get('/trainee/payment-requests', authMiddleware, allowRoles('trainee'), paymentController.getMyPaymentRequests);
router.post('/payment-requests/:id/approve', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.approvePayment);
router.post('/payment-requests/:id/reject', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.rejectPayment);
router.get('/trainee/subscription', authMiddleware, allowRoles('trainee'), paymentController.getMySubscription);
router.get('/subscriptions/current', authMiddleware, allowRoles('trainee'), paymentController.getCurrentSubscription);
router.post('/payments/vodafone-cash', authMiddleware, allowRoles('trainee'), uploadPaymentProof, paymentController.submitVodafoneCash);

// ================= REFUNDS =================
router.post('/refunds/request', authMiddleware, allowRoles('trainee'), paymentController.requestRefund);
router.get('/refunds', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.getRefundRequests);
router.post('/refunds/:id/approve', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.approveRefund);
router.post('/refunds/:id/reject', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.rejectRefund);

// ================= PAYMENT ANALYTICS =================
router.get('/payments/analytics', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentController.getPaymentAnalytics);
router.get('/super-owner/top-packages', authMiddleware, allowRoles('super_owner'), paymentController.getPackages);

// ================= NOTIFICATIONS CENTER =================
// NOTE: These routes MUST be registered BEFORE the legacy notification routes below.
// Express matches routes in registration order — the modern Notification Center
// must win for the shared paths (PUT /notifications/:id/read, PUT /notifications/read-all,
// DELETE /notifications/:id) so mark-read/delete operate on the modern `Notification`
// model, not the legacy NotificationBroadcast/NotificationRead tables.
const notificationsController = require('../controllers/notifications.controller');
router.get('/notifications', authMiddleware, notificationsController.listNotifications);
router.get('/notifications/unread-count', authMiddleware, notificationsController.getUnreadCount);
router.put('/notifications/:id/read', authMiddleware, notificationsController.markAsRead);
router.put('/notifications/read-all', authMiddleware, notificationsController.markAllAsRead);
router.put('/notifications/:id/archive', authMiddleware, notificationsController.archiveNotification);
router.delete('/notifications/:id', authMiddleware, notificationsController.deleteNotification);
router.delete('/notifications', authMiddleware, notificationsController.bulkDeleteNotifications);
router.post('/notifications', authMiddleware, notificationsController.createNotification);
router.get('/notifications/preferences', authMiddleware, notificationsController.getPreferences);
router.put('/notifications/preferences', authMiddleware, notificationsController.updatePreferences);

// ================= LEGACY NOTIFICATIONS (deprecated — kept for backward compatibility) =================
// These routes are shadowed by the modern ones above for shared paths.
// They remain for legacy clients that still call /notifications/mine, /notifications/count,
// /notifications/search, /notifications/all, and /notifications/broadcast.
router.post('/notifications/broadcast', authMiddleware, allowRoles('super_owner'), notificationController.broadcastNotification);
router.get('/notifications/mine', authMiddleware, notificationController.getMyNotifications);
router.get('/notifications/count', authMiddleware, notificationController.getUnreadCount);
router.delete('/notifications/all', authMiddleware, notificationController.deleteAllNotifications);
router.get('/notifications/search', authMiddleware, notificationController.searchNotifications);

// ================= EQUIPMENT =================
router.get('/equipment', authMiddleware, equipmentController.getAll);
router.get('/equipment/:id', authMiddleware, equipmentController.getById);
router.post('/equipment', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), equipmentController.create);
router.put('/equipment/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), equipmentController.update);
router.delete('/equipment/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), equipmentController.remove);

// ================= MUSCLES (Library & Development) =================
router.get('/muscles/library', authMiddleware, muscleController.getLibrary);
router.get('/muscles/development', authMiddleware, allowRoles('trainee'), muscleController.getDevelopment);

// ================= MUSCLES (Admin CRUD) =================
router.get('/muscles', authMiddleware, muscleCrudController.getAll);
router.get('/muscles/:id', authMiddleware, muscleCrudController.getById);
router.post('/muscles', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), muscleCrudController.create);
router.put('/muscles/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), muscleCrudController.update);
router.delete('/muscles/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), muscleCrudController.remove);

// ================= INJURIES =================
router.get('/injuries/:id', authMiddleware, muscleController.getInjuryDetail);
router.get('/equipment/:id/exercises-by-muscle', authMiddleware, muscleController.getEquipmentExercisesForMuscle);

// ================= BROWSE COACHES =================
router.get('/browse/coaches', authMiddleware, browseCoachesController.browseCoaches);

// ================= COACH PROFILE =================
const coachProfileController = require('../controllers/coach-profile.controller');
router.get('/coach/profile/:coachId', authMiddleware, coachProfileController.getCoachProfile);
router.put('/coach/profile/:coachId', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner', 'coach'), coachProfileController.updateCoachProfile);
router.put('/coach/profile/:coachId/featured', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), coachProfileController.toggleFeatured);
router.put('/coach/profile/:coachId/website-visibility', authMiddleware, allowRoles('super_owner'), coachProfileController.toggleWebsiteVisibility);
router.post('/coach/profile/:coachId/reset-password', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), codeSendLimiter(), coachProfileController.resetCoachPassword);
router.get('/coaches/search', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), coachProfileController.searchCoaches);

// ================= COACH SYSTEM (My Coach, Inbox, Notes, Badges) =================
const coachSystemController = require('../controllers/coach-system.controller');
router.get('/trainee/my-coach', authMiddleware, allowRoles('trainee'), coachSystemController.getMyCoach);
router.get('/coach/inbox', authMiddleware, allowRoles('coach'), coachSystemController.getCoachInbox);
router.post('/coach/private-note', authMiddleware, allowRoles('coach'), coachSystemController.sendPrivateNote);
router.get('/coach/private-notes/:traineeUserId', authMiddleware, allowRoles('coach'), coachSystemController.getPrivateNotes);
router.get('/trainee/private-notes', authMiddleware, allowRoles('trainee'), coachSystemController.getMyPrivateNotes);
router.get('/badge-counts', authMiddleware, coachSystemController.getUnifiedBadgeCounts);

// ================= COACH EXIT (End relationship with feedback) =================
const coachExitController = require('../controllers/coach-exit.controller');
router.post('/trainee/end-coach', authMiddleware, allowRoles('trainee'), coachExitController.endCoachRelationship);

// ================= COACH REVIEWS =================
router.post('/coach-reviews', authMiddleware, allowRoles('trainee'), coachReviewController.createReview);
router.get('/coach-reviews/:coachId', authMiddleware, coachReviewController.getCoachReviews);

// ================= COACH REQUESTS =================
router.post('/coach-requests', authMiddleware, allowRoles('trainee'), coachRequestController.createRequest);
router.get('/coach-requests/mine', authMiddleware, allowRoles('trainee'), coachRequestController.getMyRequests);
router.get('/coach-requests/pending', authMiddleware, allowRoles('coach'), coachRequestController.getCoachRequests);
router.post('/coach-requests/:id/approve', authMiddleware, allowRoles('coach'), coachRequestController.approveRequest);
router.post('/coach-requests/:id/reject', authMiddleware, allowRoles('coach'), coachRequestController.rejectRequest);
router.post('/coach-requests/:id/cancel', authMiddleware, allowRoles('trainee'), coachRequestController.cancelRequest);

// ================= OWNER APPROVALS =================
router.get('/owner-approvals/pending', authMiddleware, allowRoles('super_owner'), ownerApprovalController.getPendingOwners);
router.post('/owner-approvals/:id/approve', authMiddleware, allowRoles('super_owner'), ownerApprovalController.approveOwner);
router.post('/owner-approvals/:id/reject', authMiddleware, allowRoles('super_owner'), ownerApprovalController.rejectOwner);

// ================= OWNER APPLICATIONS (New Flow) =================
const ownerApplicationController = require('../controllers/owner-application.controller');

// Public: Submit application (no auth required)
router.post('/owner-applications', ownerApplicationController.submitApplication);

// Super Owner: Manage applications
router.get('/owner-applications', authMiddleware, allowRoles('super_owner'), ownerApplicationController.getApplications);
router.get('/owner-applications/stats', authMiddleware, allowRoles('super_owner'), ownerApplicationController.getApplicationStats);
router.get('/owner-applications/:id', authMiddleware, allowRoles('super_owner'), ownerApplicationController.getApplicationById);
router.post('/owner-applications/:id/approve', authMiddleware, allowRoles('super_owner'), ownerApplicationController.approveApplication);
router.post('/owner-applications/:id/reject', authMiddleware, allowRoles('super_owner'), ownerApplicationController.rejectApplication);

// ================= CONTENT (Terms & Privacy) =================
router.get('/content/terms', async (req, res, next) => {
  try {
    const version = req.query.v || '1.0';
    // Phase 3 — public semi-static content (24h TTL). Admin POST /content/legal
    // invalidates the whole legal prefix on any write. A 404 result is cached
    // as null and cleared by the same invalidation when content is created.
    const payload = await cacheService.getOrSet(
      cacheService.keys.publicCatalog('legal', `terms:${version}`),
      async () => {
        const content = await prisma.legalContent.findFirst({
          where: { type: 'terms', version, isActive: true },
          orderBy: { createdAt: 'desc' }
        });
        if (!content) return null;
        return { success: true, data: { title: content.titleAr || content.title, content: content.contentAr || content.content, version: content.version } };
      },
      cacheService.LEGAL_TTL
    );
    if (!payload) {
      return res.status(404).json({ success: false, message: 'Terms not found' });
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});
router.get('/content/privacy', async (req, res, next) => {
  try {
    const version = req.query.v || '1.0';
    // Phase 3 — public semi-static content (24h TTL), same invalidation path.
    const payload = await cacheService.getOrSet(
      cacheService.keys.publicCatalog('legal', `privacy:${version}`),
      async () => {
        const content = await prisma.legalContent.findFirst({
          where: { type: 'privacy', version, isActive: true },
          orderBy: { createdAt: 'desc' }
        });
        if (!content) return null;
        return { success: true, data: { title: content.titleAr || content.title, content: content.contentAr || content.content, version: content.version } };
      },
      cacheService.LEGAL_TTL
    );
    if (!payload) {
      return res.status(404).json({ success: false, message: 'Privacy policy not found' });
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});
// ================= USER-SIDE PASSWORD RESET =================
// Nobody (not even the super owner) ever sees a member's password: the member
// resets it themselves with a one-time code, exactly like the e-mail
// verification. Codes are delivered only by e-mail, never in API responses.
router.post('/auth/forgot-password', codeSendLimiter(), async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, message: 'البريد الإلكتروني مطلوب' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();

    const prismaUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    // Always answer the same way, so the endpoint can't be used to find out
    // whether an e-mail is registered.
    if (!prismaUser) {
      return res.json({ success: true, data: { email: normalizedEmail, sent: true }, message: 'لو الإيميل ده مسجّل عندنا، بعتنالك رابط استرجاع' });
    }

    if (!await authService.getRecoveryUser(prismaUser, normalizedEmail)) {
      return res.json({ success: true, data: { email: normalizedEmail, sent: true }, message: 'لو الإيميل ده مسجّل عندنا، بعتنالك رابط استرجاع' });
    }

    // Delivers a one-time recovery LINK by e-mail (Supabase built-in sender).
    // Opening the link proves mailbox ownership — no 6-digit code needed, and
    // it works without any third-party SMTP provider.
    try {
      await authService.resetPassword(normalizedEmail);
    } catch (sendErr) {
      if (sendErr && sendErr.code === 'RESET_EMAIL_FAILED') {
        return res.status(503).json({
          success: false,
          message: 'مقدرناش نبعت رابط الاسترجاع دلوقتي — جرب تاني بعد شوية',
          code: 'OTP_DELIVERY_FAILED',
        });
      }
      throw sendErr;
    }

    return res.json({
      success: true,
      data: { email: normalizedEmail, sent: true, deliveredByEmail: true },
      message: 'بعتنا رابط استرجاع على إيميلك — افتحه خلال ساعة',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/verify-otp', codeVerifyLimiter(), otpVerifyLimiter, async (req, res, next) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp || !/^\d{6}$/.test(String(otp))) {
      return res.status(400).json({ success: false, message: 'الإيميل والكود مطلوبين' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();

    const prismaUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!prismaUser) {
      return res.status(404).json({ success: false, message: 'مفيش حساب بالإيميل ده' });
    }

    const { verifyCode } = require('../services/otp.service');
    const verified = await verifyCode({ email: normalizedEmail, code: otp, purpose: 'password_reset', createResetToken: true });
    if (!verified.ok || verified.record.userId !== prismaUser.id ||
        !await authService.getRecoveryUser(prismaUser, normalizedEmail)) {
      return res.status(400).json({ success: false, message: verified.reason || 'تعذر التحقق من هوية الاسترجاع', code: 'OTP_INVALID' });
    }

    const resetToken = verified.resetToken;

    res.json({ success: true, data: { email: normalizedEmail, resetToken, verified: true }, message: 'تم التحقق' });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/reset-password', async (req, res, next) => {
  try {
    const { newPassword, accessToken } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: 'كلمة السر الجديدة لازم تكون 6 حروف على الأقل' });
    }

    // PRIMARY PATH — token carried by the e-mail recovery LINK
    // (#access_token=...&type=recovery). Verified against Supabase, then the
    // password is changed and every cached session for the member is dropped.
    if (accessToken) {
      const supabaseUser = await authService.resetPasswordWithToken(String(accessToken), String(newPassword));
      return res.json({
        success: true,
        data: { email: supabaseUser.email, passwordChanged: true },
        message: 'تم تغيير كلمة السر — سجّل دخول بكلمة السر الجديدة',
      });
    }

    // LEGACY PATH — one-time code flow (kept for older clients).
    const authHeader = req.headers.authorization || '';
    const resetToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!resetToken) {
      return res.status(400).json({ success: false, message: 'لازم تتحقق من الكود الأول' });
    }

    const { consumeResetToken } = require('../services/otp.service');
    const payload = await consumeResetToken(resetToken);
    if (!payload) {
      return res.status(400).json({ success: false, message: 'انتهت صلاحية الكود — اطلب كود جديد' });
    }

    const prismaUser = payload.userId ? await prisma.user.findUnique({ where: { id: payload.userId } }) : null;
    if (!prismaUser) {
      return res.status(404).json({ success: false, message: 'مفيش حساب بالإيميل ده' });
    }

    // The member sets their own password — nobody else ever sees it.
    const supabaseUser = await authService.getRecoveryUser(prismaUser, payload.email);
    if (!supabaseUser || !supabaseUser.id) {
      return res.status(400).json({ success: false, message: 'حساب المصادقة غير موجود — كلّمنا' });
    }
    await authService.adminUpdateUser(supabaseUser.id, { password: String(newPassword) });

    res.json({ success: true, data: { email: payload.email, passwordChanged: true }, message: 'تم تغيير كلمة السر — سجّل دخول بكلمة السر الجديدة' });
  } catch (err) {
    next(err);
  }
});
// Admin: manage legal content
router.post('/content/legal', authMiddleware, allowRoles('super_owner'), async (req, res, next) => {
  try {
    const { type, version, title, titleAr, content, contentAr } = req.body;
    if (!type || !['terms', 'privacy'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Type must be "terms" or "privacy"' });
    }
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and content are required' });
    }
    const legal = await prisma.legalContent.create({
      data: { type, version: version || '1.0', title, titleAr, content, contentAr }
    });
    // Phase 3 — legal content changed -> invalidate the whole legal cache AFTER
    // the DB commit (clears any cached 404 for that type/version too).
    try {
      await cacheService.invalidatePublicCatalog('legal');
    } catch (cacheErr) {
      console.error('[Phase 3] legal cache invalidation failed:', cacheErr.message);
    }
    res.json({ success: true, data: legal, message: 'Legal content created' });
  } catch (err) {
    next(err);
  }
});
router.get('/content/legal/versions', async (req, res, next) => {
  try {
    const contents = await prisma.legalContent.findMany({
      where: { isActive: true },
      orderBy: [{ type: 'asc' }, { createdAt: 'desc' }],
      select: { id: true, type: true, version: true, titleAr: true, createdAt: true }
    });
    res.json({ success: true, data: contents });
  } catch (err) {
    next(err);
  }
});

// ================= UPLOADS =================
router.post('/upload/exercises/:id/image', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), uploadController.uploadExerciseImage);
router.post('/upload/muscles/:id/image', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), uploadController.uploadMuscleImage);
router.post('/upload/gyms/:id/logo', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), uploadController.uploadGymLogo);
router.post('/upload/avatar', authMiddleware, uploadAvatar, uploadController.uploadAvatar);
router.post('/upload/certificate', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), uploadCertificate, uploadController.uploadCertificateImage);

// ================= WORKOUT ENGINE (Rule-Based Generation) =================
router.post('/workouts/generate', authMiddleware, allowRoles('trainee'), generatorController.generateWorkout);
router.post('/workouts/starter', authMiddleware, allowRoles('trainee'), generatorController.generateStarterWorkout);
router.get('/workouts/current', authMiddleware, allowRoles('trainee'), generatorController.getCurrentWorkout);
router.get('/workouts/history', authMiddleware, allowRoles('trainee'), generatorController.getWorkoutHistory);

// ================= ENGINE ADMIN/TOOLS =================
router.get('/engine/templates', authMiddleware, allowRoles('super_owner'), generatorController.getTemplates);
router.get('/engine/movement-patterns', authMiddleware, allowRoles('super_owner'), generatorController.getMovementPatterns);
router.get('/engine/audit', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), generatorController.getAudit);

// ================= EXERCISE PROGRESS =================
router.get('/exercises/progress/:exerciseId', authMiddleware, allowRoles('trainee'), exerciseController.getExerciseProgress);

// ================= OWNER ACTIONS (create coach, trainee, finance) =================
router.post('/owner/actions/create-coach', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerActionsController.createCoach);
router.post('/owner/actions/create-trainee', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerActionsController.createTrainee);
router.put('/owner/actions/coach-status', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerActionsController.updateCoachStatus);
router.post('/owner/actions/finance-record', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerActionsController.createFinanceRecord);
router.get('/owner/actions/finance-records', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), ownerActionsController.getFinanceRecords);

// ================= OWNER BRANCHES =================
const branchController = require('../controllers/branch.controller');
router.get('/owner/branches', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), branchController.getBranches);
router.post('/owner/branches', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), branchController.createBranch);
router.put('/owner/branches/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), branchController.updateBranch);
router.delete('/owner/branches/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), branchController.deleteBranch);
router.post('/owner/branches/switch', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), branchController.switchBranch);

// ================= OWNER PAYMENT METHODS =================
const paymentMethodController = require('../controllers/payment-method.controller');
router.get('/owner/payment-methods', authMiddleware, allowRoles('owner', 'super_owner', 'trainee'), paymentMethodController.getPaymentMethods);
router.post('/owner/payment-methods', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentMethodController.createPaymentMethod);
router.put('/owner/payment-methods/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentMethodController.updatePaymentMethod);
router.delete('/owner/payment-methods/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), paymentMethodController.deletePaymentMethod);

// ================= DISCOUNT CAMPAIGNS (Super Owner) =================
const discountController = require('../controllers/discount.controller');
router.post('/discount/campaigns', authMiddleware, allowRoles('super_owner'), validate(z.object({
  name: schemas.name,
  discountPercent: schemas.discount,
})), discountController.createCampaign);
router.get('/discount/campaigns', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), discountController.getCampaigns);
router.put('/discount/campaigns/:id', authMiddleware, allowRoles('super_owner'), validate(z.object({
  name: schemas.name.optional(),
  discountPercent: schemas.discount.optional(),
})), discountController.updateCampaign);
router.delete('/discount/campaigns/:id', authMiddleware, allowRoles('super_owner'), discountController.deleteCampaign);

// ================= DISCOUNT CODES (Owner) =================
router.post('/discount/generate', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), discountController.generateCode);
router.get('/discount/my-codes', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), discountController.getMyCodes);
router.post('/discount/request-more', authMiddleware, requireApprovedOwner, allowRoles('owner'), discountController.requestMoreCodes);
router.post('/discount/increase', authMiddleware, allowRoles('super_owner'), discountController.increaseAvailableCodes);
router.post('/discount/validate', authMiddleware, discountController.validateDiscountCode);
router.post('/discount/apply', authMiddleware, allowRoles('trainee'), discountController.applyDiscountCode);
// معضل: publish an offer (optional store coupon) to every trainee's معضل channel
router.post('/discount/offer-broadcast', authMiddleware, allowRoles('super_owner'), discountController.offerBroadcast);

// ================= SUBSCRIPTION PAYMENT WITH DISCOUNT + SYSTEM CHAT =================
const subscriptionPaymentController = require('../controllers/subscription-payment.controller');
router.post('/trainee/subscribe', authMiddleware, allowRoles('trainee'), subscriptionPaymentController.traineeSubscribe);
router.post('/owner/payment/approve/:paymentRequestId', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), subscriptionPaymentController.approvePayment);
router.post('/owner/payment/reject/:paymentRequestId', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), subscriptionPaymentController.rejectPayment);
router.post('/trainee/cancel-pending-payment', authMiddleware, allowRoles('trainee'), subscriptionPaymentController.cancelPendingPayment);
router.get('/trainee/pending-access', authMiddleware, allowRoles('trainee'), subscriptionPaymentController.getPendingAccess);
router.get('/trainee/gym-branches', authMiddleware, allowRoles('trainee'), subscriptionPaymentController.getTraineeBranches);

// ================= RENEWAL =================
const renewalController = require('../controllers/renewal.controller');
router.post('/trainee/renew', authMiddleware, allowRoles('trainee'), renewalController.renewSubscription);
router.get('/trainee/subscription/status', authMiddleware, allowRoles('trainee'), renewalController.getSubscriptionStatus);

// ================= GLOBAL SEARCH =================
const searchController = require('../controllers/search.controller');
router.get('/owner/search', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), searchController.globalSearch);

// ================= ACTIVITY LOG =================
const activityLogController = require('../controllers/activity-log.controller');
router.get('/owner/activity-logs', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), activityLogController.getActivityLogs);

// ================= LEADERBOARD =================
router.get('/leaderboard', authMiddleware, leaderboardController.getLeaderboard);
router.get('/leaderboard/full', authMiddleware, leaderboardController.getFullLeaderboard);
router.get('/leaderboard/coach', authMiddleware, allowRoles('coach'), leaderboardController.getCoachLeaderboard);
router.get('/leaderboard/scope', authMiddleware, leaderboardController.getScope);

// ================= PUSH NOTIFICATIONS =================
router.get('/push/vapid-public-key', pushController.getVapidPublicKey);
router.post('/push/register', authMiddleware, pushController.registerToken);
router.delete('/push/unregister', authMiddleware, pushController.unregisterToken);
router.get('/push/tokens', authMiddleware, pushController.getMyTokens);

// ================= NOTIFICATION SCHEDULES =================
router.post('/schedules/notifications', authMiddleware, notificationController.createSchedule);
router.get('/schedules/notifications', authMiddleware, notificationController.getMySchedules);
router.put('/schedules/notifications/:id', authMiddleware, notificationController.updateSchedule);
router.delete('/schedules/notifications/:id', authMiddleware, notificationController.deleteSchedule);

// ================= TRAINEE SETTINGS =================
router.get('/trainee/settings', authMiddleware, allowRoles('trainee'), settingsController.getMySettings);
router.put('/trainee/settings', authMiddleware, allowRoles('trainee'), settingsController.updateSettings);
router.get('/trainee/settings/water-status', authMiddleware, allowRoles('trainee'), settingsController.getWaterStatus);

// ================= OVERALL SCORE =================
router.get('/trainee/overall-score', authMiddleware, allowRoles('trainee'), requireActiveSubscription, async (req, res, next) => {
  const scoreService = require('../services/overall-score.service');
  const { getTraineeProfileForUser } = require('../utils/access');
  try {
    const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
    if (!traineeProfile) return res.status(404).json({ success: false, error: { message: 'Profile not found' } });
    const { weekStart, weekEnd } = scoreService.getWeekRange();
    const result = await scoreService.calculateOverallScore(traineeProfile.id, weekStart, weekEnd);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ================= WEEKLY SUMMARY =================
router.get('/trainee/weekly-summary', authMiddleware, allowRoles('trainee'), async (req, res, next) => {
  const summaryService = require('../services/weekly-summary.service');
  const scoreService = require('../services/overall-score.service');
  const { getTraineeProfileForUser } = require('../utils/access');
  try {
    const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
    if (!traineeProfile) return res.status(404).json({ success: false, error: { message: 'Profile not found' } });
    const { weekStart, weekEnd } = scoreService.getWeekRange();
    const summary = await summaryService.generateTraineeWeeklySummary(traineeProfile.id, req.user.id, weekStart, weekEnd);
    if (summary) {
      await summaryService.saveAndDeliverSummary(req.user.id, 'trainee', summary, weekStart, weekEnd);
    }
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

router.get('/trainee/weekly-summaries', authMiddleware, allowRoles('trainee'), async (req, res, next) => {
  const summaryService = require('../services/weekly-summary.service');
  try {
    const summaries = await summaryService.getSummaryHistory(req.user.id, 'trainee');
    res.json({ success: true, data: summaries });
  } catch (err) {
    next(err);
  }
});

router.get('/coach/weekly-summary', authMiddleware, allowRoles('coach'), async (req, res, next) => {
  const summaryService = require('../services/weekly-summary.service');
  const scoreService = require('../services/overall-score.service');
  try {
    const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: req.user.id } });
    if (!coachProfile) return res.status(404).json({ success: false, error: { message: 'Coach profile not found' } });
    const { weekStart, weekEnd } = scoreService.getWeekRange();
    const summary = await summaryService.generateCoachWeeklySummary(req.user.id, coachProfile.id, weekStart, weekEnd);
    if (summary) {
      await summaryService.saveAndDeliverSummary(req.user.id, 'coach', summary, weekStart, weekEnd);
    }
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

router.get('/coach/weekly-summaries', authMiddleware, allowRoles('coach'), async (req, res, next) => {
  const summaryService = require('../services/weekly-summary.service');
  try {
    const summaries = await summaryService.getSummaryHistory(req.user.id, 'coach');
    res.json({ success: true, data: summaries });
  } catch (err) {
    next(err);
  }
});

// ================= WORKOUT REMINDERS =================
router.get('/trainee/reminder', authMiddleware, allowRoles('trainee'), reminderController.getReminder);
router.post('/trainee/reminder', authMiddleware, allowRoles('trainee'), reminderController.saveReminder);
router.post('/trainee/reminder/log-workout-started', authMiddleware, allowRoles('trainee'), reminderController.logWorkoutStarted);
router.get('/trainee/reminder/ai-suggestion', authMiddleware, allowRoles('trainee'), reminderController.getAISuggestion);

// ================= COACH REMINDER ANALYTICS =================
router.get('/coach/reminder-analytics', authMiddleware, allowRoles('coach'), reminderController.getCoachReminderAnalytics);
router.get('/coach/trainees/:traineeId/reminder-analytics', authMiddleware, allowRoles('coach'), reminderController.getTraineeReminderAnalytics);

// ================= ACHIEVEMENTS =================
router.get('/achievements/mine', authMiddleware, achievementController.getMyAchievements);
router.get('/achievements/stats', authMiddleware, achievementController.getAchievementStats);
router.get('/achievements/:id', authMiddleware, achievementController.getAchievementById);

// Admin: achievement management
router.post('/achievements/seed', authMiddleware, allowRoles('super_owner'), achievementController.seedAchievements);
router.post('/achievements', authMiddleware, allowRoles('super_owner'), achievementController.createAchievement);

// ================= SYSTEM CHAT (M3DL) =================
router.get('/system-chat/messages', authMiddleware, systemChatController.getSystemMessages);
router.put('/system-chat/read-all', authMiddleware, systemChatController.markSystemMessagesRead);
router.put('/system-chat/messages/:id/read', authMiddleware, systemChatController.markSystemMessageRead);
router.get('/system-chat/unread-count', authMiddleware, systemChatController.getSystemUnreadCount);

// Admin: system chat management
router.post('/system-chat/send', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), systemChatController.sendSystemMessage);
router.post('/system-chat/broadcast', authMiddleware, allowRoles('super_owner'), systemChatController.broadcastSystemMessage);

// ================= M3DL TIPS =================
router.get('/tips', authMiddleware, tipsController.getTips);
router.get('/tips/categories', authMiddleware, tipsController.getCategories);
router.get('/tips/:id', authMiddleware, tipsController.getTipById);

// Admin: tip management
router.post('/tips', authMiddleware, allowRoles('super_owner'), tipsController.createTip);
router.put('/tips/:id', authMiddleware, allowRoles('super_owner'), tipsController.updateTip);
router.delete('/tips/:id', authMiddleware, allowRoles('super_owner'), tipsController.deleteTip);

// ================= EXERCISE GUIDE TIPS =================
router.get('/exercise-guides', authMiddleware, exerciseGuideController.getAll);
router.get('/exercise-guides/:id', authMiddleware, exerciseGuideController.getById);
router.post('/exercise-guides', authMiddleware, allowRoles('super_owner'), exerciseGuideController.create);
router.put('/exercise-guides/:id', authMiddleware, allowRoles('super_owner'), exerciseGuideController.update);
router.delete('/exercise-guides/:id', authMiddleware, allowRoles('super_owner'), exerciseGuideController.remove);

// ================= SUPER OWNER NOTES =================
router.get('/notes', authMiddleware, allowRoles('super_owner'), notesController.getAll);
router.get('/notes/categories', authMiddleware, allowRoles('super_owner'), notesController.getCategories);
router.get('/notes/:id', authMiddleware, allowRoles('super_owner'), notesController.getById);
router.post('/notes', authMiddleware, allowRoles('super_owner'), notesController.create);
router.put('/notes/:id', authMiddleware, allowRoles('super_owner'), notesController.update);
router.delete('/notes/:id', authMiddleware, allowRoles('super_owner'), notesController.remove);
router.post('/notes/:id/toggle-pin', authMiddleware, allowRoles('super_owner'), notesController.togglePin);

// ================= FREEZE SYSTEM (Sprint 18) =================
const freezeController = require('../controllers/freeze.controller');

// Trainee — status, request, extra paid freeze, early unfreeze.
router.get('/freeze/status', authMiddleware, allowRoles('trainee'), freezeController.getMyFreezeStatus);
router.post('/freeze/request', authMiddleware, allowRoles('trainee'), freezeController.requestFreeze);
router.post('/freeze/extra-payment', authMiddleware, allowRoles('trainee'), freezeController.requestExtraFreezePayment);
router.post('/freeze/:id/unfreeze', authMiddleware, allowRoles('trainee'), freezeController.earlyUnfreeze);

// Owner / Super Owner — approvals + own-gym management.
router.get('/owner/freezes', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), freezeController.getOwnerFreezes);
router.get('/owner/freezes/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), freezeController.getFreezeDetail);
router.post('/owner/freezes/:id/approve', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), freezeController.approveFreeze);
router.post('/owner/freezes/:id/reject', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), freezeController.rejectFreeze);

// Super Owner — platform-wide dashboard.
router.get('/super-owner/freezes', authMiddleware, allowRoles('super_owner'), freezeController.getSuperOwnerFreezes);

// Coach — read-only freeze state of own trainees.
router.get('/coach/freezes', authMiddleware, allowRoles('coach'), freezeController.getCoachTraineeFreezes);

// ================= ANNOUNCEMENTS (Sprint 18) =================
// Management (Super Owner platform-wide + Owner gym-scoped)
router.get('/announcements', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.getAll);
router.post('/announcements', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.create);
// Inbox (any authenticated role) — registered BEFORE /:id routes so "inbox"
// is not captured as an announcement id.
router.get('/announcements/inbox', authMiddleware, announcementsController.getInbox);
router.get('/announcements/inbox/unread-count', authMiddleware, announcementsController.getUnreadCount);
router.post('/announcements/inbox/:id/read', authMiddleware, announcementsController.markRead);
router.get('/announcements/:id', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.getDetail);
router.put('/announcements/:id', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.update);
router.delete('/announcements/:id', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.remove);
// Read/delivery statistics (management)
router.get('/announcements/:id/stats', authMiddleware, requireApprovedOwner, allowRoles('super_owner', 'owner'), announcementsController.getStats);

// ================= FEATURE FLAGS =================
router.get('/feature-flags', authMiddleware, allowRoles('super_owner'), featureFlagsController.getAll);
router.get('/feature-flags/:key', authMiddleware, featureFlagsController.getByKey);
router.post('/feature-flags', authMiddleware, allowRoles('super_owner'), featureFlagsController.create);
router.put('/feature-flags/:id', authMiddleware, allowRoles('super_owner'), featureFlagsController.update);
router.delete('/feature-flags/:id', authMiddleware, allowRoles('super_owner'), featureFlagsController.remove);

// ================= LEADERBOARD ENHANCED =================
router.get('/leaderboard/my-rank', authMiddleware, leaderboardController.getMyRank);
router.get('/leaderboard/top-trainees', authMiddleware, leaderboardController.getTopTrainees);
router.get('/leaderboard/top-coaches', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), leaderboardController.getTopCoaches);
router.get('/leaderboard/top-owners', authMiddleware, allowRoles('super_owner'), leaderboardController.getTopOwners);
router.get('/leaderboard/top-gyms', authMiddleware, allowRoles('super_owner'), leaderboardController.getTopGyms);

// ================= COACH CERTIFICATES =================
const certificateController = require('../controllers/certificate.controller');

router.post('/certificates', authMiddleware, allowRoles('coach'), uploadCertificate, certificateController.uploadCertificate);
router.get('/certificates/mine', authMiddleware, allowRoles('coach'), certificateController.getMyCertificates);
router.get('/certificates/:id', authMiddleware, certificateController.getCertificateById);
router.delete('/certificates/:id', authMiddleware, allowRoles('coach'), certificateController.deleteCertificate);
router.get('/admin/certificates', authMiddleware, allowRoles('super_owner'), certificateController.getPendingCertificates);
router.post('/admin/certificates/:id/approve', authMiddleware, allowRoles('super_owner', 'owner'), certificateController.approveCertificate);
router.post('/admin/certificates/:id/reject', authMiddleware, allowRoles('super_owner', 'owner'), certificateController.rejectCertificate);

// ================= REPORTS & STATISTICS =================
router.get('/super-owner/reports', authMiddleware, allowRoles('super_owner'), ownerController.getDashboard);
router.get('/super-owner/statistics', authMiddleware, allowRoles('super_owner'), ownerController.getDashboard);
router.get('/super-owner/user-search', authMiddleware, allowRoles('super_owner'), ownerController.getUsers);

// ================= TRAINEE MODULE (Owner/Super Owner) =================
const traineeModuleController = require('../controllers/trainee-module.controller');

// Dashboard cards
router.get('/owner/trainees/dashboard', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getDashboardCards);

// Trainee list with search, filters, pagination
router.get('/owner/trainees/list', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getTraineesList);

// Trainee profile (8 tabs)
router.get('/owner/trainees/profile/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getTraineeProfile);

// Freeze / Unfreeze subscription
router.post('/owner/trainees/:id/freeze', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.freezeSubscription);
router.post('/owner/trainees/:id/unfreeze', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.unfreezeSubscription);

// Assign / Change coach
router.put('/owner/trainees/:id/coach', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.assignCoach);

// Renew subscription
router.post('/owner/trainees/:id/renew', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.renewSubscription);

// Suspend / Restore / Soft Delete
router.post('/owner/trainees/:id/suspend', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.suspendTrainee);
router.post('/owner/trainees/:id/restore', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.restoreTrainee);
router.post('/owner/trainees/:id/soft-delete', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.softDeleteTrainee);

// Coach Picker
router.get('/owner/trainees/coaches/available', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getAvailableCoaches);

// Package Picker
router.get('/owner/trainees/packages/available', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getAvailablePackages);

// Subscription Timeline
router.get('/owner/trainees/:id/timeline', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), traineeModuleController.getSubscriptionTimeline);

// Restore Center (Super Owner)
router.get('/super-owner/trainees/deleted', authMiddleware, allowRoles('super_owner'), traineeModuleController.getDeletedTrainees);
router.post('/super-owner/trainees/:id/restore', authMiddleware, allowRoles('super_owner'), traineeModuleController.restoreDeletedTrainee);

const superOwnerGymsController = require('../controllers/super-owner-gyms.controller');

// Dashboard KPIs
router.get('/super-owner/gyms/dashboard', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getDashboardKpis);

// Gym list with search, filters, pagination, sorting
router.get('/super-owner/gyms/list', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymsList);

// Gym profile - separate tab endpoints (lazy loaded)
router.get('/super-owner/gyms/profile/:id', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymProfileOverview);
router.get('/super-owner/gyms/profile/:id/coaches', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymProfileCoaches);
router.get('/super-owner/gyms/profile/:id/trainees', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymProfileTrainees);
router.get('/super-owner/gyms/profile/:id/financial', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymProfileFinancial);
router.get('/super-owner/gyms/profile/:id/activity', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymProfileActivity);

// Bulk actions (registered BEFORE :id routes so 'bulk' is never captured as an id)
router.post('/super-owner/gyms/bulk/suspend', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.bulkSuspendGyms);
router.post('/super-owner/gyms/bulk/reactivate', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.bulkReactivateGyms);

// Owner actions: suspend / reactivate / view owner
router.post('/super-owner/gyms/:id/suspend', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.suspendGym);
router.post('/super-owner/gyms/:id/reactivate', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.reactivateGym);
router.get('/super-owner/gyms/:id/owner', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getGymOwner);

// Website visibility
router.post('/super-owner/gyms/:id/website-visibility', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.toggleWebsiteVisibility);

// Filter options
router.get('/super-owner/gyms/filters', authMiddleware, allowRoles('super_owner'), superOwnerGymsController.getFilterOptions);

const financialController = require('../controllers/financial.controller');

// Owner Financial Dashboard
router.get('/owner/financial/dashboard', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), financialController.getDashboard);
router.get('/owner/financial/transactions', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), financialController.getTransactions);
router.get('/owner/financial/transactions/:id', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), financialController.getTransactionDetails);

// Super Owner aliases (same handlers, different scope)
router.get('/super-owner/financial/dashboard', authMiddleware, allowRoles('super_owner'), financialController.getDashboard);
router.get('/super-owner/financial/transactions', authMiddleware, allowRoles('super_owner'), financialController.getTransactions);
router.get('/super-owner/financial/transactions/:id', authMiddleware, allowRoles('super_owner'), financialController.getTransactionDetails);

// Super Owner Analytics
router.get('/super-owner/financial/analytics', authMiddleware, allowRoles('super_owner'), financialController.getAnalytics);

const sprint17 = require('../controllers/sprint17.controller');

// Owner Dashboard 
router.get('/owner/dashboard/v2', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerDashboardV2);

// Super Owner Dashboard 
router.get('/super-owner/dashboard/v2', authMiddleware, allowRoles('super_owner'), sprint17.getSuperOwnerDashboardV2);

// Global Drill-Down Endpoints 
router.get('/super-owner/trainees', authMiddleware, allowRoles('super_owner'), sprint17.getGlobalTrainees);
router.get('/super-owner/coaches', authMiddleware, allowRoles('super_owner'), sprint17.getGlobalCoaches);
router.get('/super-owner/owners', authMiddleware, allowRoles('super_owner'), sprint17.getGlobalOwners);
router.get('/super-owner/gyms', authMiddleware, allowRoles('super_owner'), sprint17.getGlobalGyms);

// Owner Drill-Down Endpoints 
router.get('/owner/financial-transactions', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerFinancialTransactions);
router.get('/owner/expenses', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerExpenses);
router.get('/owner/members', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerMembers);
router.get('/owner/payments', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerPayments);
router.get('/owner/coach-requests', authMiddleware, requireApprovedOwner, allowRoles('owner', 'super_owner'), sprint17.getOwnerCoachRequests);

// Super Owner Drill-Down Endpoints 
router.get('/super-owner/gym-revenue', authMiddleware, allowRoles('super_owner'), sprint17.getSuperOwnerGymRevenue);
router.get('/super-owner/trainee-payments', authMiddleware, allowRoles('super_owner'), sprint17.getSuperOwnerTraineePayments);
router.get('/super-owner/coach-payments', authMiddleware, allowRoles('super_owner'), sprint17.getSuperOwnerCoachPayments);
router.get('/super-owner/platform-financial', authMiddleware, allowRoles('super_owner'), sprint17.getSuperOwnerPlatformFinancial);

// ================= M3DL STORE MODULE (Sprint 19) =================
// Trainee Store + Super Owner Store Management. All rules enforced server-side.
const storeRouter = require('./store');
router.use('/store', storeRouter);

module.exports = router;
