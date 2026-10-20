import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Users,
  Dumbbell,
  CalendarCheck2,
  UtensilsCrossed,
  ShoppingBag,
  MessageCircleHeart,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Quote,
  Rocket,
  CreditCard,
  Headphones,
} from "lucide-react";
import { Hero } from "@/components/Hero";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { FAQ } from "@/components/FAQ";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

const marqueeWords = [
  "اشتراكات وتجديدات",
  "خطط وجبات ذكية",
  "فحص يومي للالتزام",
  "متجر وتوصيل",
  "دردشة فورية",
  "تقارير وإحصائيات",
  "دفع إلكتروني",
  "تجميد واشتباكات",
  "متعدد الفروع",
];

const audiences = [
  {
    icon: Dumbbell,
    title: "للمتدرب",
    accent: "190, 242, 100",
    accentClass: "accent-lime",
    gradient:
      "linear-gradient(165deg, rgba(190, 242, 100, 0.13) 0%, rgba(16, 185, 129, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    iconColor: "text-lime-300",
    href: "/members",
    points: [
      "خطة وجبات مخصصة من كابتنك",
      "فحص يومي: أكلتها، عكيت، ولا سكيب",
      "متابعة الوزن والقياسات لحظة بلحظة",
      "محادثة مباشرة مع كابتنك",
    ],
  },
  {
    icon: Users,
    title: "للكابتن",
    accent: "167, 139, 250",
    accentClass: "accent-violet",
    gradient:
      "linear-gradient(165deg, rgba(167, 139, 250, 0.15) 0%, rgba(59, 130, 246, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    iconColor: "text-violet-300",
    href: "/coaches",
    points: [
      "لوحة لكل متدربيك وأدائهم",
      "خطط وجبات وجداول تمارين",
      "تنبيهات فورية عند الغش أو التأخر",
      "تقييمات ومراجعات موثوقة",
    ],
  },
  {
    icon: Building2,
    title: "لمالك الجيم",
    accent: "34, 211, 238",
    accentClass: "accent-cyan",
    gradient:
      "linear-gradient(165deg, rgba(34, 211, 238, 0.13) 0%, rgba(59, 130, 246, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    iconColor: "text-cyan-300",
    href: "/owners",
    points: [
      "اشتراكات وتجديدات أوتوماتيك",
      "إيرادات وتكلفة بأرقام واضحة",
      "إدارة الكباتن والفروع من مكان واحد",
      "المتجر مع مناطق توصيل وخصومات",
    ],
  },
];

const features = [
  {
    icon: CalendarCheck2,
    title: "اشتراكات ذكية",
    desc: "تجديدات وتذكيرات وتجميد — بدون دفتر ولا حسابات ورقية.",
    span: "lg:col-span-1",
  },
  {
    icon: UtensilsCrossed,
    title: "فحص الوجبات اليومي",
    desc: "المتدرب يسجّل وجبته بلمسة، والكابتن ياخد تنبيه فوري بأي غش أو تأخّر.",
    span: "lg:col-span-2",
    highlight: true,
  },
  {
    icon: ShoppingBag,
    title: "المتجر",
    desc: "مكملات ومنتجات بخصومات وكوبونات — مع مناطق توصيل وتتبّع للطلبات.",
    span: "lg:col-span-1",
  },
  {
    icon: MessageCircleHeart,
    title: "دردشة فورية",
    desc: "خطوة مباشرة بين المتدرب والكابتن — أسئلة، صور، وتحفيز على مدار اليوم.",
    span: "lg:col-span-1",
  },
  {
    icon: BarChart3,
    title: "تقارير بتفهمها",
    desc: "إيرادات، التزام، نمو — رسوم واضحة من غير ما تكون محلل بيانات.",
    span: "lg:col-span-2",
  },
];

const steps = [
  {
    icon: Rocket,
    title: "سجّل جيمك في دقائق",
    desc: "بيانات الجيم، الباقات، والكباتن — الإعداد بسيط وبنمشي معك خطوة بخطوة.",
  },
  {
    icon: CreditCard,
    title: "المتدربين ينضموا برابط",
    desc: "كل متدرب يختار باقته، يدفع إلكتروني، ويبدأ خطة كابتنه فوراً.",
  },
  {
    icon: Headphones,
    title: "وسيب معضل يشتغل",
    desc: "تجديدات، فحص وجبات، متجر، وتقارير — وأنت مركز في التمرين بس.",
  },
];

