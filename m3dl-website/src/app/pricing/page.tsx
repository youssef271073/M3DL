import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus, ArrowLeft, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { FAQ } from "@/components/FAQ";
import { Reveal } from "@/components/Reveal";
import { DownloadAppButton } from "@/components/DownloadAppButton";

export const metadata: Metadata = {
  title: "الأسعار",
  description: "أسعار معضل للمتدربين والكباتن والجيمات، مع توضيح مدد الباقات وطريقة احتساب الاشتراكات والخطط.",
};

type Plan = {
  name: string;
  price: string;
  period: string;
  desc: string;
  cta: string;
  /** "download" يفتح تحميل التطبيق — "contact" يفتح صفحة التواصل */
  kind: "download" | "contact";
  featured?: boolean;
  features: string[];
};

/* -------------------- للمتدربين (ترتيب تصاعدي) -------------------- */
const traineePlans: Plan[] = [
  {
    name: "المتدرب — استخدام مستقل",
    price: "100 جنيه",
    period: "شهريًا",
    desc: "للمتدرب غير التابع لجيم أو كابتن على المنصة، لإعداد خطته بنفسه.",
    cta: "حمّل التطبيق",
    kind: "download",
    features: [
      "استخدام مستقل للمتدرب",
      "إعداد الدايت والتمرين بنفسه",
      "لا تشمل متابعة من كابتن",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
  {
    name: "باقة الدايت والتمرين",
    price: "750 جنيهًا",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين من كابتن موثوق، من دون متابعة.",
    cta: "تواصل معنا",
    kind: "contact",
    features: [
      "إعداد خطة الدايت والتمرين",
      "اختيار كابتن من التطبيق أو ترشيح كابتن حسب طلباتك",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
  {
    name: "باقة المتابعة الشهرية",
    price: "3,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين مع متابعة في نهاية كل شهر.",
    cta: "تواصل معنا",
    kind: "contact",
    features: [
      "مراجعة المشكلات والتقدم نهاية كل شهر",
      "تعديل الخطة عند الحاجة",
      "استشارات مجانية من الكابتن",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
  {
    name: "باقة المتابعة الأسبوعية",
    price: "6,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين مع متابعة أسبوعية من الكابتن.",
    cta: "تواصل معنا",
    kind: "contact",
    features: [
      "متابعة أسبوعية وتعديل الخطة عند الحاجة",
      "استشارات مجانية من الكابتن",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
  {
    name: "باقة الهرمونات والمنشطات",
    price: "4,000 جنيه",
    period: "شهريًا",
    desc: "متابعة متخصصة مع كابتن الهرمونات والمنشطات ودعم من دكاترة موثوقين.",
    cta: "تواصل معنا",
    kind: "contact",
    featured: true,
    features: [
      "كابتن متخصص في الهرمونات والمنشطات",
      "دعم من دكاترة موثوقين",
      "خطة دايت وتمرين مخصصة لحالتك",
      "متابعة شهرية وتعديل الخطة عند الحاجة",
      "استشارات مجانية ضمن الباقة",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
];

/* -------------------- للكباتن -------------------- */
const coachPlans: Plan[] = [
  {
    name: "الكابتن المستقل",
    price: "أول 3 متدربيين مجانًا",
    period: "ثم 50 جنيهًا شهريًا لكل متدرب",
    desc: "للكابتن الذي يدير متدربيه بشكل مستقل عن أي جيم.",
    cta: "حمّل التطبيق",
    kind: "download",
    features: [
      "أول 3 متدربيين مجانًا",
      "50 جنيهًا شهريًا لكل متدرب إضافي",
      "الكابتن التابع لجيم يستخدم النظام مجانًا",
      "لوحة متابعة وتقييمات المتدربين",
    ],
  },
  {
    name: "الكابتن المتطوع",
    price: "70% للكابتن",
    period: "من سعر الاشتراك",
    desc: "نموذج يتقاسم فيه الكابتن ومعضل عوائد الاشتراك: 70% للكابتن و30% لمعضل.",
    cta: "تواصل معنا",
    kind: "contact",
    features: [
      "حصة الكابتن: 70% من سعر الاشتراك",
      "حصة معضل: 30% من سعر الاشتراك",
      "بدون رسوم شهرية ثابتة",
    ],
  },
];

/* -------------------- للجيمات -------------------- */
const gymPlans: Plan[] = [
  {
    name: "الجيم",
    price: "أول 200 متدرب مجانًا",
    period: "ثم رسوم شهرية على كل متدرب إضافي",
    desc: "تُحتسب الرسوم على المتدربيين الإضافيين بعد أول 200 متدرب، حسب عدد فروع الجيم.",
    cta: "تواصل معنا",
    kind: "contact",
    features: [
      "فرع واحد: 20 جنيهًا شهريًا لكل متدرب بعد أول 200 (مثال: 5 متدربيين إضافيين = 100 جنيه)",
      "فرعان: 15 جنيهًا شهريًا لكل متدرب بعد أول 200",
      "3 فروع: 10 جنيهات شهريًا لكل متدرب بعد أول 200",
      "4 كباتن مجانًا لكل فرع",
      "كل كابتن إضافي: 300 جنيه شهريًا لكل فرع",
    ],
  },
];

/* ---------- مقارنة وظيفية لباقات المتدربين (حقائق الباقة نفسها) ---------- */
const comparison = {
  rows: [
    { label: "مدة الباقة", values: ["شهريًا", "3 أشهر", "3 أشهر", "3 أشهر", "شهريًا"] },
    { label: "خطة الدايت والتمرين", values: ["إعداد ذاتي", "من كابتن", "من كابتن", "من كابتن", "مخصصة لحالتك"] },
    { label: "متابعة الكابتن", values: ["بدون متابعة", "بدون متابعة", "نهاية كل شهر", "أسبوعيًا", "شهرية"] },
    { label: "تعديل الخطة عند الحاجة", values: [false, false, true, true, true] },
    { label: "استشارات مجانية من الكابتن", values: [false, false, true, true, true] },
    { label: "دعم من دكاترة موثوقين", values: [false, false, false, false, true] },
    { label: "خصومات المكملات والملابس", values: [true, true, true, true, true] },
  ],
  headers: ["100 جنيه", "750 جنيهًا", "3,000 جنيه", "6,000 جنيه", "4,000 جنيه"],
};

function Cell({ v }: { v: string | boolean }) {
  if (typeof v === "string") return <span className="text-xs font-bold text-white/70">{v}</span>;
  return v ? (
    <span className="mx-auto flex h-5 w-5 items-center justify-center rounded-full bg-lime-400/15 text-lime-300">
      <Check className="h-3 w-3" />
    </span>
  ) : (
    <span className="mx-auto flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.05] text-white/55">
      <Minus className="h-3 w-3" />
    </span>
  );
}

function PlanCard({ p }: { p: Plan }) {
  return (
    <div
      className={`card relative flex h-full flex-col p-8 ${
        p.featured
          ? "card-topline border-violet-400/40 lg:-translate-y-4 lg:shadow-[0_40px_100px_-30px_rgba(124,58,237,0.55)]"
          : "card-hover"
      }`}
    >
      <h3 className="font-display text-xl font-black text-white">{p.name}</h3>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className="font-display text-2xl font-black text-white">{p.price}</span>
        <span className="text-sm font-bold text-white/55">{p.period}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-white/55">{p.desc}</p>

      <ul className="my-7 space-y-3 border-t border-white/[0.06] pt-7">
        {p.features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-white/70">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-lime-300">
              <Check className="h-3 w-3" />
            </span>
            {f}
          </li>
        ))}
      </ul>

      {p.kind === "download" ? (
        <div className="mt-auto">
          <DownloadAppButton label={p.cta} className="btn btn-lime w-full" />
        </div>
      ) : (
        <Link
          href="/contact"
          className={`btn mt-auto w-full ${p.featured ? "btn-lime" : "btn-ghost"}`}
        >
          {p.cta}
          <ArrowLeft className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

const pricingFaq = [
  {
    question: "كيف تُحسب رسوم الجيم؟",
    answer:
      "أول 200 متدرب مجانًا. تُحسب الرسوم شهريًا على كل متدرب إضافي فقط: 20 جنيهًا للفرع الواحد، و15 جنيهًا لكل متدرب عند وجود فرعين، و10 جنيهات لكل متدرب عند وجود 3 فروع.",
  },
  {
    question: "كم كابتنًا يحصل عليه الجيم دون رسوم؟",
    answer: "أربعة كباتن مجانًا لكل فرع. وكل كابتن إضافي يُحتسب بـ300 جنيه شهريًا لكل فرع.",
  },
  {
    question: "ما الفرق بين الكابتن التابع للجيم والكابتن المستقل؟",
    answer:
      "الكابتن التابع لجيم يستخدم النظام مجانًا ضمن حساب الجيم. أما الكابتن المستقل، فأول 3 متدربيين لديه مجانًا، ثم 50 جنيهًا شهريًا لكل متدرب إضافي.",
  },
  {
    question: "كيف تعمل نسبة الكابتن المتطوع؟",
    answer: "في نموذج الكابتن المتطوع، يحصل الكابتن على 70% من سعر الاشتراك ويحصل معضل على 30%.",
  },
  {
    question: "ماذا تشمل باقات المتدربين وكم مدتها؟",
    answer:
      "باقات المتدربين الخمس: استخدام مستقل بـ100 جنيه شهريًا (بدون متابعة)، دايت وتمرين بـ750 جنيهًا لمدة 3 أشهر (بدون متابعة)، متابعة شهرية بـ3,000 جنيه لمدة 3 أشهر، متابعة أسبوعية بـ6,000 جنيه لمدة 3 أشهر، وباقة الهرمونات والمنشطات بـ4,000 جنيه شهريًا مع كابتن متخصص ودعم من دكاترة موثوقين. الاستشارات المجانية والخصومات على المكملات والملابس ضمن باقات المتابعة الثلاث.",
  },
  {
    question: "ما هي باقة الهرمونات والمنشطات وكم سعرها؟",
    answer:
      "باقة بـ4,000 جنيه شهريًا تمنحك متابعة مع كابتن متخصص في الهرمونات والمنشطات، مع دعم من دكاترة موثوقين، خطة دايت وتمرين مخصصة، ومتابعة شهرية بتعديل الخطة عند الحاجة.",
  },
  {
    question: "هل في رسوم تفعيل أو تجديد مخفية؟",
    answer:
      "لا. كل الأسعار والمدد موضّحة قبل الدفع، وأي تعديل على الباقة أو تجديدها يظهر لك قبل تنفيذه. تواصل معنا أو مع جيمك لمعرفة تفاصيل الاشتراك.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="الأسعار"
        title="خطط بسيطة"
        highlight="من غير تعقيد"
        subtitle="أسعار واضحة للمتدربين والكباتن والجيمات، مع مدة كل باقة موضّحة قبل الدفع."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* ---------- للمتدربين ---------- */}
          <Reveal className="mb-10 text-center">
            <span className="eyebrow mb-5">للمتدربين</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              باقات <span className="text-gradient">المتدربين</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              من الاستخدام المستقل للمتابعة الأسبوعية — مرتبة من الأقل إلى الأعلى، ومدة كل باقة موضّحة.
            </p>
          </Reveal>
          <div className="grid items-stretch gap-6 md:grid-cols-2 xl:grid-cols-3">
            {traineePlans.map((p) => (
              <PlanCard key={p.name} p={p} />
            ))}
          </div>

          {/* ---------- مقارنة الباقات ---------- */}
          <Reveal className="mt-14">
            <div className="card p-6 sm:p-8">
              <h2 className="mb-6 text-center font-display text-2xl font-black text-white sm:text-3xl">
                قارن <span className="text-gradient">قبل ما تختار</span>
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-right">
                  <thead>
                    <tr>
                      <th className="w-56 border-b border-white/10 pb-3 text-xs font-bold text-white/55">
                        الباقة
                      </th>
                      {comparison.headers.map((h, i) => (
                        <th
                          key={h}
                          className={`border-b border-white/10 pb-3 text-center font-display text-sm font-black ${
                            i === 4 ? "text-violet-300" : "text-white"
                          }`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.rows.map((r) => (
                      <tr key={r.label} className="border-b border-white/[0.06]">
                        <th scope="row" className="py-3.5 text-xs font-bold text-white/70">
                          {r.label}
                        </th>
                        {r.values.map((v, i) => (
                          <td key={i} className="py-3.5 text-center">
                            <Cell v={v} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-5 text-center text-xs text-white/55">
                الأسعار بالجنيه المصري — باقة الهرمونات والمنشطات تُدفع شهريًا، وباقي الباقات المدفوعة لمدة 3 أشهر.
              </p>
            </div>
          </Reveal>

          {/* ---------- للكباتن ---------- */}
          <Reveal className="mt-16 mb-10 text-center">
            <span className="eyebrow mb-5">للكباتن</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              أسعار <span className="text-gradient">الكباتن</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              الكابتن التابع لجيم يستخدم النظام مجانًا — والمستقل يبدأ مجانًا مع أول 3 متدربيين.
            </p>
          </Reveal>
          <div className="grid items-stretch gap-6 md:grid-cols-2">
            {coachPlans.map((p) => (
              <PlanCard key={p.name} p={p} />
            ))}
          </div>

          {/* ---------- للجيمات ---------- */}
          <Reveal className="mt-16 mb-10 text-center">
            <span className="eyebrow mb-5">للجيمات</span>
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              تسعير <span className="text-gradient">الجيم</span>
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/55">
              أول 200 متدرب مجانًا — وبعدها رسوم شهرية واضحة على كل متدرب إضافي حسب عدد فروعك.
            </p>
          </Reveal>
          <div className="mx-auto max-w-xl">
            {gymPlans.map((p) => (
              <PlanCard key={p.name} p={p} />
            ))}
          </div>

          <Reveal className="mt-8 text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2.5 text-sm text-white/55">
              <Sparkles className="h-4 w-4 text-lime-300" />
              خصومات خاصة على المكملات والملابس لمتدربي الجيم — تواصل معنا لمعرفة العروض المتاحة
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mb-12 text-center">
            <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
              أسئلة <span className="text-gradient">الأسعار</span>
            </h2>
          </Reveal>
          <Reveal>
            <FAQ items={pricingFaq} />
          </Reveal>
        </div>
      </section>
    </>
  );
}
