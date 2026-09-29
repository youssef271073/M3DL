const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create test gym
  const gym = await prisma.gym.upsert({
    where: { code: 'TEST2026' },
    update: {},
    create: {
      name: 'معضل Test Gym',
      code: 'TEST2026',
      address: 'Test Address',
      phone: '01000000000',
      ownerId: 'owner-test'
    }
  });

  // Create test owner
  const hashedPassword = await bcrypt.hash('123456', 12);
  const owner = await prisma.user.upsert({
    where: { email: 'owner.test@m3dl.com' },
    update: { isEmailVerified: true },
    create: {
      name: 'Test Gym Owner',
      email: 'owner.test@m3dl.com',
      password: hashedPassword,
      role: 'owner',
      isEmailVerified: true
    }
  });

  // Create owner profile
  const ownerProfile = await prisma.coachProfile.upsert({
    where: { userId: owner.id },
    update: {},
    create: {
      userId: owner.id
    }
  });

  // Link owner to gym
  await prisma.gymCoach.upsert({
    where: {
      gymId_coachId: {
        gymId: gym.id,
        coachId: ownerProfile.id
      }
    },
    update: {},
    create: {
      gymId: gym.id,
      coachId: ownerProfile.id
    }
  });

  // Create test coach
  const coach = await prisma.user.upsert({
    where: { email: 'ahmed.samir@m3dl.com' },
    update: { isEmailVerified: true },
    create: {
      name: 'Ahmed Samir',
      email: 'ahmed.samir@m3dl.com',
      password: hashedPassword,
      role: 'coach',
      isEmailVerified: true
    }
  });

  // Create coach profile
  const coachProfile = await prisma.coachProfile.upsert({
    where: { userId: coach.id },
    update: {},
    create: {
      userId: coach.id
    }
  });

  // Link coach to gym
  await prisma.gymCoach.upsert({
    where: {
      gymId_coachId: {
        gymId: gym.id,
        coachId: coachProfile.id
      }
    },
    update: {},
    create: {
      gymId: gym.id,
      coachId: coachProfile.id
    }
  });

  // Create test trainee
  const trainee = await prisma.user.upsert({
    where: { email: 'ali.salah@m3dl.com' },
    update: { isEmailVerified: true },
    create: {
      name: 'Ali Salah',
      email: 'ali.salah@m3dl.com',
      password: hashedPassword,
      role: 'trainee',
      isEmailVerified: true
    }
  });

  // Create trainee profile
  const traineeProfile = await prisma.traineeProfile.upsert({
    where: { userId: trainee.id },
    update: {},
    create: {
      userId: trainee.id,
      age: 20,
      heightCm: 172,
      weightKg: 69,
      goal: 'muscle',
      experience: 'beginner'
    }
  });

  // Link trainee to gym
  await prisma.gymTrainee.upsert({
    where: {
      gymId_traineeId: {
        gymId: gym.id,
        traineeId: traineeProfile.id
      }
    },
    update: {},
    create: {
      gymId: gym.id,
      traineeId: traineeProfile.id
    }
  });

  // Link trainee to coach
  await prisma.coachTrainee.upsert({
    where: {
      coachId_traineeId: {
        coachId: coachProfile.id,
        traineeId: traineeProfile.id
      }
    },
    update: {},
    create: {
      coachId: coachProfile.id,
      traineeId: traineeProfile.id,
      status: 'active'
    }
  });

  // Create subscription packages
  const packages = [
    {
      name: 'Solo - 1 month',
      nameAr: 'فردي - شهر',
      months: 1,
      price: 50,
      hasCoach: false,
      features: 'Basic workout access,Progress tracking,Mobile app access'
    },
    {
      name: 'Solo - 3 months',
      nameAr: 'فردي - 3 شهور',
      months: 3,
      price: 120,
      hasCoach: false,
      features: 'Basic workout access,Progress tracking,Mobile app access,Priority support'
    },
    {
      name: 'With Coach - 1 month',
      nameAr: 'مع كوتش - شهر',
      months: 1,
      price: 250,
      hasCoach: true,
      features: 'Personal coach,Custom plans,Progress tracking,Nutrition guidance,24/7 support'
    }
  ];

  for (const pkg of packages) {
    await prisma.subscriptionPackage.upsert({
      where: { name: pkg.name },
      update: pkg,
      create: pkg
    });
  }

  console.log('✅ Database seeded successfully!');
  console.log('📧 Test credentials:');
  console.log('  Owner: owner.test@m3dl.com / 123456');
  console.log('  Coach: ahmed.samir@m3dl.com / 123456');
  console.log('  Trainee: ali.salah@m3dl.com / 123456');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
