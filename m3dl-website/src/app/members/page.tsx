import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, UtensilsCrossed, TrendingUp, MessageCircleHeart, Flame, Target, ShoppingBag } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PhoneMock } from "@/components/PhoneMock";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "للمتدربين",
  description: "معضل للمتدربين — خطة وجبات، فحص يومي، متابعة وزن، محادثة مع كابتنك، ومتجر إلكتروني.",
};

const benefits = [
  {
    icon: UtensilsCrossed,
    title: "خطة وجبات تمشي مع يومك",
    desc: "كابتنك يبعتلك خطتك بالتفصيل، وإنت تسجّلها بلمسة — أكلتها، عكيت، ولا سكيب.",
  },
  {
    icon: Flame,
    title: "فحص يومي بيوقّفك",
    desc: "من غير فحص الوجبات، 90% من الخطط بتموت بعد أسبوعين. معضل بيرجعلك الانضباط كل يوم.",
  },
  {
    icon: TrendingUp,
    title: "شوف تقدّمك بعينك",
    desc: "وزن، قياسات، وصور — رسوم واضحة توريك إنك ماشي صح حتى في الأسابيع الصعبة.",
  },
  {
    icon: MessageCircleHeart,
    title: "كابتنك مسافة رسالة",
    desc: "اسأل، ابعت صورة الأكل، أو اطلب تعديل الخطة — الرد بيوصلك فوراً.",
  },
  {
    icon: Target,
    title: "هدفك قدامك دايماً",
    desc: "هدف الوزن أو الكتلة العضلية مثبّت قدامك — مع سلاسل التزام تحفّزك.",
  },
  {
    icon: ShoppingBag,
    title: "مكملاتك بخطوة واحدة",
    desc: "اطلب بروتين أو أدوات تمرين من المتجر — بخصم وتوصيل لحد بابك.",
  },
];

export default function MembersPage() {
  return (
    <>
      <PageHeader
        eyebrow="للمتدربين"
        title="جسدك هدف — ومعضل"
        highlight="مساعدك اليومي"
        subtitle="خطة واضحة، فحص يومي، وكابتن على طول خط — عشان الحلم ما يفضلش حلم."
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
                  <h3 className="mb-2 font-display text-lg font-extrabold text-white">{b.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{b.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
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
                <a href="https://m3dl.vercel.app/create-account-trainee.html" className="btn btn-lime">
                  سجّل الآن مجاناً
                  <ArrowLeft className="h-5 w-5" />
                </a>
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
