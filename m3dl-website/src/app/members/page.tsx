import type { Metadata } from "next";
import Link from "next/link";
import { UtensilsCrossed, TrendingUp, MessageCircleHeart, Flame, Target, ShoppingBag, Check, ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DownloadAppButton } from "@/components/DownloadAppButton";
import { PhoneMock } from "@/components/PhoneMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للمتدربين",
  description: "معضل للمتدربين — خطة وجبات، فحص يومي، متابعة وزن، محادثة مع كابتنك، ومتجر إلكتروني.",
};

const memberPlans = [
  {
    name: "المتدرب — استخدام مستقل",
    price: "100 جنيه",
    period: "شهريًا",
    desc: "إعداد خطتك بنفسك بدون متابعة.",
    features: ["استخدام مستقل", "إعداد الدايت والتمرين بنفسه", "خصومات على المكملات والملابس"],
    featured: false,
  },
  {
    name: "باقة الدايت والتمرين",
    price: "750 جنيهًا",
    period: "لمدة 3 أشهر",
    desc: "خطة من كابتن موثوق بدون متابعة.",
    features: ["خطة دايت وتمرين", "اختيار أو ترشيح كابتن", "خصومات على المكملات والملابس"],
    featured: false,
  },
  {
    name: "باقة المتابعة الشهرية",
    price: "3,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "متابعة وتعديل نهاية كل شهر.",
    features: ["مراجعة نهاية كل شهر", "تعديل الخطة عند الحاجة", "استشارات مجانية"],
    featured: false,
  },
  {
    name: "باقة المتابعة الأسبوعية",
    price: "6,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "متابعة أسبوعية وتعديل مستمر.",
    features: ["متابعة أسبوعية", "تعديل الخطة عند الحاجة", "استشارات مجانية"],
    featured: false,
  },
  {
    name: "باقة الهرمونات والمنشطات",
    price: "4,000 جنيه",
    period: "شهريًا",
    desc: "كابتن متخصص ودعم من دكاترة موثوقين.",
    features: ["كابتن متخصص في الهرمونات والمنشطات", "دعم من دكاترة موثوقين", "خطة مخصصة لحالتك", "متابعة شهرية"],
    featured: true,
  },
];

const benefits = [
  {
    icon: UtensilsCrossed,
    title: "خطة وجبات تمشي مع يومك",
    desc: "كابتنك يبعتلك خطتك بالتفصيل، وإنت تسجّلها بلمسة — أكلتها، عكيت، ولا سكيب.",
  },
  {
    icon: Flame,
    title: "تابع وجباتك يوميًا",
    desc: "سجّل وجباتك وتابع التزامك بخطتك، وشارك تحديثاتك مع الكابتن.",
  },
  {
    icon: TrendingUp,
    title: "شوف تقدّمك بعينك",
    desc: "سجّل وزنك وقياساتك وصورك، وراجع تغيّرها مع الوقت.",
  },
  {
    icon: MessageCircleHeart,
    title: "كابتنك مسافة رسالة",
    desc: "اسأل كابتنك أو أرسل صورة وجبتك واطلب تعديل خطتك من خلال المحادثة.",
  },
  {
    icon: Target,
    title: "هدفك قدامك دائمًا",
    desc: "هدف الوزن أو الكتلة العضلية مثبّت قدامك — مع سلاسل التزام تحفّزك.",
  },
  {
    icon: ShoppingBag,
    title: "مكملاتك بخطوة واحدة",
    desc: "تصفّح المنتجات المتاحة في المتجر وتعرّف على خيارات الطلب والتوصيل.",
  },
];

export default function MembersPage() {
  return (
    <>
      <PageHeader
        eyebrow="للمتدربين"
        title="جسدك هدف — ومعضل"
        highlight="مساعدك اليومي"
        subtitle="تابع خطتك ووجباتك وتقدّمك، وتواصل مع كابتنك من مكان واحد."
      />

      <section className="section pt-0">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:px-8">
          <Reveal className="order-2 flex justify-center lg:order-1">
            <PhoneMock />
          </Reveal>

          <RevealGroup className="order-1 grid gap-5 sm:grid-cols-2 lg:order-2">
            {benefits.map((b) => (
              <RevealItem key={b.title}>
                <div className="card card-hover h-full p-6">
                  <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-lime-300/25 to-emerald-500/10 text-lime-300">
                    <b.icon className="h-5 w-5" />
                  </span>
                  <h2 className="mb-2 font-display text-lg font-extrabold text-white">{b.title}</h2>
                  <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-10 text-center">
            <span className="eyebrow mb-5">الأسعار</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              باقات <span className="text-gradient">المتدربين</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              اختر الباقة المناسبة لأهدافك — وكل الأسعار بالجنيه المصري وموضّحة قبل الدفع.
            </p>
          </Reveal>
          <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {memberPlans.map((p) => (
              <RevealItem key={p.name}>
                <div
                  className={`card h-full p-7 ${
                    p.featured
                      ? "card-topline border-violet-400/40"
                      : "card-hover"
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
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <Reveal>
            <div className="card p-10 sm:p-14">
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                حلم الصورة اللي في دماغك
                <br />
                <span className="text-gradient-strong">محتاج نظام — لا أكثر.</span>
              </h2>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <DownloadAppButton label="حمّل التطبيق" />
                <Link href="/coaches" className="btn btn-ghost">
                  اعرف أكتر عن الكباتن
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
