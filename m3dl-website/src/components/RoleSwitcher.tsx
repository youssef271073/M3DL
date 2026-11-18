"use client";

import { useState } from "react";
import Link from "next/link";
import { Dumbbell, Users, Building2, ShieldCheck, ArrowLeft } from "lucide-react";

/**
 * تبديل الأدوار في الهيرو — بديل كتلة الهاتف.
 * تبويب واحد لكل دور (متدرب / كابتن / مالك جيم) مع أهم 3 نقاط
 * وCTA لصفحة الدور. نفس الحقائق الموجودة في قسم «البوابات الثلاث»
 * بالصفحة الرئيسية — بلا أي بيانات جديدة.
 */
const roles = [
  {
    id: "trainee",
    tabLabel: "أنا متدرب",
    title: "للمتدرب",
    icon: Dumbbell,
    href: "/members",
    accent: "190, 242, 100",
    iconClass: "text-lime-300",
    gradient:
      "linear-gradient(165deg, rgba(190, 242, 100, 0.13) 0%, rgba(16, 185, 129, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    points: [
      "خطة وجبات مخصصة من كابتنك",
      "تسجيل يومي للوجبات ومتابعة الالتزام",
      "متابعة الوزن والقياسات لحظة بلحظة",
    ],
  },
  {
    id: "coach",
    tabLabel: "أنا كابتن",
    title: "للكابتن",
    icon: Users,
    href: "/coaches",
    accent: "167, 139, 250",
    iconClass: "text-violet-300",
    gradient:
      "linear-gradient(165deg, rgba(167, 139, 250, 0.15) 0%, rgba(59, 130, 246, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    points: [
      "لوحة لكل متدربيك وأدائهم",
      "خطط وجبات وجداول تمارين",
      "تنبيهات عند تأخر تسجيل الوجبات",
    ],
  },
  {
    id: "owner",
    tabLabel: "عندي جيم",
    title: "لمالك الجيم",
    icon: Building2,
    href: "/owners",
    accent: "34, 211, 238",
    iconClass: "text-cyan-300",
    gradient:
      "linear-gradient(165deg, rgba(34, 211, 238, 0.13) 0%, rgba(59, 130, 246, 0.07) 42%, rgba(6, 10, 18, 0.12) 100%)",
    points: [
      "إدارة الاشتراكات ومواعيد التجديد",
      "إيرادات وتكلفة بأرقام واضحة",
      "إدارة الكباتن والفروع من مكان واحد",
    ],
  },
];

export function RoleSwitcher() {
  const [active, setActive] = useState(roles[0].id);

  return (
    <div className="w-full max-w-lg">
      <p className="mb-3 text-center text-sm font-bold text-white/50 lg:text-right">
        إنت مين في الجيم؟
      </p>

      <div
        role="tablist"
        aria-label="اختر دورك في الجيم"
        className="flex gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5 backdrop-blur"
      >
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            id={`hero-tab-${r.id}`}
            aria-selected={active === r.id}
            aria-controls={`hero-panel-${r.id}`}
            onClick={() => setActive(r.id)}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1.5 py-2.5 text-[12px] font-extrabold transition sm:px-3 sm:text-sm ${
              active === r.id
                ? "text-white"
                : "text-white/50 hover:bg-white/[0.05] hover:text-white/85"
            }`}
            style={
              active === r.id
                ? {
                    background: `rgba(${r.accent}, 0.14)`,
                    boxShadow: `inset 0 0 0 1px rgba(${r.accent}, 0.32)`,
                  }
                : undefined
            }
          >
            <r.icon
              className={`hidden h-4 w-4 sm:block ${
                active === r.id ? r.iconClass : "text-white/40"
              }`}
            />
            {r.tabLabel}
          </button>
        ))}
      </div>

      {roles.map((r) => (
        <div
          key={r.id}
          role="tabpanel"
          id={`hero-panel-${r.id}`}
          aria-labelledby={`hero-tab-${r.id}`}
          hidden={active !== r.id}
        >
          {active === r.id && (
            <div
              className="card tab-fade relative mt-3 overflow-hidden p-6 sm:p-7"
              style={{ background: r.gradient }}
            >
              <span
                className="pointer-events-none absolute inset-x-8 top-0 h-px"
                style={{
                  background: `linear-gradient(90deg, transparent, rgba(${r.accent}, 0.55), transparent)`,
                }}
              />
              <div className="mb-4 flex items-center gap-3">
                <span
                  className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border"
                  style={{
                    background: `rgba(${r.accent}, 0.10)`,
                    borderColor: `rgba(${r.accent}, 0.28)`,
                  }}
                >
                  <r.icon className={`h-6 w-6 ${r.iconClass}`} />
                </span>
                <h2 className="font-display text-xl font-black text-white sm:text-2xl">
                  {r.title}
                </h2>
              </div>
              <ul className="space-y-2.5">
                {r.points.map((p) => (
                  <li
                    key={p}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-white/70"
                  >
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: `rgba(${r.accent}, 0.65)` }}
                    />
                    {p}
                  </li>
                ))}
              </ul>
              <Link
                href={r.href}
                prefetch={false}
                className="mt-5 inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-white/85 transition-all hover:gap-3 hover:text-white"
              >
                اكتشف التفاصيل
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
      ))}

    </div>
  );
}
