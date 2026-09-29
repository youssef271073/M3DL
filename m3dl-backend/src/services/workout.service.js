/**
 * Centralized workout service
 * All workout calculations (warm-up, progressive overload, etc.) live here.
 * Frontend should ONLY display returned values, never duplicate calculation logic.
 */
const prisma = require('../config/prisma');

/**
 * Calculate warm-up sets for an exercise based on target weight and plan exercise config.
 * @param {number} targetWeight - The working weight for the exercise
 * @param {number} warmupSet1Percent - Percentage for first warm-up set (default 50)
 * @param {number} warmupSet2Percent - Percentage for second warm-up set (default 75)
 * @returns {Array<{setNumber: number, weight: number, reps: number, percent: number}>}
 */
function calculateWarmupSets(targetWeight, warmupSet1Percent = 50, warmupSet2Percent = 75) {
  if (!targetWeight || targetWeight <= 0) return [];

  return [
    {
      setNumber: 1,
      weight: Math.round((targetWeight * warmupSet1Percent) / 100 * 2) / 2, // round to nearest 0.5
      reps: 10,
      percent: warmupSet1Percent,
    },
    {
      setNumber: 2,
      weight: Math.round((targetWeight * warmupSet2Percent) / 100 * 2) / 2, // round to nearest 0.5
      reps: 5,
      percent: warmupSet2Percent,
    },
  ];
}

/**
 * Get the previous workout weight for a given exercise by a trainee.
 * @param {string} traineeId
 * @param {string} exerciseId
 * @returns {Promise<number|null>} The highest weight used in the latest logged session
 */
async function getPreviousWorkoutWeight(traineeId, exerciseId) {
  const lastLog = await prisma.workoutLog.findFirst({
    where: {
      traineeId,
      exerciseId,
      isWarmup: false,
    },
    orderBy: { loggedAt: 'desc' },
  });
  return lastLog ? lastLog.weightKg : null;
}

/**
 * Get latest logs for a trainee's exercise (for showing previous performance).
 * @param {string} traineeId
 * @param {string} exerciseId
 * @param {number} limit - Max logs to return (default 3)
 * @returns {Promise<Array>}
 */
async function getLatestExerciseLogs(traineeId, exerciseId, limit = 3) {
  return prisma.workoutLog.findMany({
    where: {
      traineeId,
      exerciseId,
      isWarmup: false,
    },
    orderBy: { loggedAt: 'desc' },
    take: limit,
    select: {
      id: true,
      setNumber: true,
      weightKg: true,
      reps: true,
      difficulty: true,
      loggedAt: true,
    },
  });
}

/**
 * Check if a muscle group has already been warmed up in the current exercises list.
 * @param {Array} exercises - The list of plan exercises for the day
 * @param {number} currentIndex - Index of current exercise in the list
 * @returns {boolean}
 */
function isFirstExerciseForMuscleGroup(exercises, currentIndex) {
  if (currentIndex === 0) return true;
  const currentEx = exercises[currentIndex];
  if (!currentEx || !currentEx.exercise) return false;

  const currentMuscle = currentEx.exercise.primaryMuscle?.name || currentEx.exercise.muscle;

  // Check if any previous exercise targets the same muscle group
  for (let i = 0; i < currentIndex; i++) {
    const prevEx = exercises[i];
    if (!prevEx || !prevEx.exercise) continue;
    const prevMuscle = prevEx.exercise.primaryMuscle?.name || prevEx.exercise.muscle;
    if (prevMuscle && prevMuscle === currentMuscle) {
      return false;
    }
  }
  return true;
}

/**
 * Calculate suggested progressive overload weight.
 * @param {number} currentWeight - The current working weight
 * @param {number} increment - The increment amount (default 2.5kg)
 * @returns {number}
 */
function calculateProgressiveOverloadWeight(currentWeight, increment = 2.5) {
  return Math.round((currentWeight + increment) * 2) / 2; // round to nearest 0.5
}

/**
 * Create a workout session record.
 * @param {object} data - { traineeId, planId, planExerciseId, dayNumber }
 * @returns {Promise<object>} The created session
 */
async function createWorkoutSession(data) {
  return prisma.workoutSession.create({
    data: {
      traineeId: data.traineeId,
      planId: data.planId || null,
      planExerciseId: data.planExerciseId || null,
      dayNumber: data.dayNumber || 1,
      startedAt: new Date(),
      status: 'in_progress',
    },
  });
}

/**
 * Complete a workout session (update totals and set status to completed).
 * @param {string} sessionId
 * @returns {Promise<object>}
 */
async function completeWorkoutSession(sessionId) {
  const session = await prisma.workoutSession.findUnique({
    where: { id: sessionId },
    include: { logs: true },
  });
  if (!session) throw new Error('Session not found');

  const completedAt = new Date();
  const totalTimeSeconds = Math.floor((completedAt.getTime() - new Date(session.startedAt).getTime()) / 1000);

  // Calculate total volume from logs
  const totalVolume = session.logs
    .filter(l => !l.isWarmup)
    .reduce((sum, l) => sum + ((l.weightKg || 0) * (l.reps || 0)), 0);

  const completedExercises = new Set(
    session.logs.filter(l => !l.isWarmup).map(l => l.exerciseId)
  ).size;

  const completedSets = session.logs.filter(l => !l.isWarmup).length;

  return prisma.workoutSession.update({
    where: { id: sessionId },
    data: {
      status: 'completed',
      completedAt,
      totalTimeSeconds,
      totalVolume,
      exercisesCompleted: completedExercises,
      setsCompleted: completedSets,
    },
  });
}

/**
 * Calculate estimated calories burned during a workout.
 * @param {object} params
 * @param {number} params.weightKg - Trainee body weight
 * @param {number} params.totalTimeSeconds - Total workout time
 * @param {string} params.intensity - 'low' | 'moderate' | 'high'
 * @returns {number} Estimated calories
 */
function estimateCaloriesBurned({ weightKg = 70, totalTimeSeconds = 3600, intensity = 'moderate' }) {
  const MET = { low: 3.5, moderate: 5.0, high: 7.0 };
  const met = MET[intensity] || MET.moderate;
  const hours = totalTimeSeconds / 3600;
  return Math.round(met * weightKg * hours);
}

/**
 * Get the difficulty distribution for a session.
 * @param {Array} logs - Array of workout logs
 * @returns {{easy: number, moderate: number, hard: number}}
 */
function getDifficultyDistribution(logs) {
  const result = { easy: 0, moderate: 0, hard: 0 };
  logs.forEach(l => {
    if (l.difficulty === 'easy') result.easy++;
    else if (l.difficulty === 'hard') result.hard++;
    else result.moderate++;
  });
  return result;
}

module.exports = {
  calculateWarmupSets,
  getPreviousWorkoutWeight,
  getLatestExerciseLogs,
  isFirstExerciseForMuscleGroup,
  calculateProgressiveOverloadWeight,
  createWorkoutSession,
  completeWorkoutSession,
  estimateCaloriesBurned,
  getDifficultyDistribution,
};