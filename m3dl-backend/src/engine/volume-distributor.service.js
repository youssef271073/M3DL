'use strict';

/**
 * Weekly Volume Distributor - Step 6 of the Workout Generation Pipeline
 * Distributes volume across all training days.
 * Never places all priority volume into one workout. Respects recovery.
 */

/**
 * Distribute weekly volume across all training days.
 * @param {Array} dayPatterns - Array of day objects with movement patterns
 * @param {Object} analyzedProfile - The analyzed user profile
 * @returns {Array} Days with volume distribution applied
 */
function distributeVolume(dayPatterns, analyzedProfile) {
  const { weeklyVolume, experience, priorityMuscle, availableDays } = analyzedProfile;

  const totalDays = dayPatterns.length;
  if (totalDays === 0) return [];

  // Calculate total sets from movement patterns
  const distributedDays = dayPatterns.map((day, index) => {
    const patternCount = day.movementPatterns.length;

    // Calculate sets per exercise based on experience
    let setsPerExercise = getBaseSetsPerExercise(experience);

    // Adjust if priority day (distribute extra volume)
    if (priorityMuscle !== 'no_preference' && isPriorityDay(day, priorityMuscle, index, totalDays)) {
      setsPerExercise = Math.round(setsPerExercise * 1.2);
    }

    // Calculate total sets for this day
    let totalSets = patternCount * setsPerExercise;

    // Ensure we don't exceed max exercises * max sets
    const maxSetsPerDay = day.maxExercises * 6;
    totalSets = Math.min(totalSets, maxSetsPerDay);

    // Build exercise volume assignments
    const exerciseVolumes = day.movementPatterns.map((pattern, pIndex) => {
      const patternSets = getSetsForPattern(pattern, setsPerExercise, priorityMuscle, pIndex);
      return {
        movementPattern: pattern.movementPattern,
        sets: patternSets,
        reps: getRepsForPattern(pattern, experience, analyzedProfile.goal),
        restSeconds: getRestSecondsForPattern(pattern, experience)
      };
    });

    return {
      ...day,
      totalSets,
      totalExercises: patternCount,
      dayVolume: totalSets,
      exerciseVolumes
    };
  });

  return distributedDays;
}

/**
 * Get base sets per exercise based on experience.
 */
function getBaseSetsPerExercise(experience) {
  const map = {
    beginner: 3,
    intermediate: 4,
    advanced: 4
  };
  return map[experience] || 3;
}

/**
 * Determine if this day should receive priority muscle volume.
 */
function isPriorityDay(day, priorityMuscle, dayIndex, totalDays) {
  if (priorityMuscle === 'no_preference') return false;

  // Distribute priority volume across multiple days
  if (totalDays >= 4) {
    return dayIndex % 2 === 0; // Every other day
  }

  if (totalDays >= 3) {
    // For 3 days, distribute across all days with slight preference
    // Days 1 and 3 get priority boost
    return dayIndex === 0 || dayIndex === totalDays - 1;
  }

  // For 2 days: both days get priority
  return true;
}

/**
 * Get sets for a specific movement pattern.
 */
function getSetsForPattern(pattern, baseSets, priorityMuscle, patternIndex) {
  let sets = baseSets;

  // Compound patterns get one extra set
  if (['Squat', 'Hip Hinge', 'Horizontal Push', 'Horizontal Pull'].includes(pattern.movementPattern)) {
    sets += 1;
  }

  // Priority muscle boost for matching patterns
  if (priorityMuscle !== 'no_preference') {
    const priorityBoost = getPriorityMuscleBoost(priorityMuscle, pattern);
    sets += priorityBoost;
  }

  // Cap sets between 2 and 6
  return Math.min(Math.max(sets, 2), 6);
}

/**
 * Get additional sets for priority muscle movement patterns.
 */
function getPriorityMuscleBoost(priorityMuscle, pattern) {
  const map = {
    chest: { 'Horizontal Push': 1, 'Incline Push': 1 },
    back: { 'Horizontal Pull': 1, 'Vertical Pull': 1 },
    shoulders: { 'Vertical Push': 1, 'Isolation Shoulders': 1 },
    arms: { 'Isolation Arms': 1 },
    legs: { 'Squat': 1, 'Hip Hinge': 1 }
  };

  const boosts = map[priorityMuscle];
  if (boosts && boosts[pattern.movementPattern]) {
    return boosts[pattern.movementPattern];
  }

  return 0;
}

/**
 * Get reps for a movement pattern based on experience and goal.
 */
function getRepsForPattern(pattern, experience, goal) {
  // Strength: lower reps
  if (goal === 'strength') {
    if (['Squat', 'Hip Hinge', 'Horizontal Push', 'Horizontal Pull'].includes(pattern.movementPattern)) {
      return '5-8';
    }
    return '6-10';
  }

  // Hypertrophy: moderate reps
  if (goal === 'muscle_gain') {
    if (['Squat', 'Hip Hinge'].includes(pattern.movementPattern)) {
      return '8-12';
    }
    if (['Horizontal Push', 'Horizontal Pull', 'Vertical Push', 'Vertical Pull'].includes(pattern.movementPattern)) {
      return '8-12';
    }
    if (['Isolation Arms', 'Isolation Shoulders'].includes(pattern.movementPattern)) {
      return '10-15';
    }
    return '10-15';
  }

  // General/fat loss: moderate reps
  if (goal === 'fat_loss') {
    return '10-15';
  }

  // Default hypertrophy range
  return '8-12';
}

/**
 * Get rest seconds for a movement pattern based on experience.
 */
function getRestSecondsForPattern(pattern, experience) {
  if (['Squat', 'Hip Hinge', 'Horizontal Push', 'Horizontal Pull'].includes(pattern.movementPattern)) {
    if (experience === 'beginner') return 90;
    if (experience === 'advanced') return 120;
    return 90;
  }

  if (['Vertical Push', 'Vertical Pull'].includes(pattern.movementPattern)) {
    return 60;
  }

  // Isolation and core
  return 45;
}

module.exports = {
  distributeVolume,
  getBaseSetsPerExercise,
  getRepsForPattern,
  getRestSecondsForPattern
};