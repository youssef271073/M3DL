'use strict';

/**
 * Workout Simulator & Quality Validation System
 * 
 * THIS IS THE QUALITY CONTROL LAYER FOR THE ENTIRE M3DL WORKOUT SYSTEM.
 * 
 * Every generated workout MUST pass this simulator before being saved.
 * No exceptions.
 * 
 * The simulator is INDEPENDENT from the Workout Generator.
 * Future AI should use this simulator as the final authority before any workout reaches users.
 * 
 * Produces a Workout Quality Score (0-100) and detailed validation report.
 */

const { MAX_EXERCISES_PER_DAY } = require('./profile-analyzer.service');

// Score weights for each validation category
const SCORE_WEIGHTS = {
  upperBodyFrequency: 15,
  legFrequency: 10,
  priorityMuscle: 10,
  weeklyVolume: 15,
  dailyVolumeBalance: 10,
  recovery: 10,
  movementBalance: 10,
  exerciseDuplication: 10,
  equipment: 5,
  injurySafety: 5,
  beginnerSafety: 10,
  exerciseQuality: 0  // Warnings only, never blocks
};

// Recovery minimum hours between same muscle groups
const RECOVERY_RULES = {
  chest: 48,
  back: 48,
  shoulders: 48,
  biceps: 48,
  triceps: 48,
  legs: 48,
  core: 24,
  calves: 24
};

// Movement pattern categories for balance check
const MOVEMENT_CATEGORIES = {
  'Horizontal Push': 'push',
  'Incline Push': 'push',
  'Vertical Push': 'push',
  'Horizontal Pull': 'pull',
  'Vertical Pull': 'pull',
  'Hip Hinge': 'legs',
  'Squat': 'legs',
  'Isolation Arms': 'arms',
  'Isolation Shoulders': 'shoulders',
  'Core': 'core',
  'Calves': 'legs'
};

/**
 * Run a full workout simulation and return a quality report.
 * @param {Object} workoutPlan - The workout plan with days and exercises
 * @param {Object} analyzedProfile - The analyzed user profile
 * @returns {Object} { score, passed, failed, warnings, details, failConditions, suggestedImprovements }
 */
