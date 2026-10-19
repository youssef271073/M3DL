"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Sparkles, CheckCircle2, MessageCircle, PackageCheck, Flame } from "lucide-react";
import { PhoneMock } from "./PhoneMock";
import { DashboardMock } from "./DashboardMock";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-24 pt-16 md:pb-32 md:pt-24">
      {/* Ambient orbs */}
      <div className="orb orb-violet anim-float" style={{ width: 520, height: 520, top: -160, right: -120 }} />
      <div className="orb orb-blue anim-float-delayed" style={{ width: 480, height: 480, top: 60, left: -160 }} />
      <div className="orb orb-lime" style={{ width: 340, height: 340, bottom: -80, left: "42%" }} />
      {/* Soft grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 0%, black, transparent)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 0%, black, transparent)",
        }}
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:px-8">
        {/* Copy */}
        <div className="text-center lg:text-right">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
            className="mb-6 inline-flex"
          >
            <span className="eyebrow">
              <Sparkles className="h-4 w-4 text-lime-300" />
              منصة إدارة الجيم الأقوى — صُنعت لمصر
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.08, ease }}
            className="font-display text-[2.6rem] font-black leading-[1.18] tracking-tight text-white sm:text-6xl lg:text-[4rem]"
          >
            أدِر جيمك ومتدربيك
            <br />
            <span className="text-gradient-strong">من مكان واحد.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.16, ease }}
            className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/65 lg:mx-0"
          >
            معضل يجمع كل حاجة: الاشتراكات والتجديدات، خطط الوجبات ومتابعة يومية بفحص ذكي،
            متجر الجيم والتوصيل، دردشة فورية، وتقارير بتفهمها من أول نظرة.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.24, ease }}
            className="mt-9 flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start"
          >
            <a href="https://m3dl.vercel.app/portal.html" className="btn btn-lime w-full sm:w-auto">
              ابدأ مجاناً
              <ArrowLeft className="h-5 w-5" />
            </a>
            <Link href="/pricing" className="btn btn-ghost w-full sm:w-auto">
              شوف الأسعار
            </Link>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-6 text-sm font-medium text-white/40"
          >
            مجاني للانطلاق • بدون بطاقة ائتمان • تفعيل في دقائق
          </motion.p>
        </div>

        {/* Visual: phone + dashboard + chips */}
        <div className="relative flex justify-center lg:justify-start">
          {/* Dashboard behind */}
          <motion.div
            initial={{ opacity: 0, x: 40, rotate: -2 }}
            animate={{ opacity: 1, x: 0, rotate: -2 }}
            transition={{ duration: 0.9, delay: 0.35, ease }}
            className="absolute -top-6 left-[-6%] hidden w-[560px] xl:block"
          >
            <DashboardMock />
          </motion.div>

          {/* Phone in front */}
          <motion.div
            initial={{ opacity: 0, y: 60, rotate: 4 }}
            animate={{ opacity: 1, y: 0, rotate: 2 }}
            transition={{ duration: 0.9, delay: 0.2, ease }}
            className="relative z-10"
          >
            <PhoneMock />
          </motion.div>

          {/* Floating chips */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.7, ease }}
            className="chip anim-float absolute -right-2 top-16 z-20 sm:right-[-24px]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-lime-400/20 text-lime-300">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            وجبة الفطار اتسجّلت ✅
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.85, ease }}
            className="chip anim-float-delayed absolute bottom-28 -left-4 z-20 sm:left-[-30px]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-400/20 text-rose-300">
              <Flame className="h-4 w-4" />
            </span>
            كابتنك: «عكيت5 أيام متتالية! 🔥»
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 1, ease }}
            className="chip anim-float absolute bottom-4 right-2 z-20 hidden sm:flex"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-400/20 text-cyan-300">
              <PackageCheck className="h-4 w-4" />
            </span>
            طلب المتجر في الطريق 🛵
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 1.1, ease }}
            className="chip anim-float-delayed absolute -top-2 left-6 z-20 hidden xl:flex"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-400/20 text-blue-300">
              <MessageCircle className="h-4 w-4" />
            </span>
            كابتن أحمد أرسل لك خطة جديدة
          </motion.div>
        </div>
      </div>
    </section>
  );
}
