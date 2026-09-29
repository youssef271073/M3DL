import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "M3DL platform privacy policy regarding data collection and user protection.",
};

export default function PrivacyPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#08101f]">
      <Navbar />
      <main className="flex-1 py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 text-white/80">
        <h1 className="text-4xl font-extrabold text-white">Privacy Policy</h1>
        <p className="text-sm text-white/60">Last Updated: July 30, 2026</p>
        <div className="space-y-6 text-sm leading-relaxed border-t border-white/10 pt-6">
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-white">1. Information We Collect</h2>
            <p>We collect information provided directly by users during registration, gym management setup, workout logging, and payment submission.</p>
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-white">2. Use of Information</h2>
            <p>Your data is strictly utilized to provide workout tracking, nutrition monitoring, gym branch management, and automated subscription processing.</p>
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-white">3. Data Protection & Security</h2>
            <p>All stored personal information and activity logs are protected with industrial-grade encryption standards and access controls.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
