import Link from "next/link";
import { Dumbbell } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-[#0c1830] border-t border-white/10 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
          {/* Brand Col */}
          <div className="space-y-4">
            <Link href="/" className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <Dumbbell className="w-5 h-5" />
              </div>
              <span className="text-xl font-extrabold text-white">M3DL</span>
            </Link>
            <p className="text-sm text-white/60 leading-relaxed">
              The ultimate unified platform connecting Gym Owners, Coaches, and Members in a seamless athletic ecosystem.
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Product</h3>
            <ul className="space-y-2.5 text-sm text-white/60">
              <li><Link href="/features" className="hover:text-white transition-colors">Features</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
              <li><Link href="/screenshots" className="hover:text-white transition-colors">Screenshots</Link></li>
            </ul>
          </div>

          {/* Solutions */}
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Solutions</h3>
            <ul className="space-y-2.5 text-sm text-white/60">
              <li><Link href="/owners" className="hover:text-white transition-colors">Gym Owners</Link></li>
              <li><Link href="/coaches" className="hover:text-white transition-colors">Personal Coaches</Link></li>
              <li><Link href="/members" className="hover:text-white transition-colors">Gym Members</Link></li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Company</h3>
            <ul className="space-y-2.5 text-sm text-white/60">
              <li><Link href="/about" className="hover:text-white transition-colors">About Us</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-white/40">
          <p>© {new Date().getFullYear()} M3DL Platform. All rights reserved.</p>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-white/80">Privacy</Link>
            <Link href="/terms" className="hover:text-white/80">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