function simulateWorkout(workoutPlan, analyzedProfile) {
  const report = {
    score: 100,
    passed: [],
    failed: [],
    warnings: [],
    details: {},
    failConditions: [],
    suggestedImprovements: []
  };

  // Collect all exercises with day info
  const allExercises = collectExercises(workoutPlan);
  const totalWeeklySets = allExercises.reduce((sum, ex) => sum + (ex.sets || 3), 0);

  // ============================================================
  // 1. UPPER BODY FREQUENCY CHECK (Score weight: 15)
  // ============================================================
  const upperResult = checkUpperBodyFrequency(allExercises, analyzedProfile);
  report.details.upperBodyFrequency = upperResult;
  applyResult(report, 'upperBodyFrequency', upperResult, SCORE_WEIGHTS.upperBodyFrequency);

  // ============================================================
  // 2. LEG FREQUENCY CHECK (Score weight: 10)
  // ============================================================
  const legResult = checkLegFrequency(allExercises, analyzedProfile);
  report.details.legFrequency = legResult;
  applyResult(report, 'legFrequency', legResult, SCORE_WEIGHTS.legFrequency);

  // ============================================================
  // 3. PRIORITY MUSCLE CHECK (Score weight: 10)
  // ============================================================
  const priorityResult = checkPriorityMuscle(allExercises, analyzedProfile);
  report.details.priorityMuscle = priorityResult;
  applyResult(report, 'priorityMuscle', priorityResult, SCORE_WEIGHTS.priorityMuscle);

  // ============================================================
  // 4. WEEKLY VOLUME CHECK (Score weight: 15)
  // ============================================================
  const volumeResult = checkWeeklyVolume(allExercises, analyzedProfile, totalWeeklySets);
  report.details.weeklyVolume = volumeResult;
  applyResult(report, 'weeklyVolume', volumeResult, SCORE_WEIGHTS.weeklyVolume);

  // ============================================================
  // 5. DAILY VOLUME BALANCE (Score weight: 10)
  // ============================================================
  const dailyVolumeResult = checkDailyVolumeBalance(workoutPlan, totalWeeklySets);
  report.details.dailyVolumeBalance = dailyVolumeResult;
  applyResult(report, 'dailyVolumeBalance', dailyVolumeResult, SCORE_WEIGHTS.dailyVolumeBalance);

  // ============================================================
  // 6. RECOVERY CHECK (Score weight: 10)
  // ============================================================
  const recoveryResult = checkRecovery(allExercises, workoutPlan, analyzedProfile);
  report.details.recovery = recoveryResult;
  applyResult(report, 'recovery', recoveryResult, SCORE_WEIGHTS.recovery);

  // ============================================================
  // 7. MOVEMENT BALANCE (Score weight: 10)
  // ============================================================
  const movementResult = checkMovementBalance(workoutPlan);
  report.details.movementBalance = movementResult;
  applyResult(report, 'movementBalance', movementResult, SCORE_WEIGHTS.movementBalance);

  // ============================================================
  // 8. EXERCISE DUPLICATION (Score weight: 10)
  // ============================================================
  const duplicationResult = checkExerciseDuplication(workoutPlan);
  report.details.exerciseDuplication = duplicationResult;
  applyResult(report, 'exerciseDuplication', duplicationResult, SCORE_WEIGHTS.exerciseDuplication);

  // ============================================================
  // 9. EQUIPMENT CHECK (Score weight: 5)
  // ============================================================
  const equipmentResult = checkEquipment(allExercises, analyzedProfile);
  report.details.equipment = equipmentResult;
  applyResult(report, 'equipment', equipmentResult, SCORE_WEIGHTS.equipment);

  // ============================================================
  // 10. INJURY SAFETY (Score weight: 5)
  // ============================================================
  const injuryResult = checkInjurySafety(allExercises, analyzedProfile);
  report.details.injurySafety = injuryResult;
  applyResult(report, 'injurySafety', injuryResult, SCORE_WEIGHTS.injurySafety);

  // ============================================================
  // 11. BEGINNER SAFETY (Score weight: 10)
  // ============================================================
  const beginnerResult = checkBeginnerSafety(allExercises, analyzedProfile);
  report.details.beginnerSafety = beginnerResult;
  applyResult(report, 'beginnerSafety', beginnerResult, SCORE_WEIGHTS.beginnerSafety);

  // ============================================================
  // 12. EXERCISE QUALITY (Warnings only - never blocks)
  // ============================================================
  const qualityResult = checkExerciseQuality(allExercises);
  report.details.exerciseQuality = qualityResult;
  qualityResult.warnings.forEach(w => report.warnings.push(w));

  // Ensure score is between 0-100
  report.score = Math.max(0, Math.min(100, Math.round(report.score)));

  // Compile fail conditions
  if (report.failed.length > 0) {
    report.failConditions = report.failed.map(f => f.message);
    report.valid = false;
  } else {
    report.valid = true;
  }

  // Compile suggested improvements from warnings
  report.suggestedImprovements = report.warnings.slice(0, 5).map(w => {
    return w.replace('Warning:', 'Consider:').trim();
  });

  return report;
}

/**
 * Apply validation result to the report (score deduction, pass/fail tracking).
 * PASS: Full score weight retained, entry in passed[]
 * WARN: 70% of score weight retained, entry in passed[] + warnings
 * FAIL: 0% of score weight retained, entry in failed[] + passed[]
 */
function applyResult(report, key, result, weight) {
  const status = result.status || 'PASS';

  if (status === 'FAIL') {
    report.score -= weight;
    report.failed.push({ check: key, message: result.summary });
  } else if (status === 'WARN') {
    report.score -= Math.round(weight * 0.3);
    report.warnings.push(`Warning: ${result.summary}`);
  }

  report.passed.push({ check: key, message: result.summary, status });

  // Add all additional warnings from the result
  if (result.warnings) {
    result.warnings.forEach(w => report.warnings.push(w));
  }
}

/**
 * Collect all exercises across all days with day metadata.
 */
function collectExercises(workoutPlan) {
  const all = [];
  for (const day of (workoutPlan.days || [])) {
    for (const exercise of (day.exercises || [])) {
      all.push({
        ...exercise,
        dayNumber: day.dayNumber,
        dayName: day.name
      });
    }
  }
  return all;
}

