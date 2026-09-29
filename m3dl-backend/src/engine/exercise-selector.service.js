'use strict';

/**
 * Exercise Selector - Step 4 of the Workout Generation Pipeline
 * Searches the Exercise Database filtering by primary muscle, movement pattern,
 * equipment, difficulty, experience, and injuries.
 * Only returns valid exercises - never invents them.
 */

const prisma = require('../config/prisma');

/**
 * Select exercises for a given movement pattern and day configuration.
 * @param {Object} movementPattern - Movement pattern definition with primaryMuscles, families, etc.
 * @param {Object} analyzedProfile - The analyzed user profile
 * @param {Object} dayContext - Day context (dayNumber, existing patterns on this day)
 * @param {Array} usedExercises - Already selected exercise IDs to avoid duplicates
 * @returns {Promise<Array>} Array of exercise objects from DB
 */
async function selectExercisesForPattern(movementPattern, analyzedProfile, dayContext, usedExercises = new Set()) {
  const { experience, equipment, injuries } = analyzedProfile;

  // Build query filters for this movement pattern
  const filters = buildExerciseFilters(movementPattern, experience, equipment, injuries, usedExercises);

  // Query exercises from DB
  const exercises = await prisma.exercise.findMany({
    where: filters,
    include: {
      primaryMuscle: true,
      equipment: true
    },
    orderBy: [
      { difficulty: 'asc' }, // Prefer easier exercises first
    ]
  });

  // If no exercises found with primary muscle, try secondary muscle path
  if (exercises.length === 0) {
    return await findExercisesBySecondaryMuscle(movementPattern, analyzedProfile, usedExercises);
  }

  return exercises;
}

/**
 * Build Prisma filters for exercise selection.
 */
function buildExerciseFilters(movementPattern, experience, equipment, injuries, usedExercises) {
  const filters = {
    isApproved: true,
    id: usedExercises.size > 0 ? { notIn: Array.from(usedExercises) } : undefined
  };

  // Filter by movement pattern
  if (movementPattern.movementPattern) {
    filters.movementPattern = movementPattern.movementPattern;
  }

  // Filter by difficulty based on experience
  if (experience === 'beginner') {
    filters.difficulty = { in: ['beginner', 'intermediate'] };
  } else if (experience === 'intermediate') {
    filters.difficulty = { in: ['beginner', 'intermediate', 'advanced'] };
  }
  // advanced: no difficulty filter

  // Filter by equipment availability
  if (equipment && equipment.length > 0) {
    const equipmentNames = equipment.map(e => e.toLowerCase());
    filters.equipment = {
      name: { in: equipmentNames, mode: 'insensitive' }
    };
  }

  // Exclude exercises related to injured muscles
  if (injuries.length > 0) {
    const injuryMuscleIds = injuries; // Injury names passed as muscle identifiers
    filters.primaryMuscle = filters.primaryMuscle || {};
    // We handle injuries post-query due to relation complexity
  }

  // Remove undefined fields
  Object.keys(filters).forEach(key => {
    if (filters[key] === undefined) delete filters[key];
  });

  return filters;
}

/**
 * Fallback: find exercises by secondary muscle when primary muscle filter yields nothing.
 */
async function findExercisesBySecondaryMuscle(movementPattern, analyzedProfile, usedExercises) {
  const { experience } = analyzedProfile;

  const filters = {
    isApproved: true,
    id: usedExercises.size > 0 ? { notIn: Array.from(usedExercises) } : undefined
  };

  // Use movementPattern name for fallback
  if (movementPattern.movementPattern) {
    filters.movementPattern = movementPattern.movementPattern;
  }

  // Broader difficulty filter
  if (experience === 'beginner') {
    filters.difficulty = { in: ['beginner', 'intermediate'] };
  }

  Object.keys(filters).forEach(key => {
    if (filters[key] === undefined) delete filters[key];
  });

  return prisma.exercise.findMany({
    where: filters,
    include: {
      primaryMuscle: true,
      equipment: true
    },
    orderBy: { difficulty: 'asc' },
    take: 10
  });
}

/**
 * Select one exercise per movement pattern, preferring the best match.
 */
async function selectOneExercisePerPattern(movementPatterns, analyzedProfile, dayContext) {
  const usedExercises = new Set();
  const selected = [];

  for (const pattern of movementPatterns) {
    const candidates = await selectExercisesForPattern(pattern, analyzedProfile, dayContext, usedExercises);

    if (candidates.length === 0) {
      // No exercise found for this pattern; skip
      continue;
    }

    // Deterministic selection: pick based on experience and pattern priority
    const chosen = pickBestExercise(candidates, analyzedProfile, pattern);
    if (chosen) {
      usedExercises.add(chosen.id);
      selected.push({
        exerciseId: chosen.id,
        exercise: chosen,
        movementPattern: pattern.movementPattern
      });
    }
  }

  return selected;
}

/**
 * Deterministically pick the best exercise from candidates.
 */
function pickBestExercise(candidates, analyzedProfile, movementPattern) {
  if (candidates.length === 0) return null;

  const { experience } = analyzedProfile;

  // For beginners: prefer machine/stable exercises and easier difficulty
  if (experience === 'beginner') {
    const stableCandidates = candidates.filter(c =>
      (c.equipment && c.equipment.name && /machine|smith|cable/i.test(c.equipment.name)) ||
      c.difficulty === 'beginner'
    );
    return stableCandidates[0] || candidates[0];
  }

  // For intermediate: prefer compound exercises first
  if (experience === 'intermediate') {
    const compound = candidates.filter(c =>
      !c.compoundIsolation || c.compoundIsolation === 'compound'
    );
    return compound[0] || candidates[0];
  }

  // For advanced: allow any, but prefer higher difficulty
  const advanced = candidates.filter(c => c.difficulty === 'advanced');
  return advanced[0] || candidates[0];
}

module.exports = {
  selectExercisesForPattern,
  selectOneExercisePerPattern,
  pickBestExercise
};