/**
 * Test the complete Workout Engine pipeline.
 * Tests determinism, profile analysis, template selection, etc.
 */
const profileAnalyzer = require('../src/engine/profile-analyzer.service');
const templateSelector = require('../src/engine/template-selector.service');
const movementPatternBuilder = require('../src/engine/movement-pattern-builder.service');
const volumeDistributor = require('../src/engine/volume-distributor.service');
const workoutValidator = require('../src/engine/workout-validator.service');
const path = require('path');

console.log('=== M3DL Workout Engine Tests ===\n');

let passed = 0;
let failed = 0;

function assert(condition, name) {
  if (condition) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.log(`  ✗ ${name}`);
    failed++;
  }
}

// ============================================================
// TEST 1: Profile Analyzer
// ============================================================
console.log('[Profile Analyzer]');

const mockTrainee = {
  age: 25,
  gender: 'male',
  goal: 'muscle_gain',
  experience: 'intermediate',
  availableDays: 4,
  weightKg: 75,
  heightCm: 175
};

const result1 = profileAnalyzer.analyzeProfile(mockTrainee, {
  priorityMuscle: 'chest',
  availableDays: 4,
  gymType: 'standard'
});

assert(result1.experience === 'intermediate', 'Experience parsed correctly');
assert(result1.availableDays === 4, 'Days clamped correctly');
assert(result1.priorityMuscle === 'chest', 'Priority muscle normalized');
assert(result1.frequency.chest === 2, 'Chest frequency = 2x');
assert(result1.frequency.back === 2, 'Back frequency = 2x');
assert(result1.frequency.legs === 2, 'Legs frequency = 2x for muscle_gain goal');
assert(result1.weeklyVolume.chest >= 8, 'Chest volume set correctly');
assert(result1.maxExercises === 8, 'Max exercises for intermediate');

// Test beginner profile
const beginnerResult = profileAnalyzer.analyzeProfile({
  age: 20,
  goal: 'general_fitness',
  experience: 'beginner'
}, { availableDays: 3 });
assert(beginnerResult.maxExercises === 6, 'Beginner max exercises = 6');

// Test advanced profile with legs priority
const advancedResult = profileAnalyzer.analyzeProfile({
  age: 30,
  goal: 'strength',
  experience: 'advanced'
}, { priorityMuscle: 'legs', availableDays: 5 });
assert(advancedResult.frequency.legs === 2, 'Legs frequency = 2x for legs priority');
assert(advancedResult.maxExercises === 10, 'Advanced max exercises = 10');

console.log();

// ============================================================
// TEST 2: Template Selector
// ============================================================
console.log('[Template Selector]');

const template1 = templateSelector.selectTemplate({
  experience: 'beginner',
  goal: 'general_fitness',
  availableDays: 3,
  priorityMuscle: 'no_preference'
});
assert(template1 !== null, 'Template selected for beginner 3 days');
assert(template1.requiredDays <= 3, 'Template requiredDays <= available');

const template2 = templateSelector.selectTemplate({
  experience: 'advanced',
  goal: 'muscle_gain',
  availableDays: 5,
  priorityMuscle: 'chest'
});
assert(template2 !== null, 'Template selected for advanced 5 days');
assert(template2.requiredDays <= 5, 'Template requiredDays <= 5');

const template3 = templateSelector.selectTemplate({
  experience: 'beginner',
  goal: 'fat_loss',
  availableDays: 2,
  priorityMuscle: 'no_preference'
});
assert(template3 !== null, 'Template selected for beginner 2 days');
assert(template3.name === 'Full Body 2x', 'Full Body 2x selected for 2 days beginner');

console.log();

// ============================================================
// TEST 3: Movement Pattern Builder
// ============================================================
console.log('[Movement Pattern Builder]');

const patterns1 = movementPatternBuilder.buildAllMovementPatterns(template1, {
  priorityMuscle: 'no_preference',
  weeklyVolume: {}
});
assert(patterns1.length === template1.days.length, 'Pattern days match template days');
assert(patterns1[0].movementPatterns.length > 0, 'Day has movement patterns');
assert(patterns1[0].movementPatterns[0].movementPattern, 'Pattern has name');

// Test priority muscle injection
const patternsWithPriority = movementPatternBuilder.buildAllMovementPatterns(template2, {
  priorityMuscle: 'chest',
  weeklyVolume: {}
});
assert(patternsWithPriority.length === template2.days.length, 'Priority patterns days match');

console.log();

// ============================================================
// TEST 4: Volume Distributor
// ============================================================
console.log('[Volume Distributor]');

const distributed = volumeDistributor.distributeVolume(patterns1, {
  weeklyVolume: { chest: 12, back: 12, shoulders: 8, biceps: 6, triceps: 6, legs: 8, core: 4, calves: 3 },
  experience: 'beginner',
  priorityMuscle: 'no_preference',
  availableDays: 3,
  goal: 'general_fitness'
});
assert(distributed.length === patterns1.length, 'Distributed days match');
assert(distributed[0].exerciseVolumes.length > 0, 'Exercise volumes assigned');
assert(distributed[0].exerciseVolumes[0].sets >= 2, 'Sets >= 2');
assert(distributed[0].exerciseVolumes[0].reps, 'Reps assigned');

console.log();

// ============================================================
// TEST 5: Workout Validator
// ============================================================
console.log('[Workout Validator]');

// Test validation with an empty workout (should fail)
const emptyResult = workoutValidator.validateWorkout({ days: [] }, {
  experience: 'beginner',
  goal: 'general_fitness',
  priorityMuscle: 'no_preference',
  frequency: { chest: 2, back: 2, shoulders: 2, biceps: 2, triceps: 2, legs: 1 },
  weeklyVolume: { chest: 10, back: 10, shoulders: 8, biceps: 6, triceps: 6, legs: 8, core: 4, calves: 3 },
  injuries: [],
  equipment: []
});
assert(emptyResult.valid === false, 'Empty workout flagged as invalid');
assert(emptyResult.errors.length > 0, 'Errors for missing muscle frequency');

console.log();

// ============================================================
// TEST 6: Determinism
// ============================================================
console.log('[Determinism]');

// Run same analysis twice - should produce identical results
const det1 = profileAnalyzer.analyzeProfile(mockTrainee, {
  priorityMuscle: 'back',
  availableDays: 4,
  gymType: 'standard'
});

const det2 = profileAnalyzer.analyzeProfile(mockTrainee, {
  priorityMuscle: 'back',
  availableDays: 4,
  gymType: 'standard'
});

assert(JSON.stringify(det1) === JSON.stringify(det2), 'Profile analysis is deterministic');

// Template selection determinism
const t1 = templateSelector.selectTemplate(det1);
const t2 = templateSelector.selectTemplate(det2);
assert(JSON.stringify(t1) === JSON.stringify(t2), 'Template selection is deterministic');

// Movement pattern determinism
const mp1 = movementPatternBuilder.buildAllMovementPatterns(t1, det1);
const mp2 = movementPatternBuilder.buildAllMovementPatterns(t2, det2);
assert(JSON.stringify(mp1) === JSON.stringify(mp2), 'Movement patterns are deterministic');

// Volume distribution determinism
const vd1 = volumeDistributor.distributeVolume(mp1, det1);
const vd2 = volumeDistributor.distributeVolume(mp2, det2);
assert(JSON.stringify(vd1) === JSON.stringify(vd2), 'Volume distribution is deterministic');

console.log();
console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);