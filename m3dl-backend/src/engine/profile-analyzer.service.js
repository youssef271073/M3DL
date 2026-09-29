'use strict';

/**
 * Profile Analyzer - Step 1 of the Workout Generation Pipeline
 * Reads the user profile and determines training parameters deterministically.
 * NO AI. NO LLM. NO random. Pure rule-based logic.
 */

// Target frequency configuration
const FREQUENCY_RULES = {
  upperBody: {
    chest: { default: 2, min: 2, max: 2 },
    back: { default: 2, min: 2, max: 2 },
    shoulders: { default: 2, min: 2, max: 2 },
    biceps: { default: 2, min: 2, max: 2 },
    triceps: { default: 2, min: 2, max: 2 }
  },
  legs: {
    default: 1,
    increaseGoal: ['muscle_gain', 'strength'],
    priorityTriggers: ['legs']
  }
};

// Weekly volume ranges by experience (sets per muscle per week)
const VOLUME_RANGES = {
  beginner: {
    chest: { min: 6, max: 10 },
    back: { min: 6, max: 10 },
    shoulders: { min: 4, max: 8 },
    biceps: { min: 4, max: 8 },
    triceps: { min: 4, max: 8 },
    legs: { min: 4, max: 8 },
    core: { min: 2, max: 4 },
    calves: { min: 2, max: 4 }
  },
  intermediate: {
    chest: { min: 8, max: 14 },
    back: { min: 8, max: 14 },
    shoulders: { min: 6, max: 12 },
    biceps: { min: 6, max: 10 },
    triceps: { min: 6, max: 10 },
    legs: { min: 6, max: 12 },
    core: { min: 3, max: 6 },
    calves: { min: 3, max: 6 }
  },
  advanced: {
    chest: { min: 10, max: 18 },
    back: { min: 10, max: 18 },
    shoulders: { min: 8, max: 14 },
    biceps: { min: 8, max: 14 },
    triceps: { min: 8, max: 14 },
    legs: { min: 8, max: 16 },
    core: { min: 4, max: 8 },
    calves: { min: 4, max: 8 }
  }
};

// Max exercises per day by experience
const MAX_EXERCISES_PER_DAY = {
  beginner: 6,
  intermediate: 8,
  advanced: 10
};

// Equipment mapping for gym types
const GYM_TYPE_EQUIPMENT = {
  basic: ['barbell', 'dumbbell', 'bench', 'pull_up_bar', 'cable'],
  standard: ['barbell', 'dumbbell', 'bench', 'pull_up_bar', 'cable', 'leg_press', 'lat_pulldown', 'smith_machine'],
  premium: ['barbell', 'dumbbell', 'bench', 'pull_up_bar', 'cable', 'leg_press', 'lat_pulldown', 'smith_machine', 'hack_squat', 'pec_deck', 'shoulder_press_machine', 'leg_extension', 'leg_curl', 'calf_raise_machine']
};

/**
 * Analyze a trainee profile and determine training parameters.
 * @param {Object} traineeProfile - The trainee profile from DB
 * @param {Object} options - Additional options (priorityMuscle, availableDays, gymType, availableEquipment, injuries)
 * @returns {Object} Analyzed profile with deterministic training parameters
 */
function analyzeProfile(traineeProfile, options = {}) {
  const {
    priorityMuscle = 'no_preference',
    availableDays = 3,
    gymType = 'standard',
    availableEquipment = [],
    injuries = []
  } = options;

  const goal = (traineeProfile.goal || 'general_fitness').toLowerCase();
  const experience = (traineeProfile.experience || 'beginner').toLowerCase();
  const age = traineeProfile.age || 25;
  const gender = traineeProfile.gender || 'male';

  // Validate experience
  const validExperience = validateExperience(experience);

  // Determine weekly frequency for each muscle group
  const frequency = determineFrequency(goal, priorityMuscle);

  // Determine weekly volume
  const weeklyVolume = calculateWeeklyVolume(validExperience, goal, priorityMuscle, availableDays);

  // Determine max exercises per day
  const maxExercises = MAX_EXERCISES_PER_DAY[validExperience] || 6;

  // Resolve equipment list
  const equipment = resolveEquipment(gymType, availableEquipment);

  // Filter injuries
  const injuryFilter = normalizeInjuries(injuries);

  return {
    age,
    gender,
    goal,
    experience: validExperience,
    availableDays: clampDays(availableDays),
    priorityMuscle: normalizePriorityMuscle(priorityMuscle),
    frequency,
    weeklyVolume,
    maxExercises,
    equipment,
    injuries: injuryFilter
  };
}

function validateExperience(experience) {
  const valid = ['beginner', 'intermediate', 'advanced'];
  if (valid.includes(experience)) return experience;
  return 'beginner';
}

function clampDays(days) {
  if (days < 2) return 2;
  if (days > 6) return 6;
  return Math.floor(days);
}

function normalizePriorityMuscle(muscle) {
  const normalized = (muscle || '').toLowerCase().trim();
  const valid = ['chest', 'back', 'shoulders', 'arms', 'legs', 'no_preference'];
  if (valid.includes(normalized)) return normalized;
  return 'no_preference';
}

function normalizeInjuries(injuries) {
  if (!Array.isArray(injuries)) return [];
  return injuries.map(i => (i || '').toLowerCase().trim()).filter(Boolean);
}

function resolveEquipment(gymType, availableEquipment) {
  if (Array.isArray(availableEquipment) && availableEquipment.length > 0) {
    return availableEquipment;
  }
  return GYM_TYPE_EQUIPMENT[gymType] || GYM_TYPE_EQUIPMENT.standard;
}

/**
 * Determine weekly frequency for each muscle group.
 */
function determineFrequency(goal, priorityMuscle) {
  const frequency = {};

  // Upper body: always 2x
  Object.keys(FREQUENCY_RULES.upperBody).forEach(muscle => {
    frequency[muscle] = 2;
  });

  // Legs: default 1x, can be 2x
  let legsFrequency = FREQUENCY_RULES.legs.default;
  if (FREQUENCY_RULES.legs.increaseGoal.includes(goal)) {
    legsFrequency = 2;
  }
  if (FREQUENCY_RULES.legs.priorityTriggers.includes(priorityMuscle)) {
    legsFrequency = 2;
  }
  frequency.legs = legsFrequency;

  return frequency;
}

/**
 * Calculate weekly volume (sets) for each muscle group.
 */
function calculateWeeklyVolume(experience, goal, priorityMuscle, availableDays) {
  const ranges = VOLUME_RANGES[experience] || VOLUME_RANGES.beginner;
  const volume = {};

  // Base volume - use mid-point of ranges
  const baseMultiplier = availableDays >= 5 ? 1.2 : availableDays <= 2 ? 0.8 : 1.0;

  Object.entries(ranges).forEach(([muscle, range]) => {
    let sets = Math.round((range.min + range.max) / 2 * baseMultiplier);

    // Apply priority muscle boost (+30%)
    if (priorityMuscle === muscle || 
        (priorityMuscle === 'arms' && ['biceps', 'triceps'].includes(muscle))) {
      sets = Math.round(sets * 1.3);
    }

    // Cap within range
    volume[muscle] = Math.min(Math.max(sets, range.min), range.max);
  });

  return volume;
}

module.exports = {
  analyzeProfile,
  determineFrequency,
  calculateWeeklyVolume,
  resolveEquipment,
  VOLUME_RANGES,
  MAX_EXERCISES_PER_DAY
};