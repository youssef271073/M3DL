import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import { 
  Building2, 
  Users, 
  UserCheck, 
  Dumbbell, 
  Apple, 
  CalendarCheck, 
  CreditCard, 
  Trophy, 
  BarChart3, 
  Sparkles 
} from "lucide-react";

export const metadata: Metadata = {
  title: "Features — Complete Platform Capabilities",
  description: "Discover all 10 core features of M3DL: Gym Management, Coach Portal, Workout Builder, AI Recommendations, and Financial Analytics.",
};

export default function FeaturesPage() {
  const featureCards = [
    {
      title: "Gym Management",
      desc: "Full multi-branch oversight, staff role assignments, equipment maintenance logs, and capacity tracking.",
      icon: Building2,
    },
    {
      title: "Coach Management",
      desc: "Assign trainees, set coaching caps, monitor coach performance metrics, and handle volunteer coach applications.",
      icon: Users,
    },
    {
      title: "Member Management",
      desc: "Comprehensive trainee profiles, attendance records, subscription statuses, and medical/experience histories.",
      icon: UserCheck,
    },
    {
      title: "Workout Tracking",
      desc: "Real-time logging of sets, reps, weight, RPE, and Progressive Overload calculations with warm-up guidance.",
      icon: Dumbbell,
    },
    {
      title: "Nutrition Tracking",
      desc: "Calorie & macro goal tracking (Protein, Carbs, Fats), daily water intake logging, and meal skip reasoning.",
      icon: Apple,
    },
    {
      title: "Attendance",
      desc: "Automated check-ins, workout session timers, scheduled reminders, and compliance logging.",
      icon: CalendarCheck,
    },
    {
      title: "Payments",
      desc: "Vodafone Cash & InstaPay integration with automated AI receipt status verification and refund request tracking.",
      icon: CreditCard,
    },
    {
      title: "Leaderboards",
      desc: "Gamified workout streaks, achievements, consistency scores, and competitive community rankings.",
      icon: Trophy,
    },
    {
      title: "Analytics",
      desc: "In-depth revenue summaries, churn analytics, muscle hypertrophy progress charts, and weekly reports.",
      icon: BarChart3,
    },
    {
      title: "AI Features",
      desc: "Smart weight progression suggestions, receipt OCR verification, and customized training recommendations.",
      icon: Sparkles,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <h1 className="text-5xl font-extrabold text-white">Comprehensive Platform Features</h1>
            <p className="text-lg text-white/70">
              Everything you need to run a modern gym, train clients effectively, and track personal fitness goals.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {featureCards.map((feature, i) => {
              const Icon = feature.icon;
              return (
                <div
                  key={i}
                  className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 hover:border-blue-500/50 transition-all space-y-4 group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                    <Icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-2xl font-bold text-white">{feature.title}</h3>
                  <p className="text-white/70 text-sm leading-relaxed">{feature.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
