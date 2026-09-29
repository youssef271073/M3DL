import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, TrendingUp, Cpu, Lock, CheckCircle2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Gym Owners — Maximize Revenue & Control",
  description: "Learn how M3DL empowers gym owners to eliminate cash leakage, control multiple branches, and boost member retention.",
};

export default function OwnersPage() {
  const benefits = [
    {
      title: "Eliminate Cash Leakage & Fraud",
      desc: "Centralized payment processing with automated receipt validation prevents unauthorized check-ins and counter theft.",
    },
    {
      title: "Multi-Branch Management",
      desc: "Monitor attendance, branch revenue, coach performance, and equipment status across all locations from one dashboard.",
    },
    {
      title: "Automated Financial Analytics",
      desc: "Real-time reports on monthly recurring revenue (MRR), subscription renewals, pending approvals, and refund requests.",
    },
    {
      title: "Custom Branded Experience",
      desc: "Offer your members a modern mobile application experience tailored with your gym's brand identity.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm font-bold">
              For Gym Owners & Enterprise Chains
            </span>
            <h1 className="text-5xl font-extrabold text-white">Streamline Operations & Multiply Gym Revenue</h1>
            <p className="text-lg text-white/70">
              Replace outdated paper logs and disjointed software with a unified, high-security management system.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-20">
            {benefits.map((b, i) => (
              <div key={i} className="p-8 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-blue-400 flex-shrink-0" />
                  <h3 className="text-2xl font-bold text-white">{b.title}</h3>
                </div>
                <p className="text-white/70 text-sm leading-relaxed pl-9">{b.desc}</p>
              </div>
            ))}
          </div>

          {/* CTA Box */}
          <div className="p-12 rounded-3xl bg-gradient-to-r from-blue-900/40 via-blue-600/20 to-purple-900/40 border border-blue-500/30 text-center space-y-6">
            <h2 className="text-3xl font-extrabold text-white">Single Branch Gyms Get M3DL 100% Free Forever</h2>
            <p className="text-white/70 max-w-2xl mx-auto">
              No hidden fees, no credit card required. Upgrade to multi-branch Enterprise only when you scale.
            </p>
            <div className="pt-4">
              <Link
                href="/pricing"
                className="px-8 py-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-base shadow-xl shadow-blue-600/30"
              >
                Claim Free Gym Account
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
