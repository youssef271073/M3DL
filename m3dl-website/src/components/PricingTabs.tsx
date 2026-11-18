"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Minus, ArrowLeft, Dumbbell, Users, Building2 } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { DownloadAppButton } from "@/components/DownloadAppButton";

/**
 * ناف بار التبويبات فوق أقسام الأسعار الثلاثة (متدرب / كابتن / جيم).
 * كل لوح تعرض باقات الدور ومقارنته — بنفس الحقائق الموجودة سابقًا،
 * مع إعادة تنظيم بصري فقط. اللوح غير النشط يبقى في الـDOM (hidden)
 * حتى لا يختفي محتوى الصفحة من محركات البحث.
 */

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
      "الرسوم على المتدربيين الإضافيين فقط",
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

/* ---------- مقارنة نموذجي الكابتن (من حقائق الباقتين) ---------- */
const coachComparison = {
  rows: [
    { label: "نموذج التسعير", values: ["لكل متدرب إضافي", "من سعر الاشتراك"] },
    { label: "أول المتدربيين", values: ["أول 3 متدربيين مجانًا", "—"] },
    { label: "المبلغ", values: ["50 جنيهًا شهريًا لكل متدرب", "70% للكابتن و30% لمعضل"] },
  ],
  headers: ["الكابتن المستقل", "الكابتن المتطوع"],
};

/* ---------- جدول رسوم الجيم حسب عدد الفروع ---------- */
const gymFeeRows = [
  { branches: "فرع واحد", fee: "20 جنيهًا" },
  { branches: "فرعان", fee: "15 جنيهًا" },
  { branches: "3 فروع", fee: "10 جنيهات" },
];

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

/* ---------- رأس اللوح (eyebrow + عنوان + وصف) ---------- */
function PanelHeading({
  eyebrow,
  title,
  highlight,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle: string;
}) {
  return (
    <Reveal className="mb-10 text-center">
      <span className="eyebrow mb-5">{eyebrow}</span>
      <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
        {title} <span className="text-gradient">{highlight}</span>
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-white/55">{subtitle}</p>
    </Reveal>
  );
}

