/**
 * Test the Workout Simulator & Quality Validation System.
 * Tests all 12 validation checks, score calculation, fail conditions, and determinism.
 */
const simulator = require('../src/engine/workout-simulator.service');

console.log('=== M3DL Workout Simulator & Quality Validation Tests ===\n');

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
// Create a well-structured workout (not necessarily "perfect" but good)
// ============================================================
function createGoodWorkout() {
  return {
    templateName: 'Upper/Lower 4x',
    split: 'upper_lower',
    days: [
      {
        dayNumber: 1, name: 'Upper A',
        exercises: [
          { exerciseId: 'ex1', exercise: { name: 'Bench Press', primaryMuscle: { name: 'Chest' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e1' }, movementPattern: 'Horizontal Push', sets: 4 },
          { exerciseId: 'ex2', exercise: { name: 'Barbell Row', primaryMuscle: { name: 'Back' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e2' }, movementPattern: 'Horizontal Pull', sets: 4 },
          { exerciseId: 'ex3', exercise: { name: 'OHP', primaryMuscle: { name: 'Shoulders' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e3' }, movementPattern: 'Vertical Push', sets: 3 },
          { exerciseId: 'ex4', exercise: { name: 'Lat Pulldown', primaryMuscle: { name: 'Back' }, difficulty: 'intermediate', equipment: { name: 'Cable' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e4' }, movementPattern: 'Vertical Pull', sets: 3 },
          { exerciseId: 'ex5', exercise: { name: 'Bicep Curl', primaryMuscle: { name: 'Biceps' }, difficulty: 'beginner', equipment: { name: 'Dumbbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e5' }, movementPattern: 'Isolation Arms', sets: 3 }
        ]
      },
      {
        dayNumber: 2, name: 'Lower A',
        exercises: [
          { exerciseId: 'ex6', exercise: { name: 'Squat', primaryMuscle: { name: 'Legs' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e6' }, movementPattern: 'Squat', sets: 4 },
          { exerciseId: 'ex7', exercise: { name: 'RDL', primaryMuscle: { name: 'Legs' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e7' }, movementPattern: 'Hip Hinge', sets: 4 },
          { exerciseId: 'ex8', exercise: { name: 'Calf Raise', primaryMuscle: { name: 'Calves' }, difficulty: 'beginner', equipment: { name: 'Machine' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e8' }, movementPattern: 'Calves', sets: 3 },
          { exerciseId: 'ex9', exercise: { name: 'Plank', primaryMuscle: { name: 'Core' }, difficulty: 'beginner', equipment: { name: 'None' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e9' }, movementPattern: 'Core', sets: 3 }
        ]
      },
      {
        dayNumber: 3, name: 'Upper B',
        exercises: [
          { exerciseId: 'ex10', exercise: { name: 'Incline Press', primaryMuscle: { name: 'Chest' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e10' }, movementPattern: 'Incline Push', sets: 4 },
          { exerciseId: 'ex11', exercise: { name: 'Seated Row', primaryMuscle: { name: 'Back' }, difficulty: 'intermediate', equipment: { name: 'Cable' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e11' }, movementPattern: 'Horizontal Pull', sets: 4 },
          { exerciseId: 'ex12', exercise: { name: 'Triceps Ext', primaryMuscle: { name: 'Triceps' }, difficulty: 'beginner', equipment: { name: 'Cable' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e12' }, movementPattern: 'Isolation Arms', sets: 3 },
          { exerciseId: 'ex13', exercise: { name: 'Lateral Raise', primaryMuscle: { name: 'Shoulders' }, difficulty: 'beginner', equipment: { name: 'Dumbbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e13' }, movementPattern: 'Isolation Shoulders', sets: 3 }
        ]
      },
      {
        dayNumber: 4, name: 'Lower B',
        exercises: [
          { exerciseId: 'ex14', exercise: { name: 'Leg Press', primaryMuscle: { name: 'Legs' }, difficulty: 'beginner', equipment: { name: 'Machine' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e14' }, movementPattern: 'Squat', sets: 4 },
          { exerciseId: 'ex15', exercise: { name: 'Hip Thrust', primaryMuscle: { name: 'Legs' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e15' }, movementPattern: 'Hip Hinge', sets: 4 },
          { exerciseId: 'ex16', exercise: { name: 'Standing Calf', primaryMuscle: { name: 'Calves' }, difficulty: 'beginner', equipment: { name: 'Machine' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e16' }, movementPattern: 'Calves', sets: 3 },
          { exerciseId: 'ex17', exercise: { name: 'Cable Crunch', primaryMuscle: { name: 'Core' }, difficulty: 'intermediate', equipment: { name: 'Cable' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e17' }, movementPattern: 'Core', sets: 3 },
          { exerciseId: 'ex18', exercise: { name: 'Hammer Curl', primaryMuscle: { name: 'Biceps' }, difficulty: 'beginner', equipment: { name: 'Dumbbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e18' }, movementPattern: 'Isolation Arms', sets: 3 },
          { exerciseId: 'ex19', exercise: { name: 'Skull Crusher', primaryMuscle: { name: 'Triceps' }, difficulty: 'intermediate', equipment: { name: 'Barbell' }, imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do it', equipmentId: 'e19' }, movementPattern: 'Isolation Arms', sets: 3 }
        ]
      }
    ]
  };
}

function createProfile(overrides = {}) {
  return {
    experience: 'intermediate', goal: 'muscle_gain', priorityMuscle: 'chest', availableDays: 4,
    frequency: { chest: 2, back: 2, shoulders: 2, biceps: 2, triceps: 2, legs: 2 },
    weeklyVolume: { chest: 12, back: 12, shoulders: 10, biceps: 8, triceps: 8, legs: 12, core: 4, calves: 3 },
    equipment: ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bench'],
    injuries: [],
    ...overrides
  };
}

// ============================================================
// TEST 1: Good Workout Simulation
// ============================================================
console.log('[Good Workout Simulation]');

const goodPlan = createGoodWorkout();
const goodProfile = createProfile();
const result = simulator.simulateWorkout(goodPlan, goodProfile);

assert(result.score >= 75, `Good workout score >= 75 (got ${result.score})`);
assert(result.valid === true, 'Good workout is valid (no FAIL conditions)');
assert(result.failed.length === 0, 'No failures for good workout');
assert(result.passed.length > 0, 'Has passed checks (actual: ' + result.passed.length + ')');

// Upper body frequency should pass since all muscles 2x
const upperCheck = result.details.upperBodyFrequency;
assert(upperCheck && upperCheck.status === 'PASS', 'Upper body frequency PASSES');

// Leg frequency should pass (2x)
const legCheck = result.details.legFrequency;
assert(legCheck && legCheck.status === 'PASS', 'Leg frequency PASSES');

console.log(`  Score: ${result.score}%`);
console.log(`  Passed: ${result.passed.filter(p => p.status === 'PASS').length} passed, ${result.passed.filter(p => p.status === 'WARN').length} warned`);
console.log();

// ============================================================
// TEST 2: Fail Conditions
// ============================================================
console.log('[Fail Conditions]');

const badPlan = {
  days: [
    { dayNumber: 1, name: 'Bad Day', exercises: [
      { exerciseId: 'ex1', exercise: { name: 'Exercise', primaryMuscle: { name: 'Chest' }, difficulty: 'advanced', equipment: { name: 'Unknown' } }, movementPattern: 'Horizontal Push', sets: 5 }
    ]}
  ]
};

const badResult = simulator.simulateWorkout(badPlan, createProfile());
assert(badResult.score < 50, `Bad workout score < 50 (got ${badResult.score})`);
assert(badResult.valid === false, 'Bad workout is invalid');
assert(badResult.failConditions.length > 0, 'Has fail conditions (actual: ' + badResult.failConditions.length + ')');

console.log(`  Score: ${badResult.score}%`);
console.log(`  Fail conditions: ${badResult.failConditions.length}`);
badResult.failConditions.slice(0, 3).forEach(fc => console.log(`    ✗ ${fc.substring(0, 80)}...`));
console.log();

// ============================================================
// TEST 3: Upper Body Frequency
// ============================================================
console.log('[Upper Body Frequency]');

const freqFail = simulator.checkUpperBodyFrequency(
  [{ exerciseId: 'a', dayNumber: 1, exercise: { primaryMuscle: { name: 'Chest' } } }], {}
);
assert(freqFail.status === 'FAIL', 'Single chest day fails');

const all2x = [
  { exerciseId: 'a', dayNumber: 1, exercise: { primaryMuscle: { name: 'Chest' } } },
  { exerciseId: 'b', dayNumber: 3, exercise: { primaryMuscle: { name: 'Chest' } } },
  { exerciseId: 'c', dayNumber: 1, exercise: { primaryMuscle: { name: 'Back' } } },
  { exerciseId: 'd', dayNumber: 3, exercise: { primaryMuscle: { name: 'Back' } } },
  { exerciseId: 'e', dayNumber: 1, exercise: { primaryMuscle: { name: 'Shoulders' } } },
  { exerciseId: 'f', dayNumber: 4, exercise: { primaryMuscle: { name: 'Shoulders' } } },
  { exerciseId: 'g', dayNumber: 1, exercise: { primaryMuscle: { name: 'Biceps' } } },
  { exerciseId: 'h', dayNumber: 3, exercise: { primaryMuscle: { name: 'Biceps' } } },
  { exerciseId: 'i', dayNumber: 1, exercise: { primaryMuscle: { name: 'Triceps' } } },
  { exerciseId: 'j', dayNumber: 3, exercise: { primaryMuscle: { name: 'Triceps' } } }
];
assert(simulator.checkUpperBodyFrequency(all2x, {}).status === 'PASS', 'All 5 upper muscles 2x passes');
console.log();

// ============================================================
// TEST 4: Weekly Volume
// ============================================================
console.log('[Weekly Volume]');

const volResult = simulator.checkWeeklyVolume(
  [{ sets: 3 }, { sets: 3 }, { sets: 3 }],
  { weeklyVolume: { chest: 10, back: 10 } }, 9
);
assert(volResult.status === 'FAIL', 'Volume 45% of target fails');

const lowResult = simulator.checkWeeklyVolume(
  [{ sets: 5 }, { sets: 5 }],
  { weeklyVolume: { chest: 10, back: 10 } }, 10
);
assert(lowResult.status === 'FAIL', 'Volume 50% fails');

const optResult = simulator.checkWeeklyVolume(
  [{ sets: 5 }, { sets: 4 }, { sets: 4 }, { sets: 3 }, { sets: 3 }],
  { weeklyVolume: { chest: 10, back: 10 } }, 19
);
assert(optResult.status === 'PASS', 'Volume 95% passes');
console.log();

// ============================================================
// TEST 5: Equipment
// ============================================================
console.log('[Equipment]');

assert(simulator.checkEquipment(
  [{ exerciseId: 'ex1', exercise: { name: 'Bench', equipment: { name: 'Barbell' } } }],
  { equipment: ['Barbell'] }
).status === 'PASS', 'Matching equipment passes');

assert(simulator.checkEquipment(
  [{ exerciseId: 'ex1', exercise: { name: 'Smith', equipment: { name: 'Smith Machine' } } }],
  { equipment: ['Barbell'] }
).status === 'FAIL', 'Missing equipment fails');

// Bodyweight "None" should not fail
assert(simulator.checkEquipment(
  [{ exerciseId: 'ex1', exercise: { name: 'Plank', equipment: { name: 'None' } } }],
  { equipment: ['Barbell'] }
).status === 'PASS', 'Bodyweight equipment does not fail');
console.log();

// ============================================================
// TEST 6: Beginner Safety
// ============================================================
console.log('[Beginner Safety]');

assert(simulator.checkBeginnerSafety(
  [{ dayNumber: 1, exercise: { name: 'Deadlift', difficulty: 'advanced' } }],
  { experience: 'beginner' }
).status === 'WARN', 'Advanced exercise warns for beginner');

assert(simulator.checkBeginnerSafety(
  [{ dayNumber: 1, exercise: { name: 'Bench', difficulty: 'beginner' } },
   { dayNumber: 2, exercise: { name: 'Squat', difficulty: 'beginner' } }],
  { experience: 'beginner' }
).status === 'PASS', 'Safe beginner passes');

// Non-beginner always passes
assert(simulator.checkBeginnerSafety(
  [{ dayNumber: 1, exercise: { name: 'Deadlift', difficulty: 'advanced' } }],
  { experience: 'intermediate' }
).status === 'PASS', 'Intermediate ignores beginner safety');
console.log();

// ============================================================
// TEST 7: Recovery
// ============================================================
console.log('[Recovery]');

assert(simulator.checkRecovery(
  [{ dayNumber: 1, exercise: { primaryMuscle: { name: 'Legs' } } },
   { dayNumber: 2, exercise: { primaryMuscle: { name: 'Legs' } } }],
  { days: [{ dayNumber: 1 }, { dayNumber: 2 }] }, {}
).status === 'FAIL', 'Consecutive leg days (24h gap) fail recovery');

assert(simulator.checkRecovery(
  [{ dayNumber: 1, exercise: { primaryMuscle: { name: 'Legs' } } },
   { dayNumber: 4, exercise: { primaryMuscle: { name: 'Legs' } } }],
  { days: [{ dayNumber: 1 }, { dayNumber: 2 }, { dayNumber: 3 }, { dayNumber: 4 }] }, {}
).status !== 'FAIL', 'Spaced leg days (72h gap) pass recovery');
console.log();

// ============================================================
// TEST 8: Determinism
// ============================================================
console.log('[Determinism]');

const sim1 = simulator.simulateWorkout(goodPlan, createProfile());
const sim2 = simulator.simulateWorkout(goodPlan, createProfile());
assert(sim1.score === sim2.score, 'Identical scores');
assert(JSON.stringify(sim1.passed) === JSON.stringify(sim2.passed), 'Identical passed');
assert(JSON.stringify(sim1.failed) === JSON.stringify(sim2.failed), 'Identical failures');
assert(JSON.stringify(sim1.warnings) === JSON.stringify(sim2.warnings), 'Identical warnings');
console.log();

// ============================================================
// TEST 9: Exercise Quality (Warnings Only)
// ============================================================
console.log('[Exercise Quality]');

assert(simulator.checkExerciseQuality(
  [{ exerciseId: 'ex1', exercise: { name: 'NoMedia' } }]
).warnings.length > 0, 'Missing media warns');

assert(simulator.checkExerciseQuality(
  [{ exerciseId: 'ex1', exercise: { name: 'Full', imageUrl: 'a.jpg', videoUrl: 'b.mp4', thumbnailUrl: 'c.jpg', instructions: 'Do', equipmentId: 'e1' } }]
).warnings.length === 0, 'Complete media no warnings');
console.log();

// ============================================================
// TEST 10: Priority Muscle & Movement Balance
// ============================================================
console.log('[Priority Muscle & Balance]');

const allExercises = goodPlan.days.flatMap(d => d.exercises);

const priorityChest = simulator.checkPriorityMuscle(allExercises, createProfile({ priorityMuscle: 'chest' }));
// Chest has 8 sets (ex1=4 + ex10=4), Back has 11 sets (ex2=4 + ex4=3 + ex11=4)
// So chest <= back avg → WARN which is expected
console.log(`  Chest priority: ${priorityChest.status} (${priorityChest.summary.substring(0, 80)})`);

const noPref = simulator.checkPriorityMuscle(allExercises, createProfile({ priorityMuscle: 'no_preference' }));
assert(noPref.status === 'PASS', 'No preference passes');

const movResult = simulator.checkMovementBalance(goodPlan);
assert(movResult.status !== 'FAIL', 'Movement balance does not FAIL');
console.log(`  Movement balance: ${movResult.status}`);
console.log();

// ============================================================
// TEST 11: Exercise Duplication
// ============================================================
console.log('[Exercise Duplication]');

const dupResult = simulator.checkExerciseDuplication(goodPlan);
// Good workout has no duplicate exercise IDs, but may have duplicate patterns
console.log(`  Duplication: ${dupResult.status} (${dupResult.summary})`);
assert(dupResult.status !== 'FAIL', 'No FAIL from duplication');

const dupPlan = { days: [{ dayNumber: 1, name: 'Dup', exercises: [
  { exerciseId: 'ex1', movementPattern: 'Push' },
  { exerciseId: 'ex1', movementPattern: 'Push' }
]}]};
assert(simulator.checkExerciseDuplication(dupPlan).status === 'FAIL', 'Duplicate ID fails');
console.log();

// ============================================================
// RESULTS
// ============================================================
console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);