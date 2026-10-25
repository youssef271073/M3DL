import Link from "next/link";
import { ArrowLeft, Sparkles, CheckCircle2, PackageCheck } from "lucide-react";
import { PhoneSlideshow } from "./PhoneSlideshow";

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-24 pt-16 md:pb-32 md:pt-24">
      <div className="orb orb-violet" style={{ width: 520, height: 520, top: -160, right: -120 }} />
      <div className="orb orb-blue" style={{ width: 480, height: 480, top: 60, left: -160 }} />
      <div className="orb orb-cyan" style={{ width: 360, height: 360, top: 220, left: "38%" }} />
      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:px-8">
        <div className="text-center lg:text-right">
          <span className="eyebrow mb-6"><Sparkles className="h-4 w-4 text-lime-300" />منصة إدارة الجيم — صُنعت لمصر</span>
          <h1 className="font-display text-[2.6rem] font-black leading-[1.18] tracking-tight text-white sm:text-6xl lg:text-[4rem]">
            أدِر جيمك ومتدربيك<br /><span className="text-gradient-strong">من مكان واحد.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/65 lg:mx-0">
            معضل يجمع الاشتراكات، خطط التمارين والوجبات، متابعة المتدربين، المتجر، والدردشة — في مكان واحد.
          </p>
          <div className="mt-9 flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start">
            <a href="https://m3dl.vercel.app/portal.html" className="btn btn-lime w-full sm:w-auto">ابدأ مجاناً<ArrowLeft className="h-5 w-5" /></a>
            <Link href="/pricing" prefetch={false} className="btn btn-ghost w-full sm:w-auto">شوف الأسعار</Link>
          </div>
          <p className="mt-6 text-sm font-medium text-white/40">مجاني للانطلاق • بدون بطاقة ائتمان</p>
        </div>
        <div className="flex justify-center">
          <PhoneSlideshow
            overlay={
              <>
                {/* Floating chips — anchored to the phone row, desktop only */}
                <div className="chip absolute -top-2 start-0 z-30">
                  <CheckCircle2 className="h-4 w-4 text-lime-300" /> متابعة وجباتك في مكان واحد
                </div>
                <div className="chip absolute top-5 end-0 z-30">
                  <PackageCheck className="h-4 w-4 text-cyan-300" /> طلب المتجر في الطريق
                </div>
              </>
            }
          />
        </div>
      </div>
    </section>
  );
}