/* ---------- جدول المقارنة (عمود الميزات ثابت أثناء السحب على الموبايل) ---------- */
function ComparisonTable({
  headers,
  rows,
  minWidth = "680px",
  highlightIndex,
}: {
  headers: string[];
  rows: { label: string; values: (string | boolean)[] }[];
  minWidth?: string;
  highlightIndex?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table
        className="w-full border-collapse text-right"
        style={{ minWidth }}
      >
        <thead>
          <tr>
            <th className="sticky right-0 z-10 w-44 border-b border-white/10 bg-[#0a0e17] pb-3 pl-3 text-xs font-bold text-white/55">
              الميزة
            </th>
            {headers.map((h, i) => (
              <th
                key={h}
                className={`border-b border-white/10 pb-3 text-center font-display text-sm font-black ${
                  highlightIndex === i ? "text-violet-300" : "text-white"
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-white/[0.06]">
              <th
                scope="row"
                className="sticky right-0 z-10 bg-[#0a0e17] py-3.5 pl-3 text-start text-xs font-bold text-white/70"
              >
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
      <p className="mt-3 text-xs text-white/45 sm:hidden">اسحب الجدول أفقيًا لرؤية كل الباقات ←</p>
    </div>
  );
}

const tabs = [
  { id: "trainees", label: "للمتدربين", icon: Dumbbell, accent: "190, 242, 100", iconClass: "text-lime-300" },
  { id: "coaches", label: "للكباتن", icon: Users, accent: "167, 139, 250", iconClass: "text-violet-300" },
  { id: "gyms", label: "للجيمات", icon: Building2, accent: "34, 211, 238", iconClass: "text-cyan-300" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function PricingTabs() {
  const [active, setActive] = useState<TabId>("trainees");
  const barRef = useRef<HTMLDivElement>(null);

  // لو الناف بار فوق الشاشة بعد تبديل لوح أقصر (أو بعد تقلّب الصفحة)،
  // نعيده إلى أسفل الهيدر مباشرة بدل ما يختفي فوق المستخدم.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    if (rect.top < 71) {
      window.scrollTo({ top: window.scrollY + rect.top - 88, behavior: "smooth" });
    }
  }, [active]);

  return (
    <>
      <div
        ref={barRef}
        className="sticky top-[72px] z-40 -mx-4 mb-10 border-b border-white/[0.06] bg-[#05070d]/90 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      >
        <div
          role="tablist"
          aria-label="اختر فئة الأسعار"
          className="mx-auto flex w-full max-w-lg gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`ptab-${t.id}`}
              aria-controls={`ppanel-${t.id}`}
              aria-selected={active === t.id}
              onClick={() => setActive(t.id)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[13px] font-extrabold transition sm:text-sm ${
                active === t.id ? "text-white" : "text-white/50 hover:bg-white/[0.05] hover:text-white/85"
              }`}
              style={
                active === t.id
                  ? {
                      background: `rgba(${t.accent}, 0.14)`,
                      boxShadow: `inset 0 0 0 1px rgba(${t.accent}, 0.32)`,
                    }
                  : undefined
              }
            >
              <t.icon
                className={`hidden h-4 w-4 sm:block ${active === t.id ? t.iconClass : "text-white/40"}`}
              />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- للمتدربين ---------- */}
      <div
        role="tabpanel"
        id="ppanel-trainees"
        aria-labelledby="ptab-trainees"
        hidden={active !== "trainees"}
        className={active === "trainees" ? "tab-fade" : undefined}
      >
        <PanelHeading
          eyebrow="للمتدربين"
          title="باقات"
          highlight="المتدربين"
          subtitle="من الاستخدام المستقل للمتابعة الأسبوعية — مرتبة من الأقل إلى الأعلى، ومدة كل باقة موضّحة."
        />
        <div className="grid items-stretch gap-6 md:grid-cols-2 xl:grid-cols-3">
          {traineePlans.map((p) => (
            <PlanCard key={p.name} p={p} />
          ))}
        </div>

        <Reveal className="mt-14">
          <div className="card p-6 sm:p-8">
            <h2 className="mb-6 text-center font-display text-2xl font-black text-white sm:text-3xl">
              قارن <span className="text-gradient">قبل ما تختار</span>
            </h2>
            <ComparisonTable
              headers={comparison.headers}
              rows={comparison.rows}
              minWidth="680px"
              highlightIndex={4}
            />
            <p className="mt-5 text-center text-xs text-white/55">
              الأسعار بالجنيه المصري — باقة الهرمونات والمنشطات تُدفع شهريًا، وباقي الباقات المدفوعة لمدة 3 أشهر.
            </p>
          </div>
        </Reveal>
      </div>

      {/* ---------- للكباتن ---------- */}
      <div
        role="tabpanel"
        id="ppanel-coaches"
        aria-labelledby="ptab-coaches"
        hidden={active !== "coaches"}
        className={active === "coaches" ? "tab-fade" : undefined}
      >
        <PanelHeading
          eyebrow="للكباتن"
          title="أسعار"
          highlight="الكباتن"
          subtitle="الكابتن التابع لجيم يستخدم النظام مجانًا — والمستقل يبدأ مجانًا مع أول 3 متدربيين."
        />
        <div className="grid items-stretch gap-6 md:grid-cols-2">
          {coachPlans.map((p) => (
            <PlanCard key={p.name} p={p} />
          ))}
        </div>

        <Reveal className="mt-14">
          <div className="card p-6 sm:p-8">
            <h2 className="mb-6 text-center font-display text-2xl font-black text-white sm:text-3xl">
              قارن <span className="text-gradient">النموذجين</span>
            </h2>
            <ComparisonTable
              headers={coachComparison.headers}
              rows={coachComparison.rows}
              minWidth="560px"
            />
            <p className="mt-5 text-center text-xs text-white/55">
              الكابتن التابع لجيم يستخدم النظام مجانًا ضمن حساب الجيم — والكابتن المتطوع بدون رسوم شهرية ثابتة.
            </p>
          </div>
        </Reveal>
      </div>

      {/* ---------- للجيمات ---------- */}
      <div
        role="tabpanel"
        id="ppanel-gyms"
        aria-labelledby="ptab-gyms"
        hidden={active !== "gyms"}
        className={active === "gyms" ? "tab-fade" : undefined}
      >
        <PanelHeading
          eyebrow="للجيمات"
          title="تسعير"
          highlight="الجيم"
          subtitle="أول 200 متدرب مجانًا — وبعدها رسوم شهرية واضحة على كل متدرب إضافي حسب عدد فروعك."
        />
        <div className="mx-auto max-w-xl">
          {gymPlans.map((p) => (
            <PlanCard key={p.name} p={p} />
          ))}
        </div>

        <Reveal className="mt-10">
          <div className="card mx-auto max-w-2xl p-6 sm:p-8">
            <h2 className="mb-6 text-center font-display text-2xl font-black text-white sm:text-3xl">
              الرسوم <span className="text-gradient">حسب الفروع</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right" style={{ minWidth: "420px" }}>
                <thead>
                  <tr>
                    <th className="border-b border-white/10 pb-3 text-xs font-bold text-white/55">
                      عدد الفروع
                    </th>
                    <th className="border-b border-white/10 pb-3 text-center font-display text-sm font-black text-white">
                      لكل متدرب إضافي شهريًا
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {gymFeeRows.map((r) => (
                    <tr key={r.branches} className="border-b border-white/[0.06]">
                      <th scope="row" className="py-3.5 text-xs font-bold text-white/70">
                        {r.branches}
                      </th>
                      <td className="py-3.5 text-center font-display text-sm font-black text-lime-300">
                        {r.fee}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-5 text-center text-xs text-white/55">
              الحساب بعد أول 200 متدرب مجانًا — مثال: 5 متدربيين إضافيين على فرع واحد = 100 جنيه شهريًا.
            </p>
          </div>
        </Reveal>
      </div>

      {/* بدون JS: تظهر اللوحات الثلاثة كاملة */}
      <noscript>
        <style>{`[role="tabpanel"][hidden]{display:block!important}`}</style>
      </noscript>
    </>
  );
}
