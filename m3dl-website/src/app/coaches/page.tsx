import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LayoutDashboard, ClipboardList, BellRing, MessageCircle, Star, Users2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { CoachDashboardMock } from "@/components/CoachDashboardMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للكباتن",
  description: "معضل للكباتن — لوحة كل متدربيك، خطط وجبات، تنبيهات غش، محادثات، وتقارير التزام.",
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
    desc: "ابعت خطة وجبات وتمارين — ومعضل يوريك مين نفّذها ومين «سكيب».",
  },
  {
    icon: BellRing,
    title: "تنبيه عند أول غلط",
    desc: "المتدرب سكّب وجبة؟ الرسالة توصلك فوراً — والتوقيت هو نص النجاح.",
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
    title: "كبر قاعدة متدربيك",
    desc: "من 5 لمائة متدرب — معضل بيكبر معاك ومش بيقفل عليك حدود.",
  },
];

export default function CoachesPage() {
  return (
    <>
      <PageHeader
        eyebrow="للكباتن"
        title="كابتن بمعنى الكلمة —"
        highlight="والنظام شايلك"
        subtitle="ركز في التدريب والتغذية... وسيب معضل يراقب الالتزام والمواعيد والرسائل عنك."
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
                  <h3 className="mb-2 font-display text-lg font-extrabold text-white">{b.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>

          <Reveal className="mt-16">
            <CoachDashboardMock />
          </Reveal>

          <Reveal className="mt-16">
            <div className="card p-10 text-center sm:p-14">
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                متدربيك يستاهلون
                <br />
                <span className="text-gradient-strong">كابتن منظم ومتواصل.</span>
              </h2>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <a href="https://m3dl.vercel.app/create-account-coach.html" className="btn btn-lime">
                  ابدأ مجاناً ككابتن
                  <ArrowLeft className="h-5 w-5" />
                </a>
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
