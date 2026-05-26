function roundToNearestHalf(value) {
  return Math.round(value * 2) / 2;
}

function roundToNearestQuarter(value) {
  return Math.round(value * 4) / 4;
}

function parseRepsRange(repsText) {
  const text = String(repsText || "").trim();
  const match = text.match(/(\d+)\s*-\s*(\d+)/);

  if (!match) {
    return { min: 8, max: 10 };
  }

  return {
    min: Number(match[1]),
    max: Number(match[2])
  };
}

function getWarmupWeights(baseWeight, warmupSetsCount, lastPerformedWeight) {
  const base = Number(lastPerformedWeight || baseWeight || 0);
  const count = Number(warmupSetsCount || 0);

  if (!base || count <= 0) return [];

  if (count === 1) {
    return [roundToNearestQuarter(base * 0.5)];
  }

  return [
    roundToNearestQuarter(base * 0.5),
    roundToNearestQuarter(base * 0.75)
  ].slice(0, count);
}

function getJumpSize(exercise, performedReps, targetMax) {
  const extraReps = performedReps - targetMax;

  const small = Number(exercise.weightJumpSmall || 2.5);
  const medium = Number(exercise.weightJumpMedium || 5);
  const large = Number(exercise.weightJumpLarge || 7.5);

  if (extraReps >= 6) return large;
  if (extraReps >= 3) return medium;
  if (extraReps >= 1) return small;
  return 0;
}

function getSuggestedBreakWeight(exercise, currentWeight, performedReps) {
  const target = parseRepsRange(exercise.reps);
  const jump = getJumpSize(exercise, performedReps, target.max);
  const base = Number(currentWeight || exercise.baseWeight || 0);

  if (!base || jump <= 0) return null;

  return roundToNearestHalf(base + jump);
}

function evaluateSetPerformance(weight, reps, repMin, repMax) {
  const repsNumber = Number(reps || 0);

  if (repsNumber < repMin) {
    return {
      level: "down",
      text: "الوزن كان تقيل شوية، خففه بسيط لو لسه الحركة صعبة."
    };
  }

  if (repsNumber > repMax + 5) {
    return {
      level: "up-large",
      text: "أداء قوي جدًا، واضح إنك محتاج تزود الوزن بشكل واضح."
    };
  }

  if (repsNumber > repMax) {
    return {
      level: "up",
      text: "ممتاز، ممكن تزود الوزن المرة الجاية."
    };
  }

  return {
    level: "good",
    text: "تمام جدًا، الوزن مناسب وكمل بنفس الإيقاع."
  };
}

function shouldSuggestBreakWeight(exercise, performedReps, sessionState) {
  if (!exercise.allowBreakWeight) return false;
  if (sessionState.breakWeightUsed) return false;
  if (sessionState.currentWorkingSetIndex !== 1) return false;

  const target = parseRepsRange(exercise.reps);
  return performedReps > target.max;
}

function getWorkoutExerciseSessionState(exercise, existingState) {
  const state = existingState && typeof existingState === "object" ? existingState : {};

  return {
    warmupCompleted: Array.isArray(state.warmupCompleted) ? state.warmupCompleted : [],
    currentWarmupIndex: Number(state.currentWarmupIndex || 0),
    currentWorkingSetIndex: Number(state.currentWorkingSetIndex || 1),
    completedWorkingSets: Array.isArray(state.completedWorkingSets) ? state.completedWorkingSets : [],
    logs: Array.isArray(state.logs) ? state.logs : [],
    breakWeightUsed: !!state.breakWeightUsed,
    breakWeightAccepted: !!state.breakWeightAccepted,
    breakWeightSuggested: state.breakWeightSuggested ?? null,
    lastRestSeconds: Number(state.lastRestSeconds || 0),
    extraRestClicks: Number(state.extraRestClicks || 0),
    activeTimerEndsAt: state.activeTimerEndsAt || null,
    activeTimerDuration: Number(state.activeTimerDuration || 0),
    currentPhase: state.currentPhase || ((exercise && exercise.needsWarmup) ? "warmup" : "working"),
    finished: !!state.finished,
    lastPerformedWeight: Number(state.lastPerformedWeight || 0),
    lastPerformedReps: Number(state.lastPerformedReps || 0),
    coachSummary: state.coachSummary || ""
  };
}

function getExerciseDisplayStatus(state, exercise) {
  if (state.finished) return "مكتمل";
  if (state.currentPhase === "warmup" && exercise.needsWarmup) return "تسخين";
  if (state.currentPhase === "break") return "كسر وزن";
  return "شغال";
}

function getNormalRestSeconds(exercise) {
  return Number(exercise.normalRestSeconds || 90);
}

function getBreakRestSeconds(exercise) {
  return Number(exercise.breakRestSeconds || 120);
}

function getWarmupRestSeconds(exercise) {
  return Number(exercise.warmupRestSeconds || 60);
}

function formatSeconds(seconds) {
  const s = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getRemainingSeconds(endIso) {
  if (!endIso) return 0;
  const diff = Math.ceil((new Date(endIso).getTime() - Date.now()) / 1000);
  return Math.max(0, diff);
}

function startExerciseRestTimer(state, seconds) {
  const duration = Number(seconds || 0);
  state.lastRestSeconds = duration;
  state.activeTimerDuration = duration;
  state.activeTimerEndsAt = new Date(Date.now() + duration * 1000).toISOString();
}

function addThirtySecondsToTimer(state) {
  if (!state.activeTimerEndsAt) {
    startExerciseRestTimer(state, 30);
    return;
  }

  const currentEnd = new Date(state.activeTimerEndsAt).getTime();
  state.activeTimerEndsAt = new Date(currentEnd + 30000).toISOString();
  state.activeTimerDuration = Number(state.activeTimerDuration || 0) + 30;
  state.extraRestClicks = Number(state.extraRestClicks || 0) + 1;
}

function clearExerciseTimer(state) {
  state.activeTimerEndsAt = null;
  state.activeTimerDuration = 0;
}

function buildExerciseLogEntry(options) {
  return {
    phase: options.phase,
    setNumber: options.setNumber,
    weight: Number(options.weight || 0),
    reps: Number(options.reps || 0),
    note: options.note || "",
    createdAt: new Date().toISOString()
  };
}

function getBreakWeightPromptMessage(exercise, suggestedWeight, repsDone) {
  return [
    `أداؤك قوي في ${exercise.name}.`,
    `أنت لعبت ${repsDone} عدة وده أعلى من الرينج المطلوب.`,
    `هل تريد تجربة كسر وزن في المجموعة التالية؟`,
    `الوزن المقترح: ${suggestedWeight} كجم`,
    `لو وافقت هنلعب 6 عدات فقط.`,
    `ويُفضل يكون في حد واقف أمان معاك.`
  ].join("\n");
}

function getCoachReadableExerciseSummary(exerciseState) {
  const lines = [];
  const logs = Array.isArray(exerciseState.logs) ? exerciseState.logs : [];

  logs.forEach(log => {
    if (log.phase === "warmup") {
      lines.push(`Warm-up ${log.setNumber}: ${log.weight}kg x ${log.reps}`);
    } else if (log.phase === "break") {
      lines.push(`Break Set: ${log.weight}kg x ${log.reps}`);
    } else {
      lines.push(`Set ${log.setNumber}: ${log.weight}kg x ${log.reps}`);
    }
  });

  if (exerciseState.breakWeightAccepted) {
    lines.push("Break Weight: Accepted");
  } else if (exerciseState.breakWeightSuggested) {
    lines.push("Break Weight: Suggested but skipped");
  }

  if (exerciseState.extraRestClicks > 0) {
    lines.push(`Extra Rest Clicks: ${exerciseState.extraRestClicks}`);
  }

  return lines.join(" | ");
}