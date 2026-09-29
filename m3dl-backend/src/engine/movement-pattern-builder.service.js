'use strict';

/**
 * Movement Pattern Builder - Step 3 of the Workout Generation Pipeline
 * Never generates workouts directly. Builds movement patterns first.
 * Movement patterns guarantee balanced training.
 */

const movementPatterns = require('./data/movement-patterns.json').movementPatterns;

/**
 * Build movement patterns from a template day configuration.
 * @param {Object} templateDay - A day from the selected template
 * @param {Object} analyzedProfile - The analyzed user profile
 * @returns {Array} Array of movement pattern objects for the day
 */
function buildDayMovementPatterns(templateDay, analyzedProfile) {
  const patterns = templateDay.movementPatterns || [];
  const maxExercises = Math.min(
    templateDay.maxExercises || analyzedProfile.maxExercises,
    analyzedProfile.maxExercises
  );

  return patterns.map((patternName, index) => {
    const patternDef = movementPatterns.find(p => p.name === patternName) || null;
    return {
      movementPattern: patternName,
      category: patternDef ? patternDef.category : 'general',
      primaryMuscles: patternDef ? patternDef.primaryMuscles : [],
      secondaryMuscles: patternDef ? patternDef.secondaryMuscles : [],
      priority: patternDef ? patternDef.priority : 0,
      order: index + 1,
      exerciseFamilies: patternDef ? patternDef.exerciseFamilies : []
    };
  });
}

/**
 * Build movement patterns for all days in a template.
 * @param {Object} template - The selected workout template
 * @param {Object} analyzedProfile - The analyzed user profile
 * @returns {Array} Array of day objects, each containing movement patterns
 */
function buildAllMovementPatterns(template, analyzedProfile) {
  const { priorityMuscle, weeklyVolume } = analyzedProfile;

  return (template.days || []).map(day => {
    const patterns = buildDayMovementPatterns(day, analyzedProfile);

    // Inject priority muscle patterns if needed
    const enhancedPatterns = injectPriorityPatterns(patterns, priorityMuscle, day.dayNumber, template.days.length);

    return {
      dayNumber: day.dayNumber,
      name: day.name,
      focus: day.focus,
      maxExercises: Math.min(day.maxExercises || analyzedProfile.maxExercises, analyzedProfile.maxExercises),
      minExercises: day.minExercises || 3,
      movementPatterns: enhancedPatterns
    };
  });
}

/**
 * Inject extra movement patterns for priority muscles.
 * Distributes extra volume across the week (never overloads a single day).
 */
function injectPriorityPatterns(patterns, priorityMuscle, currentDay, totalDays) {
  if (priorityMuscle === 'no_preference') return patterns;

  const priorityPatterns = getPriorityMovementPatterns(priorityMuscle);
  if (priorityPatterns.length === 0) return patterns;

  const enhanced = [...patterns];

  // Check if any priority pattern already exists
  const existing = new Set(enhanced.map(p => p.movementPattern));
  const isMultipleOfTwo = totalDays >= 4 && currentDay % 2 === 0;

  // Add priority patterns that don't already exist, distributing across days
  for (const pp of priorityPatterns) {
    if (!existing.has(pp)) {
      // Add on certain days to distribute volume
      if (totalDays <= 3) {
        // For 2-3 days: add to all days
        enhanced.push({
          movementPattern: pp,
          category: getPatternCategory(pp),
          primaryMuscles: getPatternMuscles(pp),
          secondaryMuscles: [],
          priority: 0,
          order: enhanced.length + 1,
          exerciseFamilies: getPatternFamilies(pp)
        });
      } else if (isMultipleOfTwo) {
        // For 4+ days: add on alternating days only
        enhanced.push({
          movementPattern: pp,
          category: getPatternCategory(pp),
          primaryMuscles: getPatternMuscles(pp),
          secondaryMuscles: [],
          priority: 0,
          order: enhanced.length + 1,
          exerciseFamilies: getPatternFamilies(pp)
        });
      }
    }
  }

  return enhanced;
}

/**
 * Get movement patterns for a priority muscle.
 */
function getPriorityMovementPatterns(priorityMuscle) {
  const map = {
    chest: ['Incline Push'],
    back: ['Vertical Pull'],
    shoulders: ['Vertical Push'],
    arms: ['Isolation Arms'],
    legs: ['Squat', 'Hip Hinge']
  };
  return map[priorityMuscle] || [];
}

function getPatternCategory(patternName) {
  const p = movementPatterns.find(m => m.name === patternName);
  return p ? p.category : 'general';
}

function getPatternMuscles(patternName) {
  const p = movementPatterns.find(m => m.name === patternName);
  return p ? p.primaryMuscles : [];
}

function getPatternFamilies(patternName) {
  const p = movementPatterns.find(m => m.name === patternName);
  return p ? p.exerciseFamilies : [];
}

/**
 * Get all movement patterns database.
 */
function getAllMovementPatterns() {
  return JSON.parse(JSON.stringify(movementPatterns));
}

module.exports = {
  buildDayMovementPatterns,
  buildAllMovementPatterns,
  getAllMovementPatterns
};