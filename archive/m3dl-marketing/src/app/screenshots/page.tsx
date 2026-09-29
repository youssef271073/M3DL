"use client";

import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useState } from "react";
import { Monitor, Tablet, Smartphone } from "lucide-react";

export default function ScreenshotsPage() {
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12 space-y-4">
            <h1 className="text-5xl font-extrabold text-white">Interactive Platform Gallery</h1>
            <p className="text-lg text-white/70">
              Preview M3DL interface across Desktop, Tablet, and Mobile viewport configurations.
            </p>
          </div>

          {/* Viewport Switcher */}
          <div className="flex justify-center gap-4 mb-12">
            <button
              onClick={() => setDevice("desktop")}
              className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all ${
                device === "desktop"
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-white/5 text-white/70 border border-white/10 hover:text-white"
              }`}
            >
              <Monitor className="w-4 h-4" /> Desktop
            </button>
            <button
              onClick={() => setDevice("tablet")}
              className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all ${
                device === "tablet"
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-white/5 text-white/70 border border-white/10 hover:text-white"
              }`}
            >
              <Tablet className="w-4 h-4" /> Tablet
            </button>
            <button
              onClick={() => setDevice("mobile")}
              className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all ${
                device === "mobile"
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "bg-white/5 text-white/70 border border-white/10 hover:text-white"
              }`}
            >
              <Smartphone className="w-4 h-4" /> Mobile
            </button>
          </div>

          {/* Interactive Frame Showcase */}
          <div className="flex justify-center">
            <div
              className={`transition-all duration-500 rounded-3xl border border-white/15 bg-[#0c1830] p-6 shadow-2xl ${
                device === "desktop"
                  ? "w-full max-w-5xl aspect-[16/10]"
                  : device === "tablet"
                  ? "w-full max-w-2xl aspect-[4/3]"
                  : "w-full max-w-sm aspect-[9/18]"
              }`}
            >
              <div className="w-full h-full rounded-2xl bg-[#08101f] border border-white/10 p-6 flex flex-col justify-center items-center text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  {device === "desktop" && <Monitor className="w-8 h-8" />}
                  {device === "tablet" && <Tablet className="w-8 h-8" />}
                  {device === "mobile" && <Smartphone className="w-8 h-8" />}
                </div>
                <h3 className="text-xl font-bold text-white uppercase tracking-wider">
                  M3DL {device.toUpperCase()} Viewport Preview
                </h3>
                <p className="text-white/60 text-xs max-w-md">
                  Demonstration of responsive UI, smooth glassmorphism cards, and optimized layout.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
