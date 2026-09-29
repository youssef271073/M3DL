import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Hero } from "@/components/Hero";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { FAQ } from "@/components/FAQ";
import Link from "next/link";
import { Building2, Users, Dumbbell, Zap, TrendingUp, ShieldCheck, Award, Sparkles } from "lucide-react";

export default function Home() {
  const homeFaq = [
    {
      question: "What is M3DL?",
      answer: "M3DL is an all-in-one athletic management platform that connects Gym Owners, Personal Coaches, and Trainees in one high-performance ecosystem.",
    },
    {
      question: "Can I manage multiple gym branches?",
      answer: "Yes! M3DL Enterprise supports multi-branch operations with centralized financial reporting, coach assignment, and fraud prevention.",
    },
    {
      question: "Does M3DL support local payment methods?",
      answer: "Absolutely. M3DL integrates seamlessly with local digital wallets like Vodafone Cash and InstaPay, complete with automated receipt verification.",
    },
    {
      question: "Is there a free plan available?",
      answer: "Yes, single-branch gyms and independent coaches can start completely free of charge.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1">
        <Hero />

        {/* Stats Section */}
        <section className="py-16 bg-[#0c1830]/60 border-y border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div className="space-y-2">
              <AnimatedCounter end={500} suffix="+" />
              <p className="text-sm font-semibold text-white/60 uppercase tracking-wider">Active Gyms</p>
            </div>
            <div className="space-y-2">
              <AnimatedCounter end={12000} suffix="+" />
              <p className="text-sm font-semibold text-white/60 uppercase tracking-wider">Active Trainees</p>
            </div>
            <div className="space-y-2">
              <AnimatedCounter end={450} suffix="+" />
              <p className="text-sm font-semibold text-white/60 uppercase tracking-wider">Certified Coaches</p>
            </div>
            <div className="space-y-2">
              <AnimatedCounter end={98} suffix="%" />
              <p className="text-sm font-semibold text-white/60 uppercase tracking-wider">Retention Rate</p>
            </div>
          </div>
        </section>

        {/* Audience Segment Highlights */}
        <section className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <h2 className="text-4xl font-extrabold text-white">Built for the Entire Fitness Ecosystem</h2>
            <p className="text-white/70 text-lg">Tailored workflows and interfaces designed specifically for every stakeholder.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Gym Owners */}
            <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 hover:border-blue-500/50 transition-all space-y-4 group">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                <Building2 className="w-7 h-7" />
              </div>
              <h3 className="text-2xl font-bold text-white">Gym Owners</h3>
              <p className="text-white/70 text-sm leading-relaxed">
                Automate branch management, eliminate cash leakages, track equipment maintenance, and monitor financial analytics in real-time.
              </p>
              <Link href="/owners" className="inline-flex items-center text-sm font-bold text-blue-400 hover:text-blue-300">
                Explore Owner Features →
              </Link>
            </div>

            {/* Coaches */}
            <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 hover:border-blue-500/50 transition-all space-y-4 group">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="text-2xl font-bold text-white">Personal Coaches</h3>
              <p className="text-white/70 text-sm leading-relaxed">
                Build custom workout & diet plans, monitor Progressive Overload, manage trainee compliance, and receive verified reviews.
              </p>
              <Link href="/coaches" className="inline-flex items-center text-sm font-bold text-blue-400 hover:text-blue-300">
                Explore Coach Tools →
              </Link>
            </div>

            {/* Members */}
            <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 hover:border-blue-500/50 transition-all space-y-4 group">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                <Dumbbell className="w-7 h-7" />
              </div>
              <h3 className="text-2xl font-bold text-white">Gym Members</h3>
              <p className="text-white/70 text-sm leading-relaxed">
                Log weights & reps, track daily nutrition & water intake, compete on leaderboards, and maintain workout streaks.
              </p>
              <Link href="/members" className="inline-flex items-center text-sm font-bold text-blue-400 hover:text-blue-300">
                Explore Member Experience →
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="py-24 bg-[#0c1830]/40 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
              <h2 className="text-4xl font-extrabold text-white">Frequently Asked Questions</h2>
              <p className="text-white/70 text-lg">Everything you need to know about M3DL platform.</p>
            </div>
            <FAQ items={homeFaq} />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