// ============================================================
// CHECK 1: UPPER BODY FREQUENCY
// ============================================================
function checkUpperBodyFrequency(allExercises, profile) {
  const upperMuscles = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];
  const fails = [];
  const warnings = [];

  for (const muscle of upperMuscles) {
    const days = getDaysForMuscle(allExercises, muscle);
    if (days < 2) {
      fails.push(`"${muscle}" trained ${days}x/week - needs 2x`);
    }
  }

  if (fails.length > 0) {
    return {
      status: 'FAIL',
      summary: fails.join('; '),
      warnings
    };
  }

  return {
    status: 'PASS',
    summary: 'All upper body muscles trained 2x weekly',
    warnings
  };
}

// ============================================================
// CHECK 2: LEG FREQUENCY
// ============================================================
function checkLegFrequency(allExercises, profile) {
  const expected = (profile.frequency && profile.frequency.legs) || 1;
  const days = getDaysForMuscle(allExercises, 'legs');

  if (days < expected) {
    return {
      status: 'FAIL',
      summary: `Legs trained ${days}x/week - needs ${expected}x`,
      warnings: []
    };
  }

  if (expected === 2 && days < 2) {
    return {
      status: 'WARN',
      summary: `Legs should be 2x for this goal/priority but trained ${days}x`,
      warnings: []
    };
  }

  return {
    status: 'PASS',
    summary: `Legs trained ${days}x/week (target: ${expected}x)`,
    warnings: []
  };
}

// ============================================================
// CHECK 3: PRIORITY MUSCLE
// ============================================================
function checkPriorityMuscle(allExercises, profile) {
  const muscle = profile.priorityMuscle;
  if (!muscle || muscle === 'no_preference') {
    return {
      status: 'PASS',
      summary: 'No priority muscle specified',
      warnings: []
    };
  }

  // Get volume for priority muscle
  let priorityVolume = 0;
  for (const ex of allExercises) {
    if (matchesMuscleGroup(getExerciseMuscle(ex), muscle)) {
      priorityVolume += ex.sets || 3;
    }
  }

  // Get average volume for non-priority upper body muscles
  let otherUpperVolume = 0;
  let otherCount = 0;
  const upper = ['chest', 'back', 'shoulders', 'biceps', 'triceps'].filter(m => m !== muscle);
  for (const m of upper) {
    let vol = 0;
    for (const ex of allExercises) {
      if (matchesMuscleGroup(getExerciseMuscle(ex), m)) {
        vol += ex.sets || 3;
      }
    }
    otherUpperVolume += vol;
    otherCount++;
  }

  const avgOther = otherCount > 0 ? otherUpperVolume / otherCount : 0;

  if (priorityVolume <= avgOther) {
    return {
      status: 'WARN',
      summary: `Priority muscle "${muscle}" volume (${priorityVolume} sets) not higher than average upper body volume (${Math.round(avgOther)} sets)`,
      warnings: [`Priority muscle "${muscle}" should receive additional volume`]
    };
  }

  return {
    status: 'PASS',
    summary: `Priority muscle "${muscle}" receives ${priorityVolume} sets (above average ${Math.round(avgOther)})`,
    warnings: []
  };
}

// ============================================================
// CHECK 4: WEEKLY VOLUME
// ============================================================
function checkWeeklyVolume(allExercises, profile, totalWeeklySets) {
  const expectedTotal = Object.values(profile.weeklyVolume).reduce((a, b) => a + b, 0);
  if (expectedTotal === 0) {
    return { status: 'PASS', summary: 'Weekly volume: N/A', warnings: [] };
  }

  const ratio = totalWeeklySets / expectedTotal;
  const warnings = [];

  if (ratio < 0.7) {
    return {
      status: 'FAIL',
      summary: `Weekly volume ${totalWeeklySets} sets is too low (${Math.round(ratio * 100)}% of target ${expectedTotal})`,
      warnings: ['Consider increasing overall volume']
    };
  }

  if (ratio > 1.3) {
    return {
      status: 'WARN',
      summary: `Weekly volume ${totalWeeklySets} sets is too high (${Math.round(ratio * 100)}% of target ${expectedTotal})`,
      warnings: ['Consider reducing volume to avoid overtraining']
    };
  }

  if (ratio >= 0.85 && ratio <= 1.15) {
    return {
      status: 'PASS',
      summary: `Weekly volume ${totalWeeklySets} sets is OPTIMAL (${Math.round(ratio * 100)}% of target ${expectedTotal})`,
      warnings: []
    };
  }

  return {
    status: 'PASS',
    summary: `Weekly volume ${totalWeeklySets} sets (${Math.round(ratio * 100)}% of target ${expectedTotal})`,
    warnings: warnings
  };
}

