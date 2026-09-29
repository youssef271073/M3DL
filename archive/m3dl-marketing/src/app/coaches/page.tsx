import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import Link from "next/link";
import { Dumbbell, LineChart, MessageSquare, Calendar, FileCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Coaches — Build Plans & Track Client Progress",
  description: "Discover tools for personal coaches: Workout Builders, Progressive Overload tracking, trainee messaging, and compliance reports.",
};

export default function CoachesPage() {
  const tools = [
    {
      title: "Interactive Workout Builder",
      desc: "Construct detailed split programs, specify sets, reps, rests, and RPE with custom or global exercise libraries.",
      icon: Dumbbell,
    },
    {
      title: "Progressive Overload Tracking",
      desc: "Automated calculations suggest load increases based on trainee history and performance data.",
      icon: LineChart,
    },
    {
      title: "In-App Trainee Communication",
      desc: "Direct real-time messaging with attachment sharing, read receipts, and typing indicators.",
      icon: MessageSquare,
    },
    {
      title: "Compliance & Progress Reports",
      desc: "Evaluate workout logs, water intake, meal skips, and overall weekly scores at a glance.",
      icon: FileCheck,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm font-bold">
              For Personal & Volunteer Coaches
            </span>
            <h1 className="text-5xl font-extrabold text-white">Elevate Your Coaching Practice</h1>
            <p className="text-lg text-white/70">
              Save hours of administrative work and deliver exceptional, data-driven coaching to your trainees.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-16">
            {tools.map((t, i) => {
              const Icon = t.icon;
              return (
                <div key={i} className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold text-white">{t.title}</h3>
                  <p className="text-white/70 text-sm leading-relaxed">{t.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="text-center">
            <Link
              href="/pricing"
              className="inline-flex items-center justify-center px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-base shadow-xl shadow-blue-600/30"
            >
              Start Coaching Up to 5 Clients Free
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
