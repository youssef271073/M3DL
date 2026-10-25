import type { Metadata } from "next";
import { Monitor, Smartphone, Radio } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { IPHoneMock, PhoneStage } from "@/components/IPhoneMock";

export const metadata: Metadata = {
  title: "لقطات من التطبيق",
  description: "شاهد معضل بعينك — لقطة مباشرة من النسخة الحيّة للتطبيق.",
};

export default function ScreenshotsPage() {
  return (
    <>
      <PageHeader
        eyebrow="لقطات حية"
        title="شوف معضل"
        highlight="بعينك"
        subtitle="مش صور معدّلة — دي لقطة مباشرة من النسخة الحيّة للتطبيق. زوّم أو صغّر المتصفح وشوف بنفسك."
      />

      <section className="section pt-0">
        <div className="mx-auto max-w-6xl space-y-14 px-4 sm:px-6 lg:px-8">
          {/* Live desktop view */}
          <Reveal>
            <div className="text-center">
              <span className="eyebrow mb-4">
                <Monitor className="h-4 w-4" /> شاشة ترحيب التطبيق — مباشرة
              </span>
            </div>
            <div className="window mx-auto mt-6 max-w-4xl">
              <div className="window-bar">
                <span className="dot bg-[#ff5f57]" />
                <span className="dot bg-[#febc2e]" />
                <span className="dot bg-[#28c840]" />
                <div className="mx-auto flex items-center gap-2 rounded-full border border-white/8 bg-black/30 px-4 py-1 text-[11px] text-white/45">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                  m3dl.vercel.app
                </div>
              </div>
              <iframe
                src="https://m3dl.vercel.app"
                title="معضل — لقطة مباشرة"
                className="h-[440px] w-full border-0 bg-[#0a0f1c] sm:h-[520px]"
                loading="lazy"
/>
            </div>
          </Reveal>

          {/* Live mobile view */}
          <Reveal>
            <div className="text-center">
              <span className="eyebrow mb-4">
                <Smartphone className="h-4 w-4" /> نسخة الموبايل — لحظة بلحظة
              </span>
            </div>
            <div className="mt-6 flex justify-center">
              <PhoneStage>
                <IPHoneMock
                  screen={
                    <iframe
                      src="https://m3dl.vercel.app"
                      title="معضل — لقطة موبايل مباشرة"
                      className="m3dl-screen-safe"
                      loading="lazy"
                    />
                  }
                />
              </PhoneStage>
            </div>
          </Reveal>

          {/* Status note */}
          <Reveal>
            <div className="mx-auto flex max-w-2xl items-start gap-4 rounded-2xl border border-lime-400/20 bg-lime-400/[0.06] p-6">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-lime-300">
                <Radio className="h-4 w-4" />
              </span>
              <p className="text-sm leading-relaxed text-white/65">
                <span className="font-display font-extrabold text-white">دي شاشة حقيقية شغّالة. </span>
                لو الصفحة اللي فوق بتتحمّل — يبقى التطبيق شغّال على السيرفر فعلاً. افتحه
                في تاب تاني وسجّل دخول بحسابك وجرّب بنفسك.
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
