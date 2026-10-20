"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, ArrowLeft } from "lucide-react";
import { Logo } from "./Logo";

const navLinks = [
  { name: "المميزات", href: "/features" },
  { name: "للمتدربين", href: "/members" },
  { name: "للكباتن", href: "/coaches" },
  { name: "للملاك", href: "/owners" },
  { name: "الأسعار", href: "/pricing" },
  { name: "من نحن", href: "/about" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#05070d]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="التنقل الرئيسي">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="relative text-sm font-bold text-white/65 transition-colors hover:text-white after:absolute after:-bottom-1.5 after:right-0 after:h-[2px] after:w-0 after:rounded-full after:bg-gradient-to-l after:from-violet-400 after:to-cyan-400 after:transition-all after:duration-300 hover:after:w-full"
            >
              {l.name}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="https://m3dl.vercel.app"
            className="text-sm font-bold text-white/70 transition-colors hover:text-white"
          >
            تسجيل الدخول
          </Link>
          <Link href="https://m3dl.vercel.app/portal.html" className="btn btn-lime btn-sm">
            ابدأ مجاناً
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-white lg:hidden"
          aria-label="فتح القائمة"
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="overflow-hidden border-t border-white/[0.06] bg-[#070b13]/95 lg:hidden"
          >
            <nav className="space-y-1 px-4 py-4">
              {navLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-4 py-3 text-base font-bold text-white/80 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {l.name}
                </Link>
              ))}
              <div className="flex flex-col gap-3 pt-3">
                <Link
                  href="https://m3dl.vercel.app"
                  className="btn btn-ghost w-full"
                  onClick={() => setOpen(false)}
                >
                  تسجيل الدخول
                </Link>
                <Link
                  href="https://m3dl.vercel.app/portal.html"
                  className="btn btn-lime w-full"
                  onClick={() => setOpen(false)}
                >
                  ابدأ مجاناً
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