// ============================================================
// CHECK 5: DAILY VOLUME BALANCE
// ============================================================
function checkDailyVolumeBalance(workoutPlan, totalWeeklySets) {
  const warnings = [];
  const days = workoutPlan.days || [];
  if (days.length === 0) return { status: 'FAIL', summary: 'No workout days', warnings: [] };

  const avgDayVolume = totalWeeklySets / days.length;

  for (const day of days) {
    const daySets = (day.exercises || []).reduce((sum, ex) => sum + (ex.sets || 3), 0);

    if (daySets < Math.round(avgDayVolume * 0.5)) {
      warnings.push(`Day ${day.dayNumber}: ${daySets} sets is very small (avg: ${Math.round(avgDayVolume)})`);
    }

    if (daySets > Math.round(avgDayVolume * 1.5)) {
      warnings.push(`Day ${day.dayNumber}: ${daySets} sets is very overloaded (avg: ${Math.round(avgDayVolume)})`);
    }

    // Check for tiny workouts (<3 exercises)
    const exCount = (day.exercises || []).length;
    if (exCount < 3) {
      warnings.push(`Day ${day.dayNumber}: Only ${exCount} exercises - very small workout`);
    }
  }

  if (warnings.length > 0) {
    return {
      status: 'WARN',
      summary: `${warnings.length} daily volume issue(s) detected`,
      warnings
    };
  }

  return {
    status: 'PASS',
    summary: `Daily volume balanced (avg ${Math.round(avgDayVolume)} sets/day)`,
    warnings: []
  };
}

// ============================================================
// CHECK 6: RECOVERY
// ============================================================
function checkRecovery(allExercises, workoutPlan, profile) {
  const warnings = [];
  const fails = [];
  const muscleDayMap = {};

  // Map which muscles are trained on which days
  for (const ex of allExercises) {
    const day = ex.dayNumber;
    const muscle = getExerciseMuscle(ex);
    if (muscle) {
      if (!muscleDayMap[muscle]) muscleDayMap[muscle] = new Set();
      muscleDayMap[muscle].add(day);
    }
  }

  // Check recovery between muscle sessions
  const totalDays = (workoutPlan.days || []).length;
  for (const [muscle, daysSet] of Object.entries(muscleDayMap)) {
    const muscleLower = muscle.toLowerCase();
    const sortedDays = Array.from(daysSet).sort((a, b) => a - b);
    const minRecovery = RECOVERY_RULES[muscleLower] || 48;

    // For muscles trained 2x, check if days are sufficiently spaced
    if (sortedDays.length >= 2) {
      for (let i = 1; i < sortedDays.length; i++) {
        const gap = (sortedDays[i] - sortedDays[i - 1]) * 24; // hours
        if (gap < minRecovery && muscleLower !== 'core' && muscleLower !== 'calves') {
          const msg = `"${muscle}" recovery gap ${gap}h (min ${minRecovery}h) between days ${sortedDays[i - 1]} and ${sortedDays[i]}`;
          warnings.push(msg);
        }
      }
    }

    // Legs recovery is critical (case-insensitive)
    if (muscleLower === 'legs' && sortedDays.length >= 2) {
      for (let i = 1; i < sortedDays.length; i++) {
        const gap = (sortedDays[i] - sortedDays[i - 1]) * 24;
        if (gap < 48) {
          fails.push(`Legs recovery too short: ${gap}h between days ${sortedDays[i - 1]} and ${sortedDays[i]}`);
        }
      }
    }
  }

  if (fails.length > 0) {
    return { status: 'FAIL', summary: fails.join('; '), warnings };
  }

  if (warnings.length > 0) {
    return { status: 'WARN', summary: `${warnings.length} recovery issue(s)`, warnings };
  }

  return { status: 'PASS', summary: 'Recvery gaps adequate', warnings: [] };
}

