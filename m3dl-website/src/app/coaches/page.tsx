import type { Metadata } from "next";
import Link from "next/link";
import { LayoutDashboard, ClipboardList, BellRing, MessageCircle, Star, Users2, Check, ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DownloadAppButton } from "@/components/DownloadAppButton";
import { CoachDashboardMock } from "@/components/CoachDashboardMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للكباتن",
  description: "معضل للكباتن — أدوات لمتابعة المتدربين والخطط والتواصل والتقارير.",
};

const benefits = [
  {
    icon: LayoutDashboard,
    title: "لوحة تجمع متدربيك",
    desc: "كل متدرب ووضعه: التزامه، وزنه، ووجباته الناقصة — في شاشة واحدة بدون فوضى.",
  },
  {
    icon: ClipboardList,
    title: "خطط بتتبّع مع التنفيذ",
    desc: "أرسل خطط الوجبات والتمارين، وتابع تسجيل المتدربين لها.",
  },
  {
    icon: BellRing,
    title: "تابع التزام المتدربين",
    desc: "راجع تسجيل الوجبات وتابع المتدربين الذين يحتاجون إلى تواصل.",
  },
  {
    icon: MessageCircle,
    title: "خط ساخن مع الجميع",
    desc: "محادثات خاصة مع كل متدرب — أسرع من الواتساب وأرتب بكتير.",
  },
  {
    icon: Star,
    title: "تقييمات تبني سمعتك",
    desc: "متدربيك يقيّموك بعد كل باقة — والتقييمات بتعزّز ثقة المتدربين الجداد فيك.",
  },
  {
    icon: Users2,
    title: "نظّم متابعة متدربيك",
    desc: "تابع بيانات المتدربين وخططهم من لوحة واحدة.",
  },
];

const coachPlans = [
  {
    name: "الكابتن المستقل",
    price: "أول 3 متدربيين مجانًا",
    period: "ثم 50 جنيهًا شهريًا لكل متدرب",
    desc: "للكابتن الذي يدير متدربيه بشكل مستقل عن أي جيم.",
    features: [
      "أول 3 متدربيين مجانًا",
      "50 جنيهًا شهريًا لكل متدرب إضافي",
      "الكابتن التابع لجيم يستخدم النظام مجانًا",
      "لوحة متابعة وتقييمات المتدربين",
    ],
    featured: true,
  },
  {
    name: "الكابتن المتطوع",
    price: "70% للكابتن",
    period: "من سعر الاشتراك",
    desc: "نموذج يتقاسم فيه الكابتن ومعضل عوائد الاشتراك.",
    features: [
      "حصة الكابتن: 70% من سعر الاشتراك",
      "حصة معضل: 30% من سعر الاشتراك",
      "بدون رسوم شهرية ثابتة",
    ],
    featured: false,
  },
  {
    name: "الكابتن التابع لجيم",
    price: "مجانًا",
    period: "ضمن حساب الجيم",
    desc: "كل مزايا المنصة على حساب الجيم الذي تعمل فيه.",
    features: [
      "استخدام النظام مجانًا",
      "خطة وجبات ومحادثات مع متدربيك",
      "تقييمات تبني سمعتك",
    ],
    featured: false,
  },
];

export default function CoachesPage() {
  return (
    <>
      <PageHeader
        eyebrow="للكباتن"
        title="كابتن بمعنى الكلمة —"
        highlight="والنظام شايلك"
        subtitle="نظّم خطط التدريب والتغذية وتواصل مع متدربيك من مكان واحد."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map((b) => (
              <RevealItem key={b.title}>
                <div className="card card-hover card-sheen h-full p-7">
                  <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400/25 to-blue-500/15 text-violet-300">
                    <b.icon className="h-5 w-5" />
                  </span>
                  <h2 className="mb-2 font-display text-lg font-extrabold text-white">{b.title}</h2>
                  <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>

          <Reveal className="mt-16">
            <CoachDashboardMock />
          </Reveal>

          <Reveal className="mt-16 mb-10 text-center">
            <span className="eyebrow mb-5">التسعير</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              أسعار <span className="text-gradient">الكباتن</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              الكابتن التابع لجيم يستخدم النظام مجانًا — والمستقل يبدأ مجانًا مع أول 3 متدربيين.
            </p>
          </Reveal>
          <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {coachPlans.map((p) => (
              <RevealItem key={p.name}>
                <div
                  className={`card h-full p-7 ${
                    p.featured ? "card-topline border-violet-400/40" : "card-hover"
                  }`}
                >
                  <h3 className="font-display text-lg font-black text-white">{p.name}</h3>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-display text-2xl font-black text-white">{p.price}</span>
                    <span className="text-xs font-bold text-white/55">{p.period}</span>
                  </div>
                  <p className="mt-2 text-sm text-white/55">{p.desc}</p>
                  <ul className="mt-5 space-y-2.5 border-t border-white/[0.06] pt-5">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-sm text-white/70">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-lime-300">
                          <Check className="h-3 w-3" />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
          <Reveal className="mt-8 text-center">
            <Link href="/pricing" className="btn btn-ghost">
              شوف كل الأسعار والتفاصيل
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Reveal>

          <Reveal className="mt-16">
            <div className="card p-10 text-center sm:p-14">
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                متدربيك يستاهلون
                <br />
                <span className="text-gradient-strong">كابتن منظم ومتواصل.</span>
              </h2>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <DownloadAppButton label="حمّل التطبيق" />
                <Link href="/features" className="btn btn-ghost">
                  شوف كل المميزات
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
