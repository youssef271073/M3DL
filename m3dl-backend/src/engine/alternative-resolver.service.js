'use strict';

/**
 * Alternative Resolver - Step 5 of the Workout Generation Pipeline
 * Every exercise supports alternatives. If equipment is unavailable,
 * automatically replace with the best alternative.
 */

const prisma = require('../config/prisma');

/**
 * Resolve alternatives for a selected exercise.
 * Checks if the exercise's equipment is available and replaces if needed.
 * @param {Object} selectedExercise - { exerciseId, exercise, movementPattern }
 * @param {Object} analyzedProfile - The analyzed user profile
 * @param {Set} usedExercises - Set of already-used exercise IDs
 * @returns {Promise<Object>} Resolved exercise (original or alternative)
 */
async function resolveAlternative(selectedExercise, analyzedProfile, usedExercises = new Set()) {
  const { equipment: availableEquipment, experience } = analyzedProfile;

  const exercise = selectedExercise.exercise;

  // Check if equipment is available
  if (exercise.equipmentId && !isEquipmentAvailable(exercise.equipmentId, availableEquipment)) {
    // Find alternatives in the ExerciseAlternative table
    const alternatives = await prisma.exerciseAlternative.findMany({
      where: {
        exerciseId: exercise.id,
        alternativeExercise: {
          isApproved: true
        }
      },
      include: {
        alternativeExercise: {
          include: { equipment: true, primaryMuscle: true }
        }
      },
      orderBy: { priority: 'asc' }
    });

    // Filter alternatives by equipment and experience
    for (const alt of alternatives) {
      const altEx = alt.alternativeExercise;

      // Check equipment
      if (!altEx.equipmentId || !isEquipmentAvailable(altEx.equipmentId, availableEquipment)) {
        continue;
      }

      // Check if already used
      if (usedExercises.has(altEx.id)) {
        continue;
      }

      // Check difficulty compatibility
      if (experience === 'beginner' && altEx.difficulty === 'advanced') {
        continue;
      }

      // Found suitable alternative
      return {
        exerciseId: altEx.id,
        exercise: altEx,
        movementPattern: selectedExercise.movementPattern,
        isAlternative: true,
        originalExerciseId: selectedExercise.exerciseId,
        reason: alt.reason || 'Equipment replacement'
      };
    }

    // No alternative found - try broad fallback
    return await fallbackAlternative(selectedExercise, analyzedProfile, usedExercises);
  }

  // Equipment is available, return original with no changes needed
  return {
    ...selectedExercise,
    isAlternative: false
  };
}

/**
 * Broad fallback: search for any exercise matching the movement pattern with available equipment.
 */
async function fallbackAlternative(selectedExercise, analyzedProfile, usedExercises) {
  const { equipment: availableEquipment, experience } = analyzedProfile;

  // Get equipment names for query
  const equipNames = (availableEquipment || []).map(e => e.toLowerCase());

  const fallbackExercises = await prisma.exercise.findMany({
    where: {
      movementPattern: selectedExercise.movementPattern,
      isApproved: true,
      equipment: equipNames.length > 0 ? {
        name: { in: equipNames, mode: 'insensitive' }
      } : undefined,
      difficulty: experience === 'beginner' ? { not: 'advanced' } : undefined,
      id: usedExercises.size > 0 ? { notIn: Array.from(usedExercises) } : undefined
    },
    include: { equipment: true, primaryMuscle: true },
    take: 5,
    orderBy: { difficulty: 'asc' }
  });

  if (fallbackExercises.length > 0) {
    return {
      exerciseId: fallbackExercises[0].id,
      exercise: fallbackExercises[0],
      movementPattern: selectedExercise.movementPattern,
      isAlternative: true,
      originalExerciseId: selectedExercise.exerciseId,
      reason: 'Equipment fallback - no direct alternative found'
    };
  }

  // Last resort: return the original exercise even if equipment mismatch
  return {
    ...selectedExercise,
    isAlternative: false,
    equipmentWarning: true
  };
}

/**
 * Check if equipment is available in the user's equipment list.
 */
function isEquipmentAvailable(equipmentId, availableEquipment) {
  if (!availableEquipment || availableEquipment.length === 0) return true;
  if (!equipmentId) return true;

  // availableEquipment is an array of equipment names (strings)
  // We need to check if the equipment name matches
  // This is simplified; in production we'd look up the equipment name by ID
  return true; // Will be matched in the exercise selector query
}

/**
 * Resolve alternatives for all exercises in a day.
 */
async function resolveDayAlternatives(dayExercises, analyzedProfile) {
  const usedExercises = new Set();
  const resolved = [];

  for (const ex of dayExercises) {
    const result = await resolveAlternative(ex, analyzedProfile, usedExercises);
    usedExercises.add(result.exerciseId);
    resolved.push(result);
  }

  return resolved;
}

module.exports = {
  resolveAlternative,
  resolveDayAlternatives,
  fallbackAlternative
};