// ============================================================
// CHECK 7: MOVEMENT BALANCE
// ============================================================
function checkMovementBalance(workoutPlan) {
  const categoryCount = {};
  const usedPatterns = new Set();
  const warnings = [];

  for (const day of (workoutPlan.days || [])) {
    for (const ex of (day.exercises || [])) {
      if (ex.movementPattern) {
        const cat = MOVEMENT_CATEGORIES[ex.movementPattern] || 'other';
        categoryCount[cat] = (categoryCount[cat] || 0) + 1;
        usedPatterns.add(ex.movementPattern);
      }
    }
  }

  // Check for balanced push/pull
  const pushCount = (categoryCount['push'] || 0);
  const pullCount = (categoryCount['pull'] || 0);
  const pushPullRatio = pushCount + pullCount > 0 
    ? Math.min(pushCount, pullCount) / Math.max(pushCount, pullCount) 
    : 1;

  if (pushPullRatio < 0.5 && pushCount + pullCount > 0) {
    warnings.push(`Push:Pull imbalance (${pushCount} push vs ${pullCount} pull exercises)`);
  }

  // Check for missing key patterns
  const essentialPatterns = ['Horizontal Push', 'Horizontal Pull', 'Squat', 'Hip Hinge'];
  for (const pattern of essentialPatterns) {
    if (!usedPatterns.has(pattern)) {
      const weeklyPatterns = weeklyMovementPatterns(workoutPlan);
      if (weeklyPatterns.filter(p => p === pattern).length === 0) {
        warnings.push(`Missing essential movement pattern: "${pattern}"`);
      }
    }
  }

  if (warnings.length > 0) {
    return { status: 'WARN', summary: `${warnings.length} movement balance issue(s)`, warnings };
  }

  return { status: 'PASS', summary: 'Movement patterns balanced', warnings: [] };
}

function weeklyMovementPatterns(workoutPlan) {
  const patterns = [];
  for (const day of (workoutPlan.days || [])) {
    for (const ex of (day.exercises || [])) {
      if (ex.movementPattern) patterns.push(ex.movementPattern);
    }
  }
  return patterns;
}

// ============================================================
// CHECK 8: EXERCISE DUPLICATION
// ============================================================
function checkExerciseDuplication(workoutPlan) {
  const fails = [];
  const warnings = [];
  const seenInDay = {};

  for (const day of (workoutPlan.days || [])) {
    const dayPatterns = new Set();
    const dayExerciseIds = new Set();

    for (const ex of (day.exercises || [])) {
      // Duplicate exercise in same day
      if (dayExerciseIds.has(ex.exerciseId)) {
        fails.push(`Duplicate exercise (ID: ${ex.exerciseId}) on Day ${day.dayNumber}`);
      }
      dayExerciseIds.add(ex.exerciseId);

      // Duplicate movement pattern in same day without reason
      if (ex.movementPattern) {
        if (dayPatterns.has(ex.movementPattern)) {
          warnings.push(`Duplicate movement pattern "${ex.movementPattern}" on Day ${day.dayNumber}`);
        }
        dayPatterns.add(ex.movementPattern);
      }
    }

    // Track global exercise IDs across days
    if (!seenInDay[day.dayNumber]) seenInDay[day.dayNumber] = new Set();
    dayExerciseIds.forEach(id => seenInDay[day.dayNumber].add(id));
  }

  // Check for same exercise across multiple days (warn if > 2)
  const globalCount = {};
  for (const [dayNum, ids] of Object.entries(seenInDay)) {
    ids.forEach(id => {
      globalCount[id] = (globalCount[id] || 0) + 1;
    });
  }

  for (const [id, count] of Object.entries(globalCount)) {
    if (count > 2) {
      warnings.push(`Exercise ${id} appears ${count}x across the week - consider more variety`);
    }
  }

  if (fails.length > 0) {
    return { status: 'FAIL', summary: fails.join('; '), warnings };
  }

  if (warnings.length > 0) {
    return { status: 'WARN', summary: `${warnings.length} duplication warning(s)`, warnings };
  }

  return { status: 'PASS', summary: 'No duplicate exercises', warnings: [] };
}

