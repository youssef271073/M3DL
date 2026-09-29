/**
 * Workout Reminder Controller
 * Manages workout reminder preferences, scheduling, and analytics
 */
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getTraineeProfileForUser } = require('../utils/access');
const reminderService = require('../services/reminder.service');

/**
 * GET /api/trainee/reminder
 * Get current reminder settings
 */
const getReminder = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const reminder = await reminderService.getOrCreateReminder(traineeProfile.id);
  success(res, reminder, 'Reminder loaded');
});

/**
 * POST /api/trainee/reminder
 * Save reminder settings (preferred time, days, enabled, etc.)
 */
const saveReminder = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const reminder = await reminderService.saveReminder(traineeProfile.id, req.body);
  success(res, reminder, 'Reminder saved');
});

/**
 * POST /api/trainee/reminder/log-workout-started
 * Called when a workout session starts (to track reminder effectiveness)
 */
const logWorkoutStarted = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  await reminderService.logWorkoutStarted(traineeProfile.id);
  success(res, { logged: true }, 'Workout start logged for reminder tracking');
});

/**
 * GET /api/trainee/reminder/ai-suggestion
 * Get AI suggestion for optimal reminder time
 */
const getAISuggestion = asyncHandler(async (req, res) => {
  const traineeProfile = req.traineeProfile || await getTraineeProfileForUser(req.user.id);
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'PROFILE_NOT_FOUND');

  const suggestion = await reminderService.getAISuggestion(traineeProfile.id);
  success(res, suggestion || { suggested: false }, 'AI suggestion loaded');
});

/**
 * GET /api/coach/trainees/:traineeId/reminder-analytics
 * Get reminder analytics for a specific trainee (coach only)
 */
const getTraineeReminderAnalytics = asyncHandler(async (req, res) => {
  const { traineeId } = req.params;
  const { weekStart, weekEnd } = req.query;

  const start = weekStart ? new Date(weekStart) : new Date(new Date().setDate(new Date().getDate() - 7));
  const end = weekEnd ? new Date(weekEnd) : new Date();

  const analytics = await reminderService.getReminderAnalytics(traineeId, start, end);
  success(res, analytics, 'Reminder analytics loaded');
});

/**
 * GET /api/coach/reminder-analytics
 * Get reminder analytics for all coach's trainees
 */
const getCoachReminderAnalytics = asyncHandler(async (req, res) => {
  const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: req.user.id } });
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'PROFILE_NOT_FOUND');

  const { weekStart, weekEnd } = req.query;
  const start = weekStart ? new Date(weekStart) : new Date(new Date().setDate(new Date().getDate() - 7));
  const end = weekEnd ? new Date(weekEnd) : new Date();

  const relations = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfile.id, status: 'active' },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  const analytics = [];
  for (const rel of relations) {
    const traineeAnalytics = await reminderService.getReminderAnalytics(rel.trainee.id, start, end);
    analytics.push({
      traineeId: rel.trainee.id,
      traineeName: rel.trainee.user.name,
      ...traineeAnalytics,
    });
  }

  success(res, analytics, 'Coach reminder analytics loaded');
});

module.exports = {
  getReminder,
  saveReminder,
  logWorkoutStarted,
  getAISuggestion,
  getTraineeReminderAnalytics,
  getCoachReminderAnalytics,
};