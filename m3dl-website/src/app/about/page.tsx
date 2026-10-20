import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "من نحن",
  description: "معضل (M3DL) — منصة إدارة جيم متكاملة للمتدرب والكابتن ومالك الجيم: اشتراكات، خطط وجبات، متجر، وتقارير.",
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="من نحن"
        title="معضل —"
        highlight="نظام من صنع الواقع"
        subtitle="بدأنا من سؤال بسيط: ليه كل حاجة في الجيم بتتحوّل رقمية — ومفيش نظام واحد يديره صح؟"
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="card p-12 text-center">
              <p className="font-display text-lg font-bold text-white/70">محتوى «من نحن» قيد التجهيز</p>
              <p className="mt-2 text-sm text-white/45">هنشارك الحكاية هنا — بمحتوى حقيقي — وقت الإطلاق.</p>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
