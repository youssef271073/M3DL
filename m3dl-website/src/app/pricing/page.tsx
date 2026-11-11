import type { Metadata } from "next";
import Link from "next/link";
import { Check, ArrowLeft, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { FAQ } from "@/components/FAQ";
import { Reveal } from "@/components/Reveal";
import { DownloadAppButton } from "@/components/DownloadAppButton";

export const metadata: Metadata = {
  title: "الأسعار",
  description: "أسعار معضل للجيمات والكباتن واللاعبين، مع توضيح طريقة احتساب الاشتراكات والخطط.",
};

const plans = [
  {
    name: "اللاعب — استخدام مستقل",
    price: "100 جنيه",
    period: "شهريًا",
    desc: "للاعب غير التابع لجيم أو كابتن على المنصة، لإعداد خطته بنفسه.",
    cta: "حمّل التطبيق",
    href: "#download",
    featured: false,
    features: [
      "استخدام مستقل للاعب",
      "إعداد الدايت والتمرين بنفسه",
      "لا تشمل متابعة من كابتن",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
  {
    name: "الجيم",
    price: "أول 200 لاعب مجانًا",
    period: "ثم رسوم شهرية على كل لاعب إضافي",
    desc: "تُحتسب الرسوم على اللاعبين بعد أول 200 لاعب، حسب عدد فروع الجيم.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: true,
    features: [
      "فرع واحد: 20 جنيهًا شهريًا لكل لاعب بعد أول 200 (مثال: 5 لاعبين إضافيين = 100 جنيه)",
      "فرعان: 15 جنيهًا شهريًا لكل لاعب بعد أول 200",
      "3 فروع: 10 جنيهات شهريًا لكل لاعب بعد أول 200",
      "4 كباتن مجانًا لكل فرع",
      "كل كابتن إضافي: 300 جنيه شهريًا لكل فرع",
    ],
  },
  {
    name: "الكابتن المستقل",
    price: "أول 3 لاعبين مجانًا",
    period: "ثم 50 جنيهًا شهريًا لكل لاعب",
    desc: "للكابتن الذي يدير لاعبيه بشكل مستقل. الكابتن التابع لجيم يستخدم النظام مجانًا.",
    cta: "حمّل التطبيق",
    href: "/contact",
    featured: false,
    features: [
      "أول 3 لاعبين مجانًا",
      "50 جنيهًا شهريًا لكل لاعب إضافي",
      "الكابتن التابع لجيم يستخدم النظام مجانًا",
    ],
  },
  {
    name: "الكابتن المتطوع",
    price: "70% للكابتن",
    period: "من سعر الاشتراك",
    desc: "يحصل معضل على 30% من سعر الاشتراك في نموذج الكابتن المتطوع.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: false,
    features: ["حصة الكابتن: 70% من سعر الاشتراك", "حصة معضل: 30% من سعر الاشتراك"],
  },
  {
    name: "باقة الدايت والتمرين",
    price: "750 جنيهًا",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين من كابتن موثوق، من دون متابعة.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: false,
    features: ["إعداد خطة الدايت والتمرين", "اختيار كابتن من التطبيق أو ترشيح كابتن حسب طلباتك", "خصومات خاصة على المكملات والملابس"],
  },
  {
    name: "باقة المتابعة الشهرية",
    price: "3,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين مع متابعة في نهاية كل شهر.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: false,
    features: ["مراجعة المشكلات والتقدم نهاية كل شهر", "تعديل الخطة عند الحاجة", "استشارات مجانية من الكابتن", "خصومات خاصة على المكملات والملابس"],
  },
  {
    name: "باقة المتابعة الأسبوعية",
    price: "6,000 جنيه",
    period: "لمدة 3 أشهر",
    desc: "خطة دايت وتمرين مع متابعة أسبوعية من الكابتن.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: false,
    features: ["متابعة أسبوعية وتعديل الخطة عند الحاجة", "استشارات مجانية من الكابتن", "خصومات خاصة على المكملات والملابس"],
  },
  {
    name: "باقة الهرمونات والمنشطات",
    price: "4,000 جنيه",
    period: "شهريًا",
    desc: "متابعة متخصصة مع كوتش الهرمونات والمنشطات ودعم من دكاترة موثوقين.",
    cta: "تواصل معنا",
    href: "/contact",
    featured: true,
    features: [
      "كوتش متخصص في الهرمونات والمنشطات",
      "دعم من دكاترة موثوقين",
      "خطة دايت وتمرين مخصصة لحالتك",
      "متابعة شهرية وتعديل الخطة عند الحاجة",
      "استشارات مجانية ضمن الباقة",
      "خصومات خاصة على المكملات والملابس",
    ],
  },
];

const pricingFaq = [
  {
    question: "كيف تُحسب رسوم الجيم؟",
    answer: "أول 200 لاعب مجانًا. تُحسب الرسوم شهريًا على كل لاعب إضافي فقط: 20 جنيهًا للفرع الواحد، و15 جنيهًا لكل لاعب عند وجود فرعين، و10 جنيهات لكل لاعب عند وجود 3 فروع.",
  },
  {
    question: "كم كابتنًا يحصل عليه الجيم دون رسوم؟",
    answer: "أربعة كباتن مجانًا لكل فرع. وكل كابتن إضافي يُحتسب بـ300 جنيه شهريًا لكل فرع.",
  },
  {
    question: "ما الفرق بين الكابتن التابع للجيم والكابتن المستقل؟",
    answer: "الكابتن التابع لجيم يستخدم النظام مجانًا ضمن حساب الجيم. أما الكابتن المستقل، فأول 3 لاعبين لديه مجانًا، ثم 50 جنيهًا شهريًا لكل لاعب إضافي.",
  },
  {
    question: "كيف تعمل نسبة الكابتن المتطوع؟",
    answer: "في نموذج الكابتن المتطوع، يحصل الكابتن على 70% من سعر الاشتراك ويحصل معضل على 30%.",
  },
  {
    question: "ماذا تشمل باقات اللاعبين؟",
    answer: "باقة 750 جنيهًا لمدة 3 أشهر تشمل الدايت والتمرين دون متابعة. باقة 3,000 جنيه تشمل متابعة شهرية، وباقة 6,000 جنيه تشمل متابعة أسبوعية. الاستشارات المجانية والخصومات على المكملات والملابس ضمن باقتي المتابعة.",
  },
  {
    question: "ما هي باقة الهرمونات والمنشطات وكم سعرها؟",
    answer: "باقة بـ4,000 جنيه شهريًا تمنحك متابعة مع كوتش متخصص في الهرمونات والمنشطات، مع دعم من دكاترة موثوقين، خطة دايت وتمرين مخصصة، ومتابعة شهرية بتعديل الخطة عند الحاجة.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="الأسعار"
        title="خطط بسيطة"
        highlight="من غير تعقيد"
        subtitle="أسعار شهرية واضحة للجيمات والكباتن المستقلين واللاعبين، مع خطط تدريب ومتابعة لمدة 3 أشهر."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid items-stretch gap-6 md:grid-cols-2 xl:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.name}
                  className={`card relative flex flex-col p-8 ${
                    p.featured
                      ? "card-topline border-violet-400/40 lg:-translate-y-4 lg:shadow-[0_40px_100px_-30px_rgba(124,58,237,0.55)]"
                      : "card-hover"
                  }`}
                >
                  <h3 className="font-display text-xl font-black text-white">{p.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="font-display text-2xl font-black text-white">{p.price}</span>
                    <span className="text-sm font-bold text-white/40">{p.period}</span>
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

                  {p.href === "#download" ? (
                    <div id="download" className="mt-auto">
                      <DownloadAppButton label={p.cta} className="btn btn-lime w-full" />
                    </div>
                  ) : (
                    <Link
                      href={p.href}
                      className={`btn mt-auto w-full ${p.featured ? "btn-lime" : "btn-ghost"}`}
                    >
                      {p.cta}
                      <ArrowLeft className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal className="mt-8 text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2.5 text-sm text-white/55">
              <Sparkles className="h-4 w-4 text-lime-300" />
              خصومات خاصة على المكملات والملابس للاعبي الجيم — تواصل معنا لمعرفة العروض المتاحة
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
