/**
 * Seed the marketing subscription packages into the local dev database so the
 * in-app store (trainee-subscription) shows the SAME prices as the website:
 *   - اللاعب المستقل        100 EGP / 1 month
 *   - دايت وتمرين           750 EGP / 3 months
 *   - متابعة شهرية        3000 EGP / 3 months
 *   - متابعة أسبوعية      6000 EGP / 3 months
 *   - هرمونات ومنشطات     4000 EGP / 1 month  (كوتش متخصص + دكاترة موثوقين)
 *
 * Idempotent: upserts by stable id. Run: node scripts/seed-marketing-packages.js
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const PACKAGES = [
  {
    id: 'pkg-marketing-independent',
    name: 'Independent Player',
    nameAr: 'اللاعب — استخدام مستقل',
    months: 1,
    price: 100,
    hasCoach: false,
    features: [
      'استخدام مستقل للاعب',
      'إعداد الدايت والتمرين بنفسه',
      'لا تشمل متابعة من كابتن',
      'خصومات خاصة على المكملات والملابس',
    ],
    description: 'للاعب غير التابع لجيم أو كابتن على المنصة، لإعداد خطته بنفسه.',
  },
  {
    id: 'pkg-marketing-diet-plan',
    name: 'Diet & Workout Plan',
    nameAr: 'باقة الدايت والتمرين',
    months: 3,
    price: 750,
    hasCoach: true,
    features: [
      'إعداد خطة الدايت والتمرين',
      'اختيار كابتن من التطبيق أو ترشيح كابتن حسب طلباتك',
      'خصومات خاصة على المكملات والملابس',
    ],
    description: 'خطة دايت وتمرين من كابتن موثوق، من دون متابعة.',
  },
  {
    id: 'pkg-marketing-monthly-followup',
    name: 'Monthly Follow-up',
    nameAr: 'باقة المتابعة الشهرية',
    months: 3,
    price: 3000,
    hasCoach: true,
    features: [
      'مراجعة المشكلات والتقدم نهاية كل شهر',
      'تعديل الخطة عند الحاجة',
      'استشارات مجانية من الكابتن',
      'خصومات خاصة على المكملات والملابس',
    ],
    description: 'خطة دايت وتمرين مع متابعة في نهاية كل شهر.',
  },
  {
    id: 'pkg-marketing-weekly-followup',
    name: 'Weekly Follow-up',
    nameAr: 'باقة المتابعة الأسبوعية',
    months: 3,
    price: 6000,
    hasCoach: true,
    features: [
      'متابعة أسبوعية وتعديل الخطة عند الحاجة',
      'استشارات مجانية من الكابتن',
      'خصومات خاصة على المكملات والملابس',
    ],
    description: 'خطة دايت وتمرين مع متابعة أسبوعية من الكابتن.',
  },
  {
    id: 'pkg-marketing-hormones',
    name: 'Hormones & Boosters',
    nameAr: 'باقة الهرمونات والمنشطات',
    months: 1,
    price: 4000,
    hasCoach: true,
    features: [
      'كوتش متخصص في الهرمونات والمنشطات',
      'دعم من دكاترة موثوقين',
      'خطة دايت وتمرين مخصصة لحالتك',
      'متابعة شهرية وتعديل الخطة عند الحاجة',
      'استشارات مجانية ضمن الباقة',
      'خصومات خاصة على المكملات والملابس',
    ],
    description: 'متابعة متخصصة مع كوتش الهرمونات والمنشطات ودعم من دكاترة موثوقين.',
  },
];

(async () => {
  let created = 0;
  let updated = 0;
  for (const p of PACKAGES) {
    const existing = await prisma.subscriptionPackage.findUnique({ where: { id: p.id } });
    if (existing) {
      await prisma.subscriptionPackage.update({ where: { id: p.id }, data: { ...p, isActive: true } });
      updated++;
    } else {
      await prisma.subscriptionPackage.create({ data: { ...p, isActive: true } });
      created++;
    }
  }
  const total = await prisma.subscriptionPackage.count({ where: { isActive: true } });
  console.log(`Marketing packages: ${created} created, ${updated} updated. Active packages now: ${total}`);
  await prisma.$disconnect();
})().catch(async (e) => {
  console.error('Seed failed:', e.message);
  await prisma.$disconnect();
  process.exit(1);
});
