import Link from "next/link";
import { Logo } from "./Logo";
import { Heart } from "lucide-react";

const cols = [
  {
    title: "المنصة",
    links: [
      { name: "المميزات", href: "/features" },
      { name: "الأسعار", href: "/pricing" },
      { name: "لقطات من التطبيق", href: "/screenshots" },
      { name: "من نحن", href: "/about" },
    ],
  },
  {
    title: "لمن؟",
    links: [
      { name: "المتدربين", href: "/members" },
      { name: "الكباتن", href: "/coaches" },
      { name: "ملاك الجيم", href: "/owners" },
    ],
  },
  {
    title: "الدعم",
    links: [
      { name: "تواصل معنا", href: "/contact" },
      { name: "الأسئلة الشائعة", href: "/#faq" },
      { name: "سياسة الخصوصية", href: "/privacy" },
      { name: "الشروط والأحكام", href: "/terms" },
      { name: "الشروط والأحكام", href: "/terms" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative border-t border-white/[0.06] bg-[#070b13]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-violet-500/60 to-transparent" />
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="space-y-5">
            <Logo />
            <p className="max-w-xs text-sm leading-relaxed text-white/55">
              منصة واحدة تجمع المتدرب والكابتن ومالك الجيم في نظام موحّد —
              اشتراكات، وجبات، متجر، دردشة، وتقارير. بتجربة ذكية وشكل يليق بيك.
            </p>
            <a
              href="https://m3dl.vercel.app/portal.html"
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-bold text-white/80 transition-colors hover:border-lime-300/40 hover:text-lime-300"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
              التطبيق يعمل الآن — جرّبه
            </a>
          </div>

          {cols.map((col) => (
            <div key={col.title}>
              <h4 className="mb-4 font-display text-base font-extrabold text-white">{col.title}</h4>
              <ul className="space-y-3">
                {col.links.map((l) => (
                  <li key={l.href + l.name}>
                    <Link
                      href={l.href}
                      className="text-sm text-white/55 transition-colors hover:text-white"
                    >
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-white/[0.06] pt-8 text-sm text-white/40 sm:flex-row">
          <p>© {new Date().getFullYear()} معضل (M3DL) — كل الحقوق محفوظة.</p>
          <p>
            <a href="tel:01279303708" className="transition-colors hover:text-white/70">01279303708</a>
            {" · "}
            <a href="mailto:m3dlapp1@gmail.com" className="transition-colors hover:text-white/70">m3dlapp1@gmail.com</a>
          </p>
          <p>
            <a href="tel:01279303708" className="transition-colors hover:text-white/70">01279303708</a>
            {" · "}
            <a href="mailto:m3dlapp1@gmail.com" className="transition-colors hover:text-white/70">m3dlapp1@gmail.com</a>
          </p>
          <p className="flex items-center gap-1.5">
            صُنع بـ <Heart className="h-4 w-4 fill-rose-400 text-rose-400" /> لمجتمع اللياقة في مصر
          </p>
        </div>
      </div>
    </footer>
  );
}
