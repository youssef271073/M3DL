/**
 * Enhanced central configuration for M3DL E2E tests.
 * All URLs, credentials, timeouts, endpoints, and environment settings in one place.
 * 
 * Frontend pages are served on FRONTEND_URL (default: http://localhost:8080)
 * Backend API is served on API_URL (default: http://localhost:5000)
 */
const config = {
  // Frontend URL for page navigation
  frontendURL: process.env.FRONTEND_URL || 'http://localhost:8080',

  // Base URL for the API
  baseURL: process.env.BASE_URL || process.env.API_URL || 'http://localhost:5000',

  // Timeouts
  timeouts: {
    navigation: 30000,
    api: 15000,
    assertion: 10000,
    waitForElement: 10000,
    animation: 5000,
    response: 20000,
  },

  // Viewports for responsive testing
  viewports: {
    mobile: { width: 375, height: 667 },
    tablet: { width: 768, height: 1024 },
    desktop: { width: 1280, height: 720 },
    desktopHD: { width: 1920, height: 1080 },
  },

  // API endpoints
  endpoints: {
    // Health
    health: '/api/health',

    // Authentication
    login: '/api/auth/login',
    register: '/api/auth/register',
    me: '/api/auth/me',
    logout: '/api/auth/logout',
    forgotPassword: '/api/auth/forgot-password',
    verifyOtp: '/api/auth/verify-otp',
    resetPassword: '/api/auth/reset-password',
    sendVerification: '/api/auth/send-verification',
    verifyEmail: '/api/auth/verify-email',
    updateProfile: '/api/auth/profile',
    updatePassword: '/api/auth/change-password',
    uploadAvatar: '/api/auth/avatar',
    removeAvatar: '/api/auth/avatar/remove',
    updateSettings: '/api/auth/settings',

    // Trainee
    traineeDashboard: '/api/auth/me', // fallback to /api/auth/me as there is no trainee dashboard
    traineePlan: '/api/trainee/plan/current',
    traineeWorkoutLogs: '/api/trainee/workout-logs',
    traineeWorkoutCurrent: '/api/trainee/workout/current',
    traineeWorkoutStart: '/api/trainee/workout/start',
    traineeWorkoutComplete: '/api/trainee/workout/complete',
    traineeExerciseLog: '/api/trainee/exercise/log',
    traineeDiet: '/api/trainee/diet',
    traineeDietComplete: '/api/trainee/diet/complete',
    traineeDietSkip: '/api/trainee/diet/skip',
    traineeWater: '/api/trainee/diet/water',
    traineeProgress: '/api/trainee/progress',
    traineeProgressOverview: '/api/trainee/progress/overview',
    traineeProgressWorkout: '/api/trainee/progress/workout',
    traineeProgressDiet: '/api/trainee/progress/diet',
    traineeProgressMeasurements: '/api/trainee/progress/measurements',
    traineeLeaderboard: '/api/leaderboard',
    traineeChat: '/api/trainee/chat',
    traineeNotifications: '/api/trainee/notifications',
    traineeSubscription: '/api/trainee/subscription',

    // Coach
    coachDashboard: '/api/coach/dashboard',
    coachTrainees: '/api/coach/trainees',
    coachTraineeDetail: '/api/coach/trainee',
    coachPlans: '/api/coach/plans',
    coachPlanCreate: '/api/coach/plans/create',
    coachPlanAssign: '/api/coach/plans/assign',
    coachWorkoutLogs: '/api/coach/trainee/workout-logs',
    coachDietLogs: '/api/coach/trainee/diet-logs',
    coachProgress: '/api/coach/trainee/progress',
    coachLeaderboard: '/api/coach/leaderboard',
    coachChat: '/api/coach/chat',
    coachReminderAnalytics: '/api/coach/reminder-analytics',
    coachWeeklySummaries: '/api/coach/weekly-summaries',

    // Owner
    ownerDashboard: '/api/owner/dashboard',
    ownerRevenue: '/api/owner/financial/dashboard',
    ownerRefunds: '/api/owner/refunds',
    ownerPayments: '/api/owner/payments',
    ownerGyms: '/api/owner/gyms',
    ownerCoaches: '/api/owner/coaches',
    ownerPackages: '/api/owner/packages',
    ownerStatistics: '/api/owner/statistics',
    ownerUsers: '/api/owner/users',
    ownerMuscles: '/api/owner/muscles',
    ownerExercises: '/api/owner/exercises',

    // Config data
    gyms: '/api/gyms',
    exercises: '/api/exercises',
    plans: '/api/plans',
    packages: '/api/packages',
    paymentRequests: '/api/payment-requests',
    notifications: '/api/notifications/mine',
    notificationMarkRead: '/api/notifications/read',
    notificationDelete: '/api/notifications/delete',
    notificationDeleteAll: '/api/notifications/delete-all',
    muscles: '/api/muscles',
    equipment: '/api/equipment',
  },

  // All HTML pages in the application (relative paths from www/)
  pages: {
    // Guest/Landing
    landing: '/',
    index: '/index.html',

    // Auth pages
    loginTrainee: '/login-trainee.html',
    loginCoach: '/login-coach.html',
    loginOwner: '/login-owner.html',
    registerTrainee: '/create-account-trainee.html',
    registerCoach: '/create-account-coach.html',
    registerOwner: '/create-account-owner.html',
    forgotPassword: '/forgot-password.html',
    verifyEmail: '/verify-email.html',

    // Trainee pages
    traineeHome: '/trainee-home.html',
    traineeWorkout: '/trainee-workout.html',
    traineeWorkoutApi: '/trainee-workout-api.html',
    traineeDiet: '/trainee-diet.html',
    traineeDietApi: '/trainee-diet-api.html',
    traineeProgress: '/trainee-progress.html',
    traineeProgressUnified: '/trainee-progress-unified.html',
    traineeProgressMuscle: '/trainee-progress-muscle.html',
    traineeProgressMuscles: '/trainee-progress-muscles.html',
    traineeLeaderboard: '/trainee-leaderboard.html',
    traineeChat: '/trainee-chat.html',
    traineeNotifications: '/notification-center.html',
    traineeProfile: '/trainee-myacc.html',
    traineeSubscription: '/trainee-subscription.html',
    traineeSubscriptionApi: '/trainee-subscription-api.html',
    traineeAi: '/trainee-ai.html',
    traineeMuscleKnowledge: '/trainee-muscle-knowledge.html',
    traineeMuscles: '/trainee-muscles.html',
    traineeExerciseProgress: '/trainee-exercise-progress.html',
    traineePendingRequest: '/trainee-pending-request.html',
    avatarUpload: '/avatar-upload.html',

    // Coach pages
    coachHome: '/coach-home.html',
    coachTrainees: '/coach-trainees.html',
    coachManageTrainee: '/coach-manage-trainee.html',
    coachPlans: '/coach-plans.html',
    coachPlanTemplates: '/coach-plan-templates.html',
    coachAssignPlan: '/coach-assign-plan.html',
    coachCustomizePlan: '/coach-customize-plan.html',
    coachManagePlan: '/coach-manage-plan.html',
    coachChat: '/coach-messages.html',
    coachProgress: '/coach-progress.html',
    coachProfile: '/coach-profile.html',
    coachMyAccount: '/coach-myacc.html',
    coachBrowse: '/coach-browse.html',
    coachExerciseLibrary: '/coach-exercise-library.html',
    coachReviews: '/coach-reviews.html',
    coachRequestHistory: '/coach-request-history.html',
    coachForm: '/coach-form.html',

    // Owner pages
    ownerHome: '/owner-home.html',
    ownerPayments: '/owner-payments.html',
    ownerRefunds: '/owner-refunds.html',
    ownerSettings: '/owner-settings.html',
    ownerCoaches: '/owner-coaches.html',
    ownerMuscles: '/owner-muscles.html',
    ownerCharts: '/owner-charts.html',
    ownerFinancial: '/owner-financial.html',
    ownerEquipment: '/owner-equipment.html',
    ownerLogo: '/owner-logo.html',
    ownerApprovals: '/owner-approvals.html',
    ownerPending: '/owner-pending.html',
    ownerTrainees: '/owner-trainees.html',
    ownerChat: '/owner-chat.html',

    // Super Owner pages
    superOwnerHome: '/super-owner-home.html',
    superOwnerOwners: '/super-owner-owners.html',
    superOwnerCharts: '/super-owner-charts.html',
    superOwnerPayments: '/super-owner-payments.html',
    superOwnerSubscriptions: '/super-owner-subscriptions.html',
    superOwnerProfile: '/my-profile-super-owner.html',

    // Other
    financeForm: '/finance-form.html',
    paymentVodafone: '/payment-vodafone.html',
    volunteerCoaches: '/volunteer-coaches.html',
  },

  // Test accounts — must match seeded data in the test database
  accounts: {
    owner: {
      email: process.env.TEST_OWNER_EMAIL || 'owner.test@m3dl.com',
      password: process.env.TEST_OWNER_PASSWORD || '123456',
      role: 'owner',
      name: 'Owner Test',
    },
    coach: {
      email: process.env.TEST_COACH_EMAIL || 'ahmed.samir@m3dl.com',
      password: process.env.TEST_COACH_PASSWORD || '123456',
      role: 'coach',
      name: 'Ahmed Samir',
    },
    trainee: {
      email: process.env.TEST_TRAINEE_EMAIL || 'ali.salah@m3dl.com',
      password: process.env.TEST_TRAINEE_PASSWORD || '123456',
      role: 'trainee',
      name: 'Ali Salah',
    },
    superOwner: {
      email: process.env.TEST_SUPER_OWNER_EMAIL || 'super.test@m3dl.com',
      password: process.env.TEST_SUPER_OWNER_PASSWORD || '123456',
      role: 'super_owner',
      name: 'Super Test',
    },
    invalid: {
      email: 'nonexistent@example.com',
      password: 'WrongPassword123!',
      role: 'invalid',
    },
  },

  // CSS files to verify (relative to www/)
  cssFiles: [
    '/css/theme.css',
    '/css/navigation.css',
    '/css/components.css',
    '/css/forms.css',
    '/css/leaderboard.css',
    '/css/notification-center.css',
    '/css/coach-browse.css',
    '/css/coach-profile.css',
    '/css/coach-request-history.css',
    '/css/coach-reviews.css',
    '/css/owner-approvals.css',
    '/css/owner-equipment.css',
    '/css/owner-logo.css',
    '/css/owner-muscles.css',
    '/css/owner-payments.css',
    '/css/owner-refunds.css',
    '/css/owner-settings.css',
    '/css/avatar-upload.css',
    '/css/avatar.css',
    '/css/trainee-pending-request.css',
    '/css/volunteer-coaches.css',
    '/auth-blue.css',
    '/avatar-upload.css',
    '/coach-browse.css',
    '/coach-profile.css',
    '/coach-request-history.css',
    '/coach-reviews.css',
    '/coach.css',
    '/notification-center.css',
    '/owner-approvals.css',
    '/owner-dashboard.css',
    '/owner-equipment.css',
    '/owner-logo.css',
    '/owner-muscles.css',
    '/owner-payments.css',
    '/owner-refunds.css',
    '/owner-settings.css',
    '/trainee-pending-request.css',
    '/trainee-progress-unified.css',
    '/trainee-style.css',
    '/trainee-workout-enhanced.css',
    '/volunteer-coaches.css',
  ],

  // JS files to verify (relative to www/)
  jsFiles: [
    '/js/api-config.js',
    '/js/dashboard-bindings.js',
    '/js/frontend-monitor.js',
    '/js/m3dl-api.js',
    '/js/m3dl-avatar.js',
    '/js/m3dl-chat.js',
    '/js/m3dl-exercise-visual.js',
    '/js/m3dl-owner-chat.js',
    '/js/m3dl-reminder.js',
    '/js/navigation.js',
    '/js/trainee-diet.js',
    '/js/trainee-progress.js',
    '/create-account-coach.js',
    '/dark-mode-global.js',
    '/trainee-workout.js',
  ],

  // Expected response shapes
  responses: {
    success: {
      health: { success: true, message: 'healthy' },
    },
    error: {
      unauthorized: { success: false },
      notFound: { success: false },
      validation: { success: false },
    },
  },

  // All page URLs for batch verification
  allPageUrls: function() {
    return Object.values(this.pages).filter(p => p !== '/');
  },
};

module.exports = config;