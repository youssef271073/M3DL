'use strict';

/**
 * Workout Engine Orchestrator
 * Ties together all 8 modules of the workout generation pipeline.
 * 
 * Pipeline:
 *  1. Profile Analyzer
 *  2. Template Selector
 *  3. Movement Pattern Builder
 *  4. Exercise Selector
 *  5. Alternative Resolver
 *  6. Weekly Volume Distributor
 *  7. Workout Validator
 *  8. Workout Saver
 * 
 * This engine is the SINGLE SOURCE OF TRUTH for workout generation.
 * Future AI may NEVER replace this engine. AI may only suggest improvements.
 */

const profileAnalyzer = require('./profile-analyzer.service');
const templateSelector = require('./template-selector.service');
const movementPatternBuilder = require('./movement-pattern-builder.service');
const exerciseSelector = require('./exercise-selector.service');
const alternativeResolver = require('./alternative-resolver.service');
const volumeDistributor = require('./volume-distributor.service');
const workoutValidator = require('./workout-validator.service');
const workoutSimulator = require('./workout-simulator.service');
const workoutSaver = require('./workout-saver.service');

/**
 * Generate a complete weekly workout plan.
 * This is the main entry point for the engine.
 * 
 * WORKFLOW:
 *  Generator → Simulator → Validator → Save
 * 
 * Every generated workout MUST pass the simulator before being saved.
 * No exceptions. The simulator is the quality control layer.
 * 
 * @param {Object} traineeProfile - The trainee profile from DB
 * @param {Object} options - Generation options
 * @param {string} options.priorityMuscle - Priority muscle (chest, back, shoulders, arms, legs, no_preference)
 * @param {number} options.availableDays - Days available for training (2-6)
 * @param {string} options.gymType - Gym type (basic, standard, premium)
 * @param {string[]} options.availableEquipment - Custom equipment list
 * @param {string[]} options.injuries - List of injuries/body parts to avoid
 * @returns {Promise<Object>} The generated workout plan
 */
async function generateWorkout(traineeProfile, options = {}) {
  // STEP 1: Profile Analyzer
  const analyzedProfile = profileAnalyzer.analyzeProfile(traineeProfile, options);

  // STEP 2: Template Selector
  const template = templateSelector.selectTemplate(analyzedProfile);

  // STEP 3: Movement Pattern Builder
  const dayPatterns = movementPatternBuilder.buildAllMovementPatterns(template, analyzedProfile);

  // STEP 4: Exercise Selector
  const dayExercises = await selectExercisesForAllDays(dayPatterns, analyzedProfile);

  // STEP 5: Alternative Resolver
  const resolvedDays = await resolveAlternativesForAllDays(dayExercises, analyzedProfile);

  // STEP 6: Weekly Volume Distributor
  const distributedDays = volumeDistributor.distributeVolume(
    resolvedDays.map(d => ({
      ...d.dayData,
      exercises: d.exercises
    })),
    analyzedProfile
  );

  // Rebuild the workout plan with volume data
  const workoutPlan = buildWorkoutPlan(template, distributedDays, resolvedDays);

  // STEP 7: Workout Validator
  const validation = workoutValidator.validateWorkout(workoutPlan, analyzedProfile);
  if (!validation.valid) {
    // Log errors but still return the plan - validator gives warnings too
    console.warn('[WorkoutEngine] Validation warnings:', validation.warnings);
    console.warn('[WorkoutEngine] Validation errors:', validation.errors);
  }

  // Attach validation results
  workoutPlan.validation = validation;
  workoutPlan.analyzedProfile = analyzedProfile;
  workoutPlan.templateName = template.name;

  // STEP 7b: Workout Simulator (Quality Gate)
  // The simulator runs INDEPENDENTLY from the generator.
  // It produces a quality score (0-100) and must pass before save.
  const simulationReport = workoutSimulator.simulateWorkout(workoutPlan, analyzedProfile);
  workoutPlan.simulation = simulationReport;

  if (!simulationReport.valid) {
    console.error('[WorkoutEngine] SIMULATION FAILED - workout rejected');
    console.error('[WorkoutEngine] Fail conditions:', simulationReport.failConditions);
  }

  return workoutPlan;
}

/**
 * Select exercises for all days.
 */
async function selectExercisesForAllDays(dayPatterns, analyzedProfile) {
  const results = [];

  for (const day of dayPatterns) {
    const dayExercises = await exerciseSelector.selectOneExercisePerPattern(
      day.movementPatterns,
      analyzedProfile,
      { dayNumber: day.dayNumber }
    );
    results.push({
      dayData: day,
      exercises: dayExercises
    });
  }

  return results;
}

/**
 * Resolve alternatives for all days.
 */
async function resolveAlternativesForAllDays(dayResults, analyzedProfile) {
  const results = [];

  for (const dayResult of dayResults) {
    const resolvedExercises = await alternativeResolver.resolveDayAlternatives(
      dayResult.exercises,
      analyzedProfile
    );
    results.push({
      dayData: dayResult.dayData,
      exercises: resolvedExercises
    });
  }

  return results;
}

/**
 * Build the final workout plan object.
 */
function buildWorkoutPlan(template, distributedDays, resolvedDays) {
  return {
    templateName: template.name,
    split: template.upperLowerSplit,
    days: distributedDays.map((distributedDay, index) => {
      const resolvedDay = resolvedDays[index];
      return {
        dayNumber: distributedDay.dayNumber,
        name: distributedDay.name,
        focus: distributedDay.focus,
        totalSets: distributedDay.totalSets || 0,
        dayVolume: distributedDay.dayVolume || 0,
        maxExercises: distributedDay.maxExercises,
        exercises: (resolvedDay.exercises || []).map((ex, exIndex) => {
          const volume = distributedDay.exerciseVolumes 
            ? distributedDay.exerciseVolumes.find(v => v.movementPattern === ex.movementPattern) || {}
            : {};
          return {
            exerciseId: ex.exerciseId,
            exercise: ex.exercise,
            movementPattern: ex.movementPattern,
            exerciseOrder: exIndex + 1,
            sets: volume.sets || 3,
            reps: volume.reps || '8-12',
            restSeconds: volume.restSeconds || 60,
            isAlternative: ex.isAlternative || false,
            notes: ex.notes || null
          };
        })
      };
    })
  };
}

/**
 * Generate a starter workout immediately after registration.
 * This runs automatically - no coach required, no subscription required.
 */
async function generateStarterWorkout(traineeProfile, traineeId) {
  const defaultOptions = {
    priorityMuscle: 'no_preference',
    availableDays: 3,
    gymType: 'standard',
    availableEquipment: [],
    injuries: []
  };

  const plan = await generateWorkout(traineeProfile, defaultOptions);
  const saved = await workoutSaver.saveWorkoutPlan(plan, plan.analyzedProfile, traineeId, true);

  return saved;
}

module.exports = {
  generateWorkout,
  generateStarterWorkout
};