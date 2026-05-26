function serializeExercise(exercise) {
  if (!exercise) return null;
  return {
    id: exercise.id,
    name: exercise.name,
    nameAr: exercise.nameAr,
    muscle: exercise.muscle,
    muscleGroup: exercise.muscleGroup,
    category: exercise.category,
    equipment: exercise.equipment,
    difficulty: exercise.difficulty,
    trainingType: exercise.trainingType,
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
              ? day.meals.map((meal) => ({
                  id: meal.id,
                  title: meal.title,
                  time: meal.time,
                  items: meal.items,
                  protein: meal.protein,
                  carbs: meal.carbs,
                  fats: meal.fats,
                  waterLiters: meal.waterLiters,
                  isDone: !!doneMap[meal.id],
                  doneAt: doneMap[meal.id] ? doneMap[meal.id].eatenAt : null,
                }))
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