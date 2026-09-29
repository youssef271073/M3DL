import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import Link from "next/link";
import { Flame, Trophy, Award, Camera, Utensils } from "lucide-react";

export const metadata: Metadata = {
  title: "Members — Track Workouts, Diet & Progress",
  description: "Experience the ultimate trainee mobile app: Log workouts, track macros, view progress photos, and maintain workout streaks.",
};

export default function MembersPage() {
  const features = [
    {
      title: "Seamless Workout Logging",
      desc: "Log set weights, reps, and RPE with built-in rest timers and muscle target visualization.",
      icon: Flame,
    },
    {
      title: "Nutrition & Water Tracker",
      desc: "Track protein, carb, and fat goals daily alongside a dedicated water intake logger.",
      icon: Utensils,
    },
    {
      title: "Streaks & Leaderboards",
      desc: "Stay motivated with daily commitment streaks, weekly consistency scores, and community rankings.",
      icon: Trophy,
    },
    {
      title: "Progress Photos & Measurements",
      desc: "Securely document body transformations with before & after photo comparisons and body metric logs.",
      icon: Camera,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm font-bold">
              For Gym Members & Athletes
            </span>
            <h1 className="text-5xl font-extrabold text-white">Your Ultimate Personal Fitness Companion</h1>
            <p className="text-lg text-white/70">
              Transform your workouts and diet tracking into an engaging, gamified experience.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-16">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold text-white">{f.title}</h3>
                  <p className="text-white/70 text-sm leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="text-center">
            <Link
              href="/pricing"
              className="inline-flex items-center justify-center px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-base shadow-xl shadow-blue-600/30"
            >
              Download Member App Free
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
