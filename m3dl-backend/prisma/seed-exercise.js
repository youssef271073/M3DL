const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const exercises = [
  // ================= BACK =================
  { name: 'Lat Pulldown', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Seated Cable Row', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Barbell Row', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Pull-Up', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'T-Bar Row', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'One Arm Dumbbell Row', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Back Extension', muscle: 'Back', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Deadlift', muscle: 'Back', category: 'Gym', trainingType: 'Strength', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 120 },
  { name: 'Dead Hang', muscle: 'Back', category: 'Gym', trainingType: 'Grip', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Farmer Walk', muscle: 'Back', category: 'Gym', trainingType: 'Grip', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },

  // ================= CHEST =================
  { name: 'Bench Press', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Incline Dumbbell Press', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Machine Chest Press', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Cable Fly', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Pec Fly', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Incline Machine Chest Press', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Push-Up', muscle: 'Chest', category: 'Fitness', trainingType: 'Bodyweight', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Decline Press', muscle: 'Chest', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },

  // ================= SHOULDERS =================
  { name: 'Shoulder Press', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Smith Machine Shoulder Press', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Arnold Press', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 90 },
  { name: 'Lateral Raise', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Cable Lateral Raise', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Rear Delt Fly', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Rear Delt Cable Fly', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Band Shoulder Press', muscle: 'Shoulders', category: 'Fitness', trainingType: 'Resistance Band', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'DB Protraction', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Face Pull', muscle: 'Shoulders', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },

  // ================= TRICEPS =================
  { name: 'Triceps Pushdown', muscle: 'Triceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Overhead Dumbbell Extension', muscle: 'Triceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Bench Dips', muscle: 'Triceps', category: 'Fitness', trainingType: 'Bodyweight', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Single Arm Cable Pushdown', muscle: 'Triceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Skull Crushers', muscle: 'Triceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },

  // ================= BICEPS / FOREARMS =================
  { name: 'Barbell Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Dumbbell Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Hammer Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Band Curl', muscle: 'Biceps', category: 'Fitness', trainingType: 'Resistance Band', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'No Cheat Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Preacher Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Reverse Grip Cable Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Cable Biceps Curl', muscle: 'Biceps', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 60 },
  { name: 'Wrist Flexions', muscle: 'Forearms', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 2, defaultReps: '8-10', defaultRestSeconds: 45 },

  // ================= LEGS =================
  { name: 'Squat', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '12', defaultRestSeconds: 120 },
  { name: 'Leg Curl', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '12', defaultRestSeconds: 90 },
  { name: 'Seated Leg Curl', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '12', defaultRestSeconds: 90 },
  { name: 'Lunges', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '12', defaultRestSeconds: 90 },
  { name: 'Glutes Machine', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '12', defaultRestSeconds: 90 },
  { name: 'Calf Raise', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '15', defaultRestSeconds: 60 },
  { name: 'Adductor Machine', muscle: 'Legs', category: 'Gym', trainingType: 'Bodybuilding', defaultSets: 3, defaultReps: '15', defaultRestSeconds: 60 },

  // ================= ABS / CORE =================
  { name: 'Plank', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Crunch', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Hanging Leg Raise', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Ab Crunches', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Side Crunches', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Russian Twist', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Leg Raises', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Bicycle Crunch', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Reverse Crunch', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },
  { name: 'Flutter Kicks', muscle: 'Abs', category: 'Fitness', trainingType: 'Core', defaultSets: 3, defaultReps: '15-20', defaultRestSeconds: 30 },

  // ================= CARDIO / FITNESS =================
  { name: 'Mountain Climbers', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Burpees', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Resistance Band Press', muscle: 'Fitness', category: 'Fitness', trainingType: 'Resistance Band', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Step-Up', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Treadmill', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Walking', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Cycling', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Jump Rope', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Elliptical', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'StairMaster', muscle: 'Cardio', category: 'Fitness', trainingType: 'Cardio', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Jump Squats', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'High Knees', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Jumping Jacks', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Box Jumps', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Skater Jumps', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Battle Ropes', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
  { name: 'Kettlebell Swings', muscle: 'Fitness', category: 'Fitness', trainingType: 'HIIT', defaultSets: 4, defaultReps: '60s', defaultRestSeconds: 30 },
];

async function main() {
  console.log('🌱 Starting seed...');

  for (const exercise of exercises) {
    await prisma.exercise.upsert({
      where: { name: exercise.name },
      update: {
        muscle: exercise.muscle,
        category: exercise.category,
        trainingType: exercise.trainingType,
        defaultSets: exercise.defaultSets,
        defaultReps: exercise.defaultReps,
        defaultRestSeconds: exercise.defaultRestSeconds,
        isCustom: false,
      },
      create: {
        ...exercise,
        isCustom: false,
      },
    });
  }

  console.log(`✅ Seed completed: ${exercises.length} exercises`);
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });