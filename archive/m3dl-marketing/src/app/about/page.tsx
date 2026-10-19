import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Target, Heart, Zap, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "من نحن",
  description: "معضل — منصة مصرية صُممت من واقع الجيمات الحقيقية: مشاكل حقيقية وحلول رقمية بسيطة.",
};

const values = [
  {
    icon: Zap,
    title: "بساطة فوق كل حاجة",
    desc: "أي شاشة في معضل المفروض تتفهم في أول ثانية — من غير دورة تدريب ولا كورس يوتيوب.",
  },
  {
    icon: Heart,
    title: "من واقع الجيم",
    desc: "كل ميزة اتولدت من مشكلة حقيقية شفناها في الجيمات: دفاتر، واتساب، وتجديدات منسيّة.",
  },
  {
    icon: ShieldCheck,
    title: "أمان وثقة",
    desc: "بيانات المتربّعين والجيم أمانة — مخزّنة بأمان بصلاحيات دقيقة لكل دور.",
  },
  {
    icon: Target,
    title: "نتائج قبل مظاهر",
    desc: "مش مهم الشاشة تبهرك — المهم التزام المتربّع يفضل90% بعد شهر.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="من نحن"
        title="معضل —"
        highlight="نظام من صنع الواقع"
        subtitle="بدأنا من سؤال بسيط: ليه الجيم بأتمتة كل حاجة في الدنيا — ومفيش نظام واحد يديره صح؟"
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6">
          <Reveal>
            <div className="card p-8 sm:p-10">
              <h2 className="mb-4 font-display text-2xl font-black text-white sm:text-3xl">
                الحكاية باختصار
              </h2>
              <div className="space-y-4 text-[1.02rem] leading-relaxed text-white/65">
                <p>
                  معضل (M3DL) اتولد من جيم حقيقي: كابتن بيقفل جدول تمرين في نووت، ومالك بيدوّر على
                  اشتراك انتهى في دفتر، ومتربّع بيبعت صورة أكل «إن شاء الله» في الواتساب. الفوضى دي
                  بتكلّف فلوس، التزام، وثقة.
                </p>
                <p>
                  قعدنا مع الكباتن وملاك الجيمات وسألناهم: إيه اللي بيقفلوا عليه كل يوم؟ وبنيّنا
                  معضل بالترتيب — اشتراكات، وجبات، فحص، متجر، دردشة، تقارير — بمنطق واحد:
                  <span className="font-bold text-white"> كل دور في الجيم ليه بوابته، والنظام يربطهم ببعض.</span>
                </p>
                <p>
                  النتيجة منصة واحدة بتشتغل على الموبايل والكمبيوتر، بلغة عربية، ومصمّمة للجيم
                  المصري — من فودافون كاش لحد التوصيل بالدراجة.
                </p>
              </div>
            </div>
          </Reveal>

          <RevealGroup className="grid gap-5 sm:grid-cols-2">
            {values.map((v) => (
              <RevealItem key={v.title}>
                <div className="card card-hover h-full p-7">
                  <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/25 to-blue-500/15 text-violet-300">
                    <v.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mb-2 font-display text-lg font-extrabold text-white">{v.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{v.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>

          {/* الهوية البصرية */}
          <Reveal>
            <div className="card p-8 sm:p-10">
              <div className="mb-8 text-center">
                <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
                  الهوية البصرية <span className="text-gradient">لمعضل</span>
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/55">
                  حرف M بداخله رياضي بيبوّز عضلاته — أربع نسخ معتمدة للاستخدامات المختلفة:
                  من أيقونة التطبيق لحد البانرات الكاملة.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { src: "/brand/mark-512.png", label: "العلامة", desc: "حرف M — أيقونة وفافيكون" },
                  { src: "/brand/full-logo-800.png", label: "الشعار الكامل", desc: "العلامة + M3DL + معضل" },
                  { src: "/brand/landscape-800.png", label: "النسخة الأفقية", desc: "للهيدرات والبانرات" },
                  { src: "/brand/wordmark-800.png", label: "الخط الكتابي", desc: "M3DL معضل — للمساحات الضيقة" },
                ].map((b) => (
                  <div
                    key={b.label}
                    className="rounded-2xl border border-white/[0.07] bg-black/40 p-5 text-center transition-colors hover:border-blue-400/40"
                  >
                    <div className="mb-4 flex h-32 items-center justify-center rounded-xl bg-black p-4">
                      <Image
                        src={b.src}
                        alt={`شعار معضل — ${b.label}`}
                        width={280}
                        height={160}
                        className="max-h-28 w-auto object-contain"
                      />
                    </div>
                    <p className="font-display text-sm font-extrabold text-white">{b.label}</p>
                    <p className="mt-0.5 text-xs text-white/40">{b.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <Reveal className="text-center">
            <div className="card p-10">
              <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
                عايز تكون جزء من الحكاية؟
              </h2>
              <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <a href="https://m3dl.vercel.app" className="btn btn-lime">
                  جرّب معضل الآن
                  <ArrowLeft className="h-5 w-5" />
                </a>
                <Link href="/contact" className="btn btn-ghost">
                  تحدّث مع الفريق
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
