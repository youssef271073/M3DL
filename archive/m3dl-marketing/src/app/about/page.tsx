import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import { Target, Compass, MapPin } from "lucide-react";

export const metadata: Metadata = {
  title: "About Us — Mission, Vision & Roadmap",
  description: "Learn about M3DL mission to revolutionize gym management and personal fitness tracking.",
};

export default function AboutPage() {
  const roadmap = [
    { phase: "Phase 1", title: "Core Platform Launch", status: "Completed", desc: "Multi-branch gym management, workout logging, and local payment integration." },
    { phase: "Phase 2", title: "AI Progressive Overload & OCR", status: "In Progress", desc: "Smart weight progression suggestions and receipt OCR validation." },
    { phase: "Phase 3", title: "Global Marketplace", status: "Upcoming", desc: "Equipment & supplement marketplace connecting brands with verified gyms." },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <h1 className="text-5xl font-extrabold text-white">About M3DL</h1>
            <p className="text-lg text-white/70">
              Empowering the athletic community with unified software, data transparency, and cutting-edge technology.
            </p>
          </div>

          {/* Mission & Vision */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-20">
            <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Target className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-extrabold text-white">Our Mission</h2>
              <p className="text-white/70 leading-relaxed text-sm">
                To eliminate administrative friction for gym owners and personal coaches while providing trainees with a seamless, highly engaging workout and diet tracking experience.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Compass className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-extrabold text-white">Our Vision</h2>
              <p className="text-white/70 leading-relaxed text-sm">
                To become the premier global standard for digital fitness infrastructure, connecting millions of athletes with their local gyms and coaches.
              </p>
            </div>
          </div>

          {/* Roadmap */}
          <div className="space-y-8">
            <h2 className="text-3xl font-extrabold text-white text-center">Product Roadmap</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {roadmap.map((item, i) => (
                <div key={i} className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">{item.phase}</span>
                    <span className="text-xs px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 font-semibold">
                      {item.status}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-white/60 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
