import type { Metadata } from "next";
import { ArrowLeft, Users2, Dumbbell, Building2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Reveal, RevealGroup, RevealItem } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "من نحن",
  description:
    "معضل (M3DL) — قصة شخص قعد سنتين في الجيم من غير نتيجة، فبنى نظام إدارة واحد يجمع المتدرب والكابتن ومالك الجيم: خطط، متابعة، اشتراكات، متجر، وتقارير.",
};

const who = [
  {
    icon: Dumbbell,
    title: "المتدرب",
    desc: "خطتك وتمارينك وطعامك ووزنك واشتراكك — كلهم في مكان واحد، والتطبيق يتابعك يومياً من غير ما حد يضيع عليك التفاصيل.",
  },
  {
    icon: Users2,
    title: "الكابتن",
    desc: "لوحة فيها كل متدربينك: مين ملتزم، مين محتاج متابعة، وبنك الخطط يوريك كل حاجة في ثانية.",
  },
  {
    icon: Building2,
    title: "مالك الجيم",
    desc: "تدير جيمك كله من مكان واحد: الاشتراكات والتجديدات والتجميد والكوتشز والمالية والتقارير.",
  },
];

const inside = [
  "خطط تمارين وتغذية جاهزة ومخصّصة لكل متدرب.",
  "متابعة يومية للتمارين والأكل والوزن والماء والستريك.",
  "اشتراكات وتجديدات وتجميد — كلها أوتوماتيك.",
  "متجر فيه ملابس جيم ومكملات، بأسعار منافسة وتوصيل.",
  "شات مباشر مع الكابتن، وإشعارات ما بتضيعش.",
  "تقارير وأرقام واضحة للمالك والمتدرب.",
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="من نحن"
        title="القصة بدأت من واحد —"
        highlight="قعد سنتين مكانش بياخد نتيجة"
        subtitle="وده اللي خلّانا نبني معضل (M3DL): نظام واحد بيشتغل صح، من غير كلام كتير."
      />

      {/* ===== القصة ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="card card-sheen p-8 sm:p-12">
              <p className="font-display text-xl font-extrabold leading-relaxed text-white sm:text-2xl">
                سنتين...
                <span className="text-white/45"> قاعد في الجيم أكتر من أي حد تاني. بتتعب، بتاكل صح، وبتنام. وبرضه مفيش حاجة بتتغير.</span>
              </p>

              <p className="mt-6 text-base leading-loose text-white/70">
                المشكلة ماكانتش الجيم. المشكلة كانت إن{" "}
                <span className="font-bold text-white">مفيش حد فاهم أصلاً المفروض يحصل معايا</span>. الكوتش بياخد فلوسه ويمشي، وأنا بدوّر على حد يجيوريني...
                ومحدش. سنتين وأنا بشوف ناس بتتعب زيي، وبتطلع بنفس النتيجة، وبتطلّع "الكابتن مش مسؤول".
              </p>

              <p className="mt-6 text-base leading-loose text-white/70">
                لحد يوم ما قررت اشترك. سألت: كام؟ قالولي رقم{" "}
                <span className="font-bold text-white">خبطني</span>. وبعدين بصيت في الكوتش نفسه... مستواه لأ. الغالي مش بس الفلوس — الغالي إنك تدفع وتدفع
                <span className="font-bold text-white"> ومتلاقي حاجة تتغيّر</span>.
              </p>

              <p className="mt-6 text-base leading-loose text-white/70">
                وقتها فهمت المشكلة الحقيقية: المشكلة مش إن الجيم غالي. المشكلة إن{" "}
                <span className="font-bold text-white">مفيش حد بياخد مسؤولية عن النتيجة</span>. مفيش نظام بيتابع، مفيش خطة واضحة، مفيش متابعة، ولا حد بيقولك "ده اللي المفروض
                يحصل". الجيم بقى خدمة... والخدمة بتتباع من غير مضمون.
              </p>

              <p className="mt-8 border-t border-white/[0.07] pt-8 font-display text-lg font-extrabold leading-relaxed text-white sm:text-xl">
                فقلت: يا سيدي، لو المشكلة إن مفيش نظام بيشتغل صح...{" "}
                <span className="text-gradient-strong">يبقى نعمله.</span>
              </p>

              <p className="mt-4 text-base leading-loose text-white/70">
                مش أداة، مش تطبيق بيكتب خطط وخلاص. نظام كامل يربط المتدرب والكابتن والمالك في مكان واحد، ويخلي المتابعة والالتزام والاشتراكات والمتجر والتقارير كلها
                شغالة مع بعض — عشان النتيجة تبقى مسؤولية حد، مش صدفة.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== معضل إيه ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="text-center">
              <span className="eyebrow mb-4 inline-flex">معضل (M3DL)</span>
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                منصة واحدة تجمع{" "}
                <span className="text-gradient-strong">المتدرب والكابتن ومالك الجيم</span>
                <br />
                في نظام موحّد.
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-loose text-white/60">
                نظام متكامل لإدارة صالات اللياقة والتدريب: خطط التمارين، التغذية، الاشتراكات، المتجر، والتقارير — بتجربة ذكية وشكل احترافي متناسق.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== مين بيستخدمه ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {who.map((w) => (
              <RevealItem key={w.title}>
                <div className="card card-hover card-sheen h-full p-7">
                  <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400/25 to-blue-500/15 text-violet-300">
                    <w.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mb-2 font-display text-lg font-extrabold text-white">{w.title}</h3>
                  <p className="text-sm leading-relaxed text-white/60">{w.desc}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* ===== جوّه التطبيق ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal>
            <div className="card p-8 sm:p-12">
              <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
                جوّه التطبيق — <span className="text-gradient-strong">بالحاجات الحقيقية</span>
              </h2>
              <ul className="mt-7 space-y-4">
                {inside.map((t) => (
                  <li key={t} className="flex items-start gap-3 text-base leading-relaxed text-white/70">
                    <span className="mt-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-[11px] font-black text-lime-300">
                      ✓
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== توضيحات مهمة ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal>
            <div className="card p-8 sm:p-10">
              <span className="eyebrow mb-4 inline-flex">
                <ShieldCheck className="h-4 w-4" /> توضيحات مهمة
              </span>
              <div className="space-y-5 text-sm leading-loose text-white/60">
                <p>
                  <span className="font-bold text-white">معضل أداة رياضية ولوجستية</span> — مش بديل عن الدكتور ولا عن أي تشخيص طبي. لو عندك حالة صحية أو إصابة أو
                  حامل، استشر طبيبك الأول قبل أي نظام تدريبي أو غذائي.
                </p>
                <p>
                  <span className="font-bold text-white">في المتجر، البائع هو التاجر (المورّد)</span> — مش معضل ومش الجيم. معضل بتوصّل التاجر بالعميل بسعر أفضل، والجيم بيقدّم خدمة
                  التدريب والاشتراكات. {" "}
                  <Link href="/terms" className="font-bold text-lime-300 underline-offset-4 hover:underline">
                    الشروط والأحكام
                  </Link>{" "}
                  و
                  <Link href="/privacy" className="font-bold text-lime-300 underline-offset-4 hover:underline">
                    سياسة الخصوصية
                  </Link>{" "}
                  بيوضحوا التفاصيل كاملة.
                </p>
                <p>
                  <span className="font-bold text-white">الأرقام على الموقع</span> بتيجي من بيانات التطبيق الحقيقية — ولحد ما يكون فيه جيم شغّال، الأرقام بتفضل صفر. مش هنحط
                  أرقام مش من عندنا.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== تواصل + CTA ===== */}
      <section className="section pt-0">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="card p-10 text-center sm:p-14">
              <h2 className="font-display text-3xl font-black text-white sm:text-4xl">
                لو انت في الجيم دلوقتي
                <br />
                <span className="text-gradient-strong">وتدوّر على حد مظبوط...</span>
              </h2>
              <p className="mx-auto mt-6 max-w-xl text-base leading-loose text-white/60">
                جرّب معضل على الموبايل. الخطط والمتابعة والاشتراكات — كلهم في تطبيق واحد. ولو عندك ملاحظة أو طلب، ابعتلنا.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <a href="https://m3dl.vercel.app/portal.html" className="btn btn-lime">
                  حمّل التطبيق وابدأ
                  <ArrowLeft className="h-5 w-5" />
                </a>
                <a href="mailto:m3dlapp1@gmail.com" className="btn btn-ghost">
                  m3dlapp1@gmail.com
                </a>
                <a href="tel:01279303708" className="btn btn-ghost">
                  01279303708
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
