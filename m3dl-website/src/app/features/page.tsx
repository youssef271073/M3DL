import type { Metadata } from "next";
import {
  CalendarCheck2,
  UtensilsCrossed,
  Ruler,
  ShoppingBag,
  MessageCircleHeart,
  BarChart3,
  BellRing,
  CreditCard,
  Layers,
  ShieldCheck,
  Snowflake,
  Star,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "المميزات",
  description:
    "كل مميزات معضل: اشتراكات ذكية، خطط وجبات وفحص يومي، متجر وتوصيل، دردشة فورية، تقارير، دفع إلكتروني وأكثر.",
};

const modules = [
  {
    icon: CalendarCheck2,
    title: "إدارة الاشتراكات",
    points: [
      "باقات مرنة قابلة للتخصيص",
      "تجديد تلقائي وتذكيرات قبل الانتهاء",
      "تجميد الباقة واستئنافها بضغطة",
      "سجل كامل لكل عملية دفع",
    ],
  },
  {
    icon: UtensilsCrossed,
    title: "خطط الوجبات والفحص",
    points: [
      "خطة وجبات أسبوعية من الكابتن",
      "فحص يومي: أكلتها / عكيت / سكيب",
      "تنبيه فوري للكابتن عند الغش",
      "مكتبة أكل ومفضلة ووجبات مخصصة",
    ],
  },
  {
    icon: Ruler,
    title: "متابعة التقدّم",
    points: [
      "تسجيل الوزن والقياسات أسبوعياً",
      "صور تقدّم للمقارنة البصرية",
      "أهداف قابلة للقياس",
      "شارات وسلاسل التزام تحفيزية",
    ],
  },
  {
    icon: ShoppingBag,
    title: "المتجر والتوصيل",
    points: [
      "منتجات ومكملات بأسعار تنافسية",
      "كوبونات وخصومات موسمية",
      "مناطق توصيل محددة لكل منطقة",
      "تتبّع حالة الطلب حتى باب البيت",
    ],
  },
  {
    icon: MessageCircleHeart,
    title: "الدردشة",
    points: [
      "محادثة مباشرة متدرب ↔ كابتن",
      "إرسال صور وملفات التمارين",
      "ردود جاهزة سريعة",
      "إشعارات فورية للرسائل",
    ],
  },
  {
    icon: BarChart3,
    title: "التقارير",
    points: [
      "إيرادات شهرية وسنوية",
      "نسب تجديد وانضمام",
      "التزام المتدربين بالوجبات",
      "أداء كل كابتن على حدة",
    ],
  },
];

const extras = [
  { icon: CreditCard, title: "دفع إلكتروني", desc: "فودافون كاش، انستاباي، أو تحويل بنكي — مع تأكيد تلقائي." },
  { icon: BellRing, title: "إشعارات ذكية", desc: "تذكير وجبة، اشتراك قارب الانتهاء، ورسائل جديدة." },
  { icon: Layers, title: "فروع متعددة", desc: "راقب كل فروعك بلوحة واحدة وتقارير منفصلة." },
  { icon: Snowflake, title: "تجميد مرن", desc: "المتدرب يجمّد باقته أثناء السفر — والنظام بيظبط مدة الاشتراك تلقائياً." },
  { icon: ShieldCheck, title: "صلاحيات دقيقة", desc: "متدرب، كابتن، مالك، أو مدير عام — كل دور ليه حدوده." },
  { icon: Star, title: "تقييمات موثوقة", desc: "المتدرب يقيّم كابنته — عشان الخدمة تفضل ممتازة." },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="المميزات"
        title="كل حاجة الجيم محتاجها"
        highlight="في مكان واحد"
        subtitle="من أول اشتراك لحد آخر تقرير إيرادات — معضل بيكمل الدورة كلها رقمي."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealGroup className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => (
              <RevealItem key={m.title}>
                <div className="card card-hover card-sheen h-full p-7">
                  <span className="mb-5 inline-flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-blue-500/15 p-3.5 text-violet-300">
                    <m.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mb-4 font-display text-xl font-extrabold text-white">{m.title}</h3>
                  <ul className="space-y-2.5">
                    {m.points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-sm leading-relaxed text-white/60">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>

          <Reveal className="mt-16">
            <div className="card p-8 sm:p-10">
              <h2 className="mb-8 text-center font-display text-2xl font-black text-white sm:text-3xl">
                ودول تفاصيل هتحسّ بيها الفرق
              </h2>
              <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {extras.map((e) => (
                  <RevealItem key={e.title}>
                    <div className="flex items-start gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-lime-300">
                        <e.icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-extrabold text-white">{e.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-white/55">{e.desc}</p>
                      </div>
                    </div>
                  </RevealItem>
                ))}
              </RevealGroup>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
