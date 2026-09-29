const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Cleaning up old muscle library and equipment data...');
  
  // Deleting existing muscles and equipment to ensure no fake data
  await prisma.muscleFunction.deleteMany({});
  await prisma.muscleInjury.deleteMany({});
  await prisma.muscleCause.deleteMany({});
  await prisma.exerciseSecondaryMuscle.deleteMany({});
  await prisma.muscleLibrary.deleteMany({});
  await prisma.equipment.deleteMany({});

  console.log('🌱 Seeding real muscles (with SVG paths)...');
  const muscles = [
    { name: 'Chest', imageUrl: 'svg/chest.png' },
    { name: 'Back', imageUrl: 'svg/back.png' },
    { name: 'Biceps', imageUrl: 'svg/bicebs.png' },
    { name: 'Legs', imageUrl: 'svg/leg.png' },
    { name: 'Calves', imageUrl: 'svg/calves.png' },
    { name: 'Abs', imageUrl: 'svg/abs.png' },
    { name: 'Shoulders', imageUrl: 'svg/shoulders.jpg' }
  ];

  for (const muscle of muscles) {
    await prisma.muscleLibrary.create({
      data: muscle
    });
  }

  console.log('🌱 Seeding real gym equipment...');
  const equipments = [
    { name: 'Ab Crunch Machine', nameAr: 'جهاز طحن البطن', imageUrl: 'Ab Crunch Machine.jpg' },
    { name: 'Ankle Strap Cable Attachment', nameAr: 'حزام الكاحل للكابل', imageUrl: 'Ankle Strap Cable Attachment.webp' },
    { name: 'Assisted Pull-Up Machine', nameAr: 'جهاز العقلة المساعد', imageUrl: 'Assisted Pull-Up Machine.webp' },
    { name: 'Belt Squat', nameAr: 'حزام الاسكوات', imageUrl: 'Belt Squat.jpg' },
    { name: 'Cable Crossover Station', nameAr: 'محطة كروس الكابل', imageUrl: 'Cable Crossover Station.jpg' },
    { name: 'Cable Machine', nameAr: 'جهاز الكابل', imageUrl: 'Cable Machine.jpg' },
    { name: 'Cable Tower', nameAr: 'برج الكابل', imageUrl: 'Cable Tower.jpg' },
    { name: 'Chest Press Machine', nameAr: 'جهاز ضغط الصدر', imageUrl: 'Chest Press Machine.webp' },
    { name: 'Hack Squat', nameAr: 'هاك اسكوات', imageUrl: 'Hack Squat.jpg' },
    { name: 'Hammer Strength Plate', nameAr: 'جهاز هامر قوة لوحة', imageUrl: 'Hammer Strength Plate.webp' },
    { name: 'High Row Machine', nameAr: 'جهاز سحب عالي هامر', imageUrl: 'High Row Machine.png' },
    { name: 'Hip Adductor Machine', nameAr: 'جهاز ضم الفخذين', imageUrl: 'Hip Adductor Machine.jpg' },
    { name: 'Incline Chest Press Machine', nameAr: 'جهاز ضغط صدر مائل', imageUrl: 'Incline Chest Press Machine.jpg' },
    { name: 'Lat Pull Down grips', nameAr: 'مقبض سحب الظهر', imageUrl: 'Lat Pull Down grips.webp' },
    { name: 'Lat Pulldown Machine', nameAr: 'جهاز سحب الظهر', imageUrl: 'Lat Pulldown Machine.jpg' },
    { name: 'Leg Extension', nameAr: 'جهاز رفرفة رجل أمامي', imageUrl: 'Leg Extension.jpg' },
    { name: 'Lying Leg Curl Machine', nameAr: 'جهاز رفرفة رجل خلفي مستلقي', imageUrl: 'Lying Leg Curl Machine.jpg' },
    { name: 'Pec Deck Fly Machine', nameAr: 'جهاز تجميع الصدر / رفرفة الفراشة', imageUrl: 'Pec Deck Fly Machine.jpg' },
    { name: 'Pendulum squat', nameAr: 'بنادول اسكوات', imageUrl: 'Pendulum squat.png' },
    { name: 'Pullover Machine', nameAr: 'جهاز بول اوفر', imageUrl: 'Pullover Machine.jpg' },
    { name: 'Reverse Fly', nameAr: 'جهاز تجميع خلفي', imageUrl: 'Reverse Fly.jpg' },
    { name: 'Rope', nameAr: 'حبل الكابل', imageUrl: 'Rope.webp' },
    { name: 'Rotary Torso Machine', nameAr: 'جهاز دوران الجذع', imageUrl: 'Rotary Torso Machine.jpg' },
    { name: 'Seated Calf', nameAr: 'جهاز سمانة جالس', imageUrl: 'Seated Calf.jpg' },
    { name: 'Seated Low Row', nameAr: 'جهاز سحب ارضي جالس', imageUrl: 'Seated Low Row.jpg' },
    { name: 'Shoulder Press Machine', nameAr: 'جهاز ضغط الكتف', imageUrl: 'Shoulder Press Machine.jpg' },
    { name: 'Standing Leg Curl', nameAr: 'جهاز رفرفة رجل خلفي واقف', imageUrl: 'Standing Leg Curl.jpg' },
    { name: 'T-Bar Row Machine', nameAr: 'جهاز تي بار رو', imageUrl: 'T-Bar Row Machine.jpg' },
    { name: 'Tricep Pushdown Handle', nameAr: 'مقبض ترايسبس', imageUrl: 'Tricep Pushdown Handle.webp' },
    { name: 'pure hip thrust', nameAr: 'جهاز هيب ثروست', imageUrl: 'pure hip thrust.jpg' },
    { name: 'supported Leg Curl', nameAr: 'جهاز رجل خلفي مدعوم', imageUrl: 'supported Leg Curl.jpg' }
  ];

  for (const eq of equipments) {
    await prisma.equipment.create({
      data: eq
    });
  }

  console.log('✅ Muscles and Equipment seeded successfully!');
}

main()
  .catch(err => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
