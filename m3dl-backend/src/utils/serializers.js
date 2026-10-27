function serializeExercise(exercise) {
  if (!exercise) return null;
  
  let aliases = exercise.aliases;
  if (typeof aliases === 'string') {
    try { aliases = JSON.parse(aliases); } catch { aliases = []; }
  }
  
  let secondaryMuscleIds = exercise.secondaryMuscleIds || [];
  if (typeof secondaryMuscleIds === 'string') {
    try { secondaryMuscleIds = JSON.parse(secondaryMuscleIds); } catch { secondaryMuscleIds = []; }
  }

  let alternativeEquipmentIds = exercise.alternativeEquipmentIds || [];
  if (typeof alternativeEquipmentIds === 'string') {
    try { alternativeEquipmentIds = JSON.parse(alternativeEquipmentIds); } catch { alternativeEquipmentIds = []; }
  }

  let futureSupport = exercise.futureSupport;
  if (typeof futureSupport === 'string') {
    try { futureSupport = JSON.parse(futureSupport); } catch { futureSupport = {}; }
  }

  return {
    id: exercise.id,
    name: exercise.name,
    nameAr: exercise.nameAr,
    aliases: Array.isArray(aliases) ? aliases : [],
    primaryMuscle: exercise.primaryMuscle?.name ?? null,
    primaryMuscleId: exercise.primaryMuscleId,
    primaryMuscleData: exercise.primaryMuscle ? {
      id: exercise.primaryMuscle.id,
      name: exercise.primaryMuscle.name,
      nameAr: exercise.primaryMuscle.nameAr,
    } : null,
    secondaryMuscles: (exercise.secondaryMuscles || []).map(sm => ({
      id: sm.muscle?.id || sm.id,
      name: sm.muscle?.name,
      nameAr: sm.muscle?.nameAr,
    })),
    secondaryMuscleIds,
    category: exercise.category,
    equipment: exercise.equipment ? {
      id: exercise.equipment.id,
      name: exercise.equipment.name,
      nameAr: exercise.equipment.nameAr,
      type: exercise.equipment.type,
      imageUrl: exercise.equipment.imageUrl,
      synonyms: (() => {
        try { return JSON.parse(exercise.equipment.synonyms || '[]'); } catch { return []; }
      })(),
      abbreviations: (() => {
        try { return JSON.parse(exercise.equipment.abbreviations || '[]'); } catch { return []; }
      })(),
    } : null,
    equipmentId: exercise.equipmentId,
    alternativeEquipmentIds,
    difficulty: exercise.difficulty,
    exerciseType: exercise.exerciseType,
    trainingType: exercise.trainingType,
    forceType: exercise.forceType,
    mechanic: exercise.mechanic,
    grip: exercise.grip,
    movementPattern: exercise.movementPattern,
    compoundIsolation: exercise.compoundIsolation,
    unilateralBilateral: exercise.unilateralBilateral,
    rangeOfMotion: exercise.rangeOfMotion,
    stretchFocus: exercise.stretchFocus,
    peakContraction: exercise.peakContraction,
    tempo: exercise.tempo,
    defaultSets: exercise.defaultSets,
    defaultReps: exercise.defaultReps,
    defaultRestSeconds: exercise.defaultRestSeconds,
    needsWarmup: exercise.needsWarmup,
    allowBreakWeight: exercise.allowBreakWeight,
    notes: exercise.notes,
    instructions: exercise.instructions,
    videoUrl: exercise.videoUrl,
    imageUrl: exercise.imageUrl,
    isCustom: exercise.isCustom,
    isGlobal: exercise.isGlobal,
    isApproved: exercise.isApproved,
    seedVersion: exercise.seedVersion || 'V1',
    futureSupport,
    createdById: exercise.createdById,
    createdAt: exercise.createdAt,
    updatedAt: exercise.updatedAt,
  };
}

function serializeWorkoutLog(log) {
  if (!log) return null;
  return {
    id: log.id,
    traineeId: log.traineeId,
    exerciseId: log.exerciseId,
    planId: log.planId,
    dayNumber: log.dayNumber,
    setNumber: log.setNumber,
    weightKg: log.weightKg,
    reps: log.reps,
    note: log.note,
    loggedAt: log.loggedAt,
    exercise: log.exercise ? serializeExercise(log.exercise) : null,
  };
}

function serializePlan(plan) {
  if (!plan) return null;
  return {
    id: plan.id,
    title: plan.title,
    description: plan.description,
    goal: plan.goal,
    level: plan.level,
    isTemplate: plan.isTemplate,
    isPublic: plan.isPublic,
    createdById: plan.createdById,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    exercises: Array.isArray(plan.exercises)
      ? plan.exercises
          .sort((a, b) => {
            if (a.dayNumber !== b.dayNumber) return a.dayNumber - b.dayNumber;
            return a.order - b.order;
          })
          .map((item) => ({
            id: item.id,
            dayNumber: item.dayNumber,
            order: item.order,
            sets: item.sets,
            reps: item.reps,
            restSeconds: item.restSeconds,
            notes: item.notes,
            exercise: item.exercise ? serializeExercise(item.exercise) : null,
          }))
      : [],
  };
}

function serializeDietPlan(plan, mealLogs = []) {
  if (!plan) return null;
  
  const doneMap = {};
  mealLogs.forEach((log) => {
    doneMap[log.mealId] = log;
  });

  return {
    id: plan.id,
    traineeId: plan.traineeId,
    title: plan.title,
    coachNote: plan.coachNote,
    isActive: plan.isActive,
    source: plan.source || 'coach',
    cheatMeals: Array.isArray(plan.cheatMeals) ? plan.cheatMeals : [],
    builderMeta: plan.builderMeta || null,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    days: Array.isArray(plan.days)
      ? plan.days
          .sort((a, b) => a.dayNumber - b.dayNumber)
          .map((day) => ({
            id: day.id,
            dayNumber: day.dayNumber,
            title: day.title,
            type: day.type,
            targets: {
              protein: day.proteinGoal,
              carbs: day.carbsGoal,
              fats: day.fatsGoal,
              waterLiters: day.waterGoalL,
            },
                  meals: Array.isArray(day.meals)
              ? day.meals.map((meal) => {
                  const protein = meal.protein || 0;
                  const carbs = meal.carbs || 0;
                  const fats = meal.fats || 0;
                  const calories = (protein * 4) + (carbs * 4) + (fats * 9);
                  return {
                    id: meal.id,
                    title: meal.title,
                    time: meal.time,
                    source: meal.source || 'regular',
                    storeProductId: meal.storeProductId || null,
                    storeSnapshot: meal.storeSnapshot || null,
                    items: meal.items,
                    protein,
                    carbs,
                    fats,
                    calories: Math.round(calories),
                    waterLiters: meal.waterLiters,
                    isDone: !!doneMap[meal.id],
                    doneAt: doneMap[meal.id] ? doneMap[meal.id].eatenAt : null,
                  };
                })
              : [],
          }))
      : [],
  };
}

module.exports = {
  serializeExercise,
  serializeWorkoutLog,
  serializePlan,
  serializeDietPlan,
};