const testimonials = [
  {
    name: "كابتن مصطفى ر.",
    role: "كابتن لياقة — القاهرة",
    text: "قبل معضل كنت بلقط التزام متدربي من الاستوري. دلوقتي كل وجبة متسجّلة — واللي غش بيتكشف بنفسه 🔥",
    avatar: "م",
  },
  {
    name: "أ. خالد س.",
    role: "مالك جيم — الإسكندرية",
    text: "التجديدات بقت أوتوماتيك والإيراد واضح قدام كل يوم. أول مرة أحس إني فاهم جيمي وإرقامه بجد.",
    avatar: "خ",
  },
  {
    name: "محمود ع.",
    role: "متدرب — 2 سنة خبرة",
    text: "فحص الوجبات غيّر حياتي. الكابتن واخد باله لحظة ما أقول «عكيت» — والنتيجة 10 كيلو نزول.",
    avatar: "م",
  },
];

const homeFaq = [
  {
    question: "إيه هو معضل بالظبط؟",
    answer:
      "معضل (M3DL) منصة إدارة جيم متكاملة بتربط المتدرب والكابتن ومالك الجيم في نظام واحد: اشتراكات، خطط وجبات ومتابعة يومية، متجر وتوصيل، دردشة، وتقارير — كل ده في تطبيق واحد.",
  },
  {
    question: "فيه خطة مجانية؟",
    answer:
      "أكيد. المتدربين يبدأوا مجاناً، والكباتن يقدروا ينطلقوا بمتابعة متدربيهم، وجيمات الفروع الواحدة تبدأ من غير أي تكلفة.",
  },
  {
    question: "إزاي الدفع بيشتغل؟",
    answer:
      "الاشتراكات تتجدد إلكترونياً، والدفع بيدعم المحافظ الرقمية زي فودافون كاش وانستاباي — مع تأكيد تلقائي للعمليات.",
  },
  {
    question: "هل معضل بيدعم أكتر من فرع؟",
    answer:
      "نعم، معضل بيدعم الفروع المتعددة مع تقارير مركزية لكل فرع، وصلاحيات مخصصة للكباتن والمديرين.",
  },
  {
    question: "هل بياناتي في أمان؟",
    answer:
      "بياناتك مخزّنة على بنية سحابية مؤمّنة (Supabase) مع صلاحيات دقيقة لكل دور، ونسخ احتياطي منتظم.",
  },
];

