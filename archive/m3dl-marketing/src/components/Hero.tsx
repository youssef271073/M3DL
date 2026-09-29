"use client";

import { motion } from "framer-motion";
import { Dumbbell, ShieldCheck, Flame, Users } from "lucide-react";

export function Hero() {
  return (
    <section className="relative pt-20 pb-28 overflow-hidden bg-gradient-to-b from-[#08101f] via-[#0c1830] to-[#08101f]">
      {/* Background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-600/15 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-400 text-sm font-semibold mb-8"
        >
          <Flame className="w-4 h-4" /> The #1 Unified Athletic Platform
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white max-w-5xl mx-auto leading-[1.1]"
        >
          Manage Your Gym. Coach Your Trainees. <span className="bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">Scale Your Revenue.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-6 text-lg sm:text-xl text-white/70 max-w-3xl mx-auto leading-relaxed"
        >
          M3DL seamlessly unites Gym Owners, Personal Coaches, and Trainees into a powerful, high-performance athletic ecosystem.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <a
            href="/pricing"
            className="w-full sm:w-auto px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-base shadow-xl shadow-blue-600/30 hover:scale-105 transition-all"
          >
            Start Free Trial
          </a>
          <a
            href="/screenshots"
            className="w-full sm:w-auto px-8 py-4 rounded-full border border-white/20 hover:border-white/40 bg-white/5 text-white font-bold text-base hover:bg-white/10 transition-all"
          >
            View Demo
          </a>
        </motion.div>

        {/* Hero Mockup Frame */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.4 }}
          className="mt-16 relative max-w-5xl mx-auto rounded-3xl border border-white/15 bg-white/5 p-4 backdrop-blur-xl shadow-2xl"
        >
          <div className="rounded-2xl overflow-hidden bg-[#0c1830] aspect-[16/9] flex items-center justify-center border border-white/10 relative">
            <div className="absolute inset-0 bg-gradient-to-tr from-blue-900/40 via-transparent to-purple-900/20" />
            <div className="text-center p-8 z-10 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center mx-auto text-blue-400">
                <Dumbbell className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-white">M3DL Dashboard & Trainee Tracker</h3>
              <p className="text-white/60 text-sm max-w-md mx-auto">
                Real-time Progressive Overload tracking, automated payments, and comprehensive multi-branch management.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
