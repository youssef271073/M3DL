import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";

export const metadata: Metadata = {
  title: "Pricing — Transparent & Scalable Plans",
  description: "Explore M3DL pricing plans: Starter (100% Free), Professional, and Enterprise multi-branch solution.",
};

export default function PricingPage() {
  const plans = [
    {
      name: "Starter (Single Gym)",
      desc: "For single-branch local gyms & independent coaches.",
      price: "$0",
      period: "Free Forever",
      highlight: true,
      badge: "Popular Free Plan",
      features: [
        "Unlimited Gym Members & Trainees",
        "Coach & Staff Assignments",
        "Equipment & Maintenance Tracking",
        "Vodafone Cash & InstaPay Support",
        "Member Mobile App Access",
        "Basic Financial Reporting",
      ],
      buttonText: "Start Free",
      href: "/contact",
    },
    {
      name: "Professional",
      desc: "For growing gyms & professional online coaches.",
      price: "$99",
      period: "per month",
      highlight: false,
      features: [
        "Up to 500 Active Trainees",
        "Up to 10 Personal Coaches",
        "Progressive Overload AI Suggestions",
        "Advanced Hypertrophy Analytics",
        "Automated Payment AI Verification",
        "Priority Customer Support",
      ],
      buttonText: "Start Free Trial",
      href: "/contact",
    },
    {
      name: "Enterprise (Multi-Branch)",
      desc: "For multi-branch gym chains & enterprise operations.",
      price: "$149",
      period: "per branch / month",
      highlight: false,
      features: [
        "Multi-Branch Centralized Oversight",
        "Anti-Fraud & Cash Leakage Prevention",
        "Custom Branded Mobile App",
        "Dedicated Account Manager",
        "24/7 Priority Support",
        "Custom Data Integrations",
      ],
      buttonText: "Contact Sales",
      href: "/contact",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <h1 className="text-5xl font-extrabold text-white">Transparent, Scalable Pricing</h1>
            <p className="text-lg text-white/70">
              Start 100% free with a single-branch gym account, and scale as your fitness business grows.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {plans.map((plan, i) => (
              <div
                key={i}
                className={`rounded-3xl p-8 flex flex-col relative transition-all ${
                  plan.highlight
                    ? "bg-gradient-to-b from-blue-950/60 to-[#0c1830] border-2 border-blue-500 shadow-2xl shadow-blue-500/20"
                    : "bg-white/[0.03] border border-white/10 hover:border-white/20"
                }`}
              >
                {plan.badge && (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-bold px-4 py-1 rounded-full uppercase tracking-wider">
                    {plan.badge}
                  </span>
                )}

                <h3 className="text-2xl font-bold text-white">{plan.name}</h3>
                <p className="text-sm text-white/60 mt-2 min-h-[40px]">{plan.desc}</p>

                <div className="my-6">
                  <span className="text-5xl font-extrabold text-white">{plan.price}</span>
                  <span className="text-sm text-white/60 ml-2">{plan.period}</span>
                </div>

                <ul className="space-y-3.5 mb-8 flex-1 border-t border-white/10 pt-6">
                  {plan.features.map((f, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-sm text-white/80">
                      <Check className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={plan.href}
                  className={`w-full py-3.5 rounded-full font-bold text-center text-sm transition-all ${
                    plan.highlight
                      ? "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30"
                      : "bg-white/10 hover:bg-white/20 text-white border border-white/10"
                  }`}
                >
                  {plan.buttonText}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