// ============================================================
// CHECK 9: EQUIPMENT
// ============================================================
function checkEquipment(allExercises, profile) {
  const warnings = [];
  const fails = [];
  const availableEquip = (profile.equipment || []).map(e => e.toLowerCase());

  // Bodyweight/always-available equipment that should never cause a fail
  const ALWAYS_AVAILABLE = ['none', 'bodyweight', 'mat', 'floor'];

  for (const ex of allExercises) {
    if (!ex.exercise) continue;
    const equipName = ex.exercise.equipment ? (ex.exercise.equipment.name || '').toLowerCase() : '';

    if (equipName && availableEquip.length > 0 && !ALWAYS_AVAILABLE.includes(equipName)) {
      const isAvailable = availableEquip.some(ae => equipName.includes(ae) || ae.includes(equipName));
      if (!isAvailable) {
        const msg = `Exercise "${ex.exercise.name || ex.exerciseId}" requires "${equipName}" which may not be available`;
        fails.push(msg);
      }
    }
  }

  if (fails.length > 0) {
    return { status: 'FAIL', summary: `${fails.length} equipment issue(s)`, warnings: fails };
  }

  return { status: 'PASS', summary: 'All equipment available', warnings: [] };
}

// ============================================================
// CHECK 10: INJURY SAFETY
// ============================================================
function checkInjurySafety(allExercises, profile) {
  const injuries = (profile.injuries || []).map(i => i.toLowerCase());
  if (injuries.length === 0) {
    return { status: 'PASS', summary: 'No injuries reported', warnings: [] };
  }

  const warnings = [];
  const fails = [];

  for (const ex of allExercises) {
    const muscle = getExerciseMuscle(ex).toLowerCase();
    for (const injury of injuries) {
      if (muscle.includes(injury) || injury.includes(muscle)) {
        fails.push(`Exercise targets "${muscle}" conflicting with injury "${injury}"`);
      }
    }
  }

  if (fails.length > 0) {
    return { status: 'FAIL', summary: `${fails.length} injury conflict(s)`, warnings: fails };
  }

  return { status: 'PASS', summary: 'No injury conflicts', warnings: [] };
}

// ============================================================
// CHECK 11: BEGINNER SAFETY
// ============================================================
function checkBeginnerSafety(allExercises, profile) {
  if (profile.experience !== 'beginner') {
    return { status: 'PASS', summary: 'Not a beginner - no beginner restrictions applied', warnings: [] };
  }

  const warnings = [];
  const fails = [];

  // Check exercise count per day
  const maxExercises = MAX_EXERCISES_PER_DAY.beginner || 6;
  const dayCounts = {};
  for (const ex of allExercises) {
    dayCounts[ex.dayNumber] = (dayCounts[ex.dayNumber] || 0) + 1;
  }
  for (const [day, count] of Object.entries(dayCounts)) {
    if (count > maxExercises) {
      fails.push(`Day ${day}: ${count} exercises exceeds max ${maxExercises} for beginners`);
    }
  }

  // Check difficulty
  for (const ex of allExercises) {
    if (ex.exercise && ex.exercise.difficulty === 'advanced') {
      warnings.push(`Beginner given advanced exercise: "${ex.exercise.name || ex.exerciseId}"`);
    }
  }

  // Check total weekly volume
  const totalWeeklySets = allExercises.reduce((sum, ex) => sum + (ex.sets || 3), 0);
  if (totalWeeklySets > 40) {
    warnings.push(`Weekly volume ${totalWeeklySets} sets may be too high for beginner`);
  }

  if (fails.length > 0) {
    return { status: 'FAIL', summary: fails.join('; '), warnings };
  }

  if (warnings.length > 0) {
    return { status: 'WARN', summary: `${warnings.length} beginner safety warning(s)`, warnings };
  }

  return { status: 'PASS', summary: 'Beginner safety rules respected', warnings: [] };
}

