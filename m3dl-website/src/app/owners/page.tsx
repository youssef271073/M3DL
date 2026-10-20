import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Wallet,
  RefreshCcw,
  Building2,
  ShoppingBag,
  BarChart3,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { DashboardMock } from "@/components/DashboardMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للملاك",
  description: "معضل لملاك الجيم — اشتراكات وتجديدات أوتوماتيك، إيرادات واضحة، فروع متعددة، متجر وتوصيل.",
};

const benefits = [
  {
    icon: Wallet,
    title: "إيرادك قدامك كل يوم",
    desc: "مين دفع، مين اتأخر، وكم دخل الجيم هذا الأسبوع — أرقام محدثة لحظة بلحظة.",
  },
  {
    icon: RefreshCcw,
    title: "تجديدات ما تنساش",
    desc: "التذكيرات توصل للمتدرب قبل ما الباقة تخلص — والتجديد يتم إلكترونياً.",
  },
  {
    icon: Users,
    title: "كباتنك تحت ضبطك",
    desc: "راقب أداء كل كابتن والتزام متدربيه — واتّخذ قرارات بناءً على أرقام.",
  },
  {
    icon: ShoppingBag,
    title: "متجر يزوّد دخلك",
    desc: "مكملات ومنتجات لعملائك — كوبونات، مناطق توصيل، وتتبّع للطلبات.",
  },
  {
    icon: BarChart3,
    title: "تقارير تفهمها من غير محاسب",
    desc: "إيرادات، تكاليف، ونسبة تجديد — رسوم واضحة بتاخد قرارات منها.",
  },
  {
    icon: Building2,
    title: "فروع كتير؟ نظام واحد",
    desc: "أضف فرعك التاني بضغطة — تقارير كل فرع لوحده وملخّص عام للكل.",
  },
];

export default function OwnersPage() {
  return (
    <>
      <PageHeader
        eyebrow="للملاك"
        title="جيمك مشروع —"
        highlight="ومن غير نظام... تسريب"
        subtitle="الدفتر والواتساب بيضيّعوا عليك مشتركين وإيراد. معضل يقفل كل ثغرة في إدارة الجيم."
      />

      <section className="section pt-0">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:px-8">
          <Reveal className="order-2 flex justify-center lg:order-1">
            <DashboardMock />
          </Reveal>

          <RevealGroup className="order-1 space-y-5 lg:order-2">
            {benefits.map((b) => (
              <RevealItem key={b.title}>
                <div className="card card-hover flex items-start gap-4 p-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-blue-500/15 text-cyan-300">
                    <b.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="mb-1.5 font-display text-lg font-extrabold text-white">{b.title}</h3>
                    <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                  </div>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      <section className="section pt-0">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <Reveal>
            <div className="card card-topline p-10 sm:p-14">
              <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-lg shadow-blue-900/40">
                <ShieldCheck className="h-7 w-7" />
              </span>
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                احسب كم بتفقد
                <br />
                <span className="text-gradient-strong">من غير معضل — كل شهر.</span>
              </h2>
              <p className="mx-auto mt-5 max-w-lg text-white/60">
                مشترك نسيت تجدّده، كابتن سجّل بالإيد، وفاتورة اتكتبت في دفتر ضاع.
                كل واحدة منهم فلوس ضايعة — معضل يقفلهم كلهم.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Link href="/contact" className="btn btn-lime">
                  اطلب عرض سعر للجيم
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Link href="/pricing" className="btn btn-ghost">
                  شوف الخطط
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