export default function Home() {
  return (
    <>
      <Hero />

      {/* Marquee */}
      <section className="border-y border-white/[0.06] bg-[#070b13]/60 py-5">
        <div className="marquee-mask overflow-hidden">
          <div className="marquee-track gap-10">
            {[...marqueeWords, ...marqueeWords].map((w, i) => (
              <span
                key={i}
                className="flex shrink-0 items-center gap-10 whitespace-nowrap font-display text-lg font-extrabold text-white/25"
              >
                {w}
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400/60" />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="section">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealGroup className="grid grid-cols-2 gap-8 text-center md:grid-cols-4">
            {[
              { end: 0, suffix: "", label: "جيم شريك" },
              { end: 0, suffix: "", label: "متدرب نشط" },
              { end: 0, suffix: "", label: "كابتن" },
              { end: 0, suffix: "", label: "رضا المستخدمين" },
            ].map((s) => (
              <RevealItem key={s.label}>
                <AnimatedCounter end={s.end} suffix={s.suffix} />
                <p className="mt-2 text-sm font-bold text-white/45">{s.label}</p>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* Audiences */}
      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-14 text-center">
            <span className="eyebrow mb-5">
              <Users className="h-4 w-4" /> ثلاث بوابات — نظام واحد
            </span>
            <h2 className="font-display text-3xl font-black text-white sm:text-5xl">
              كل واحد في الجيم ليه <span className="text-gradient">مكانه الخاص</span>
            </h2>
          </Reveal>

          <RevealGroup className="grid gap-6 md:grid-cols-3">
            {audiences.map((a) => (
              <RevealItem key={a.title}>
                <Link
                  href={a.href}
                  className={`card card-hover card-sheen group flex h-full flex-col p-8 ${a.accentClass}`}
                  style={{ background: a.gradient }}
                >
                  <span
                    className="pointer-events-none absolute inset-x-7 top-0 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, rgba(${a.accent}, 0.55), transparent)` }}
                  />
                  <span
                    className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl border"
                    style={{ background: `rgba(${a.accent}, 0.10)`, borderColor: `rgba(${a.accent}, 0.28)` }}
                  >
                    <a.icon className={`h-7 w-7 ${a.iconColor}`} />
                  </span>
                  <h3 className="mb-4 font-display text-2xl font-black text-white">{a.title}</h3>
                  <ul className="mb-6 space-y-2.5">
                    {a.points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-sm leading-relaxed text-white/65">
                        <ShieldCheck
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: `rgba(${a.accent}, 0.65)` }}
                        />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-auto inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-white/80 transition-all group-hover:gap-3 group-hover:text-white">
                    اكتشف التفاصيل
                    <ArrowLeft className="h-4 w-4" />
                  </span>
                </Link>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* Bento features */}
      <section className="section relative overflow-hidden">
        <div className="orb orb-cyan" style={{ width: 420, height: 420, top: "10%", left: -180 }} />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-14 text-center">
            <span className="eyebrow mb-5">
              <Sparkles className="h-4 w-4 text-cyan-300" /> المميزات
            </span>
            <h2 className="font-display text-3xl font-black text-white sm:text-5xl">
              أدوات تحسّسك إنك <span className="text-gradient">بتملك الجيم</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-white/60">
              كل ميزة اتصمّمت عشان تحل مشكلة حقيقية — من فحص الوجبة لحد تقرير الإيرادات.
            </p>
          </Reveal>

          <RevealGroup className="grid gap-5 lg:grid-cols-3">
            {features.map((f) => (
              <RevealItem key={f.title} className={f.span}>
                <div
                  className={`card card-hover card-sheen h-full p-7 ${
                    f.highlight ? "card-topline lg:pt-9" : ""
                  }`}
                >
                  <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-blue-500/15 text-violet-300">
                    <f.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mb-2.5 font-display text-xl font-extrabold text-white">{f.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{f.desc}</p>
                  {f.highlight && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {["أكلتها", "عكيت", "سكيب"].map((t, i) => (
                        <span
                          key={t}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                            i === 0
                              ? "bg-lime-400/15 text-lime-300"
                              : i === 1
                                ? "bg-rose-400/15 text-rose-300"
                                : "bg-white/[0.06] text-white/50"
                          }`}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </RevealItem>
            ))}
          </RevealGroup>

          <Reveal className="mt-10 text-center">
            <Link href="/features" className="btn btn-ghost">
              شوف كل المميزات
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Steps */}
      <section className="section">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-14 text-center">
            <span className="eyebrow mb-5">
              <Rocket className="h-4 w-4" /> البداية
            </span>
            <h2 className="font-display text-3xl font-black text-white sm:text-5xl">
              ثلاث خطوات <span className="text-gradient">وأنت شغّال</span>
            </h2>
          </Reveal>

          <RevealGroup className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <RevealItem key={s.title}>
                <div className="card relative h-full p-8">
                  <span className="absolute left-6 top-5 font-display text-6xl font-black text-white/[0.05]">
                    {i + 1}
                  </span>
                  <span className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-blue-600 text-white shadow-lg shadow-blue-900/40">
                    <s.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mb-2.5 font-display text-xl font-extrabold text-white">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{s.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section relative overflow-hidden bg-[#070b13]/50">
        <div className="orb orb-violet" style={{ width: 380, height: 380, bottom: -140, right: -100 }} />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-14 text-center">
            <span className="eyebrow mb-5">
              <Quote className="h-4 w-4" /> آراء المستخدمين
            </span>
            <h2 className="font-display text-3xl font-black text-white sm:text-5xl">
              ناس زيك <span className="text-gradient">غيّروا شغلهم</span>
            </h2>
          </Reveal>

          <RevealGroup className="grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <RevealItem key={t.name}>
                <figure className="card card-hover flex h-full flex-col p-7">
                  <Quote className="mb-4 h-7 w-7 text-violet-400/60" />
                  <blockquote className="mb-6 flex-1 text-[0.95rem] leading-relaxed text-white/70">
                    «{t.text}»
                  </blockquote>
                  <figcaption className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 font-display font-black text-white">
                      {t.avatar}
                    </span>
                    <div>
                      <p className="font-display text-sm font-extrabold text-white">{t.name}</p>
                      <p className="text-xs text-white/45">{t.role}</p>
                    </div>
                  </figcaption>
                </figure>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="section scroll-mt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-12 text-center">
            <span className="eyebrow mb-5">الأسئلة الشائعة</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-5xl">
              أسئلة <span className="text-gradient">متكررة</span>
            </h2>
          </Reveal>
          <Reveal>
            <FAQ items={homeFaq} />
          </Reveal>
        </div>
      </section>

      {/* Final CTA */}
      <section className="section pb-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="card relative overflow-hidden px-8 py-14 text-center sm:px-16">
              <div className="orb orb-violet" style={{ width: 360, height: 360, top: -160, right: -80 }} />
              <div className="orb orb-cyan" style={{ width: 320, height: 320, bottom: -160, left: -60 }} />
              <div className="relative">
                <h2 className="font-display text-3xl font-black leading-snug text-white sm:text-5xl">
                  جاهز تطوّر جيمك
                  <br />
                  <span className="text-gradient-strong">لمستوى تاني؟</span>
                </h2>
                <p className="mx-auto mt-5 max-w-xl text-lg text-white/60">
                  افتح معضل دلوقتي وجرّبه بنفسك — من غير أي التزام. الجيم هيشكرك.
                </p>
                <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
                  <a href="https://m3dl.vercel.app/portal.html" className="btn btn-lime">
                    ابدأ مجاناً الآن
                    <ArrowLeft className="h-5 w-5" />
                  </a>
                  <Link href="/contact" className="btn btn-ghost">
                    كلّمنا
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