// ============================================================
// CHECK 12: EXERCISE QUALITY (Warnings only)
// ============================================================
function checkExerciseQuality(allExercises) {
  const warnings = [];

  for (const ex of allExercises) {
    if (!ex.exercise) continue;
    const e = ex.exercise;
    const exName = e.name || `Exercise ${ex.exerciseId}`;

    if (!e.imageUrl) {
      warnings.push(`"${exName}" missing image`);
    }
    if (!e.videoUrl) {
      warnings.push(`"${exName}" missing video`);
    }
    if (!e.thumbnailUrl) {
      warnings.push(`"${exName}" missing thumbnail`);
    }
    if (!e.instructions) {
      warnings.push(`"${exName}" missing description`);
    }
    if (!e.equipmentId) {
      warnings.push(`"${exName}" missing equipment assignment`);
    }
  }

  return {
    status: 'WARN',
    summary: `${warnings.length} media/quality issue(s) - warnings only`,
    warnings
  };
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Get the primary muscle name from an exercise object.
 */
function getExerciseMuscle(exercise) {
  if (!exercise.exercise) return '';
  const ex = exercise.exercise;

  // Try primaryMuscle relation object
  if (ex.primaryMuscle && typeof ex.primaryMuscle === 'object') {
    return ex.primaryMuscle.name || '';
  }

  // Try movement pattern mapping
  if (exercise.movementPattern) {
    const patternToMuscle = {
      'Horizontal Push': 'Chest',
      'Incline Push': 'Chest',
      'Vertical Push': 'Shoulders',
      'Horizontal Pull': 'Back',
      'Vertical Pull': 'Back',
      'Hip Hinge': 'Legs',
      'Squat': 'Legs',
      'Isolation Arms': 'Arms',
      'Isolation Shoulders': 'Shoulders',
      'Core': 'Core',
      'Calves': 'Calves'
    };
    return patternToMuscle[exercise.movementPattern] || '';
  }

  return '';
}

/**
 * Get the number of unique days a muscle group is trained.
 */
function getDaysForMuscle(allExercises, muscleGroup) {
  const days = new Set();

  for (const exercise of allExercises) {
    const muscle = getExerciseMuscle(exercise);
    const movementPattern = exercise.movementPattern || '';

    if (matchesMuscleGroup(muscle, muscleGroup)) {
      days.add(exercise.dayNumber);
      continue;
    }

    if (matchesMovementPatternToMuscle(movementPattern, muscleGroup)) {
      days.add(exercise.dayNumber);
    }
  }

  return days.size;
}

/**
 * Check if a muscle name matches a muscle group.
 */
function matchesMuscleGroup(muscleName, group) {
  if (!muscleName) return false;
  const name = muscleName.toLowerCase();

  const groups = {
    chest: ['chest', 'pectoral'],
    back: ['back', 'lat', 'rhomboid', 'trapezius'],
    shoulders: ['shoulder', 'deltoid'],
    biceps: ['biceps', 'brachialis', 'arm'],
    triceps: ['triceps', 'arm'],
    legs: ['quad', 'hamstring', 'glute', 'calf', 'leg', 'thigh'],
    core: ['ab', 'core', 'oblique', 'plank'],
    arms: ['biceps', 'triceps', 'brachialis', 'arm']
  };

  const keywords = groups[group];
  if (!keywords) return false;
  return keywords.some(k => name.includes(k));
}

/**
 * Check if a movement pattern targets a muscle group.
 */
function matchesMovementPatternToMuscle(pattern, group) {
  if (!pattern) return false;

  const map = {
    chest: ['Horizontal Push', 'Incline Push'],
    back: ['Horizontal Pull', 'Vertical Pull'],
    shoulders: ['Vertical Push', 'Isolation Shoulders'],
    biceps: ['Isolation Arms'],
    triceps: ['Isolation Arms', 'Horizontal Push', 'Vertical Push'],
    legs: ['Squat', 'Hip Hinge', 'Calves'],
    core: ['Core'],
    arms: ['Isolation Arms']
  };

  const patterns = map[group];
  return patterns ? patterns.includes(pattern) : false;
}

module.exports = {
  simulateWorkout,
  checkUpperBodyFrequency,
  checkLegFrequency,
  checkPriorityMuscle,
  checkWeeklyVolume,
  checkDailyVolumeBalance,
  checkRecovery,
  checkMovementBalance,
  checkExerciseDuplication,
  checkEquipment,
  checkInjurySafety,
  checkBeginnerSafety,
  checkExerciseQuality,
  MOVEMENT_CATEGORIES,
  RECOVERY_RULES,
  SCORE_WEIGHTS
};