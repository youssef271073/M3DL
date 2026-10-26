import type { Metadata } from "next";
import Link from "next/link";
import { Check, ArrowLeft, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { FAQ } from "@/components/FAQ";
import { Reveal } from "@/components/Reveal";
import { DownloadAppButton } from "@/components/DownloadAppButton";

export const metadata: Metadata = {
  title: "الأسعار",
  description: "خطط معضل — ابدأ مجاناً كمتدرب أو كابتن، وخطة الجيم حسب حجمك وفروعك.",
};

const plans = [
  {
    name: "المتدرب",
    price: "مجاناً",
    period: " للأبد",
    desc: "كل أدوات المتابعة الشخصية — من غير ما تدفع جنيه.",
    cta: "ابدأ كمتدرب",
    href: "https://m3dl.vercel.app/create-account-trainee.html",
    featured: false,
    features: [
      "خطة وجبات من كابتنك",
      "فحص يومي للالتزام",
      "متابعة وزن وقياسات",
      "محادثة مع كابتنك",
      "الوصول للمتجر",
    ],
  },
  {
    name: "الكابتن",
    price: "مجاني",
    period: "للانطلاق",
    desc: "أدر متدربيك وخططك من مكان واحد — وكبر قاعدة متدربيك براحتك.",
    cta: "ابدأ ككابتن",
    href: "https://m3dl.vercel.app/create-account-coach.html",
    featured: true,
    badge: "الأكثر طلباً",
    features: [
      "لوحة كاملة لكل المتدربين",
      "خطط وجبات وجداول تمارين",
      "تنبيهات فوري عند الغش",
      "تقارير التزام أسبوعية",
      "تقييمات موثوقة من متدربيك",
      "محادثات مباشرة مع الجميع",
    ],
  },
  {
    name: "الجيم",
    price: "حسب الطلب",
    period: "",
    desc: "للجيمات الجادة — فروع متعددة وكباتن وأرقام واضحة.",
    cta: "اطلب عرض سعر",
    href: "/contact",
    featured: false,
    features: [
      "كل مميزات خطة الكابتن",
      "اشتراكات وتجديدات أوتوماتيك",
      "دفع إلكتروني (فودافون كاش/انستاباي)",
      "متجر وتوصيل بمناطق مخصصة",
      "فروع متعددة بلوحة مركزية",
      "دعم ومتابعة مخصصة",
    ],
  },
];

const pricingFaq = [
  {
    question: "فيه رسوم تفعيل أو عقود طويلة؟",
    answer: "لا. تقدر تبدأ مجاناً وتكبر على راحتك — مفيش عقود سنوية ولا رسوم تفعيل مخفية.",
  },
  {
    question: "التجديد بيحصل إزاي؟",
    answer: "الاشتراكات تتجدد إلكترونياً، وفي إشعارات قبل الانتهاء بأيام — وتقدر تجمّد باقتك أو توقّف التجديد في أي وقت.",
  },
  {
    question: "هل في خصم لفروع كتير؟",
    answer: "أكيد — كل ما عدد الفروع والكباتن كبر، العرض بيتحسّن. كلّمنا ونجهزلك عرضاً يناسب حجمك.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="الأسعار"
        title="خطط بسيطة"
        highlight="من غير تعقيد"
        subtitle="ابدأ مجاناً، وكبر مع معضل لما جيمك ياخد أكبر. أرقام واضحة وحقوق واضحة."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid items-stretch gap-6 lg:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.name}
                  className={`card relative flex flex-col p-8 ${
                    p.featured
                      ? "card-topline border-violet-400/40 lg:-translate-y-4 lg:shadow-[0_40px_100px_-30px_rgba(124,58,237,0.55)]"
                      : "card-hover"
                  }`}
                >
                  {p.badge && (
                    <span className="absolute -top-3.5 right-1/2 translate-x-1/2 rounded-full bg-gradient-to-r from-violet-500 to-blue-500 px-4 py-1 text-xs font-black text-white shadow-lg">
                      {p.badge}
                    </span>
                  )}
                  <h3 className="font-display text-xl font-black text-white">{p.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-black text-white">{p.price}</span>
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

                  {p.href.startsWith("http") ? (
                    <DownloadAppButton
                      label={p.cta}
                      className={`btn mt-auto w-full ${p.featured ? "btn-lime" : "btn-ghost"}`}
                    />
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
              كل الخطط تبدأ فوراً — من غير بطاقة ائتمان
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
