import { Check, Ban, Flame, MessageCircle, UtensilsCrossed } from "lucide-react";

/**
 * موك تطبيق معضل — شاشة "فحص الوجبات" اليومية.
 * مبني بالكود بالكامل (بدون صور) عشان يفضل حادّ على كل الشاشات.
 */
export function PhoneMock() {
  return (
    <div className="phone h-[580px]">
      <div className="phone-screen">
        <div className="phone-notch" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-2 pb-4">
          <div>
            <p className="text-[11px] font-medium text-white/45">مساء الخير</p>
            <p className="font-display text-lg font-extrabold text-white">محمود 👋</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-sm font-black text-white">
            م
          </div>
        </div>

        {/* Progress ring */}
        <div className="mx-5 mb-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center gap-4">
            <div
              className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full"
              style={{
                background:
                  "conic-gradient(#c8ff4d 0% 72%, rgba(255,255,255,0.08) 72% 100%)",
              }}
            >
              <div className="flex h-[56px] w-[56px] flex-col items-center justify-center rounded-full bg-[#0b1120]">
                <span className="font-display text-base font-black text-white">72%</span>
              </div>
            </div>
            <div className="space-y-1">
              <p className="font-display text-sm font-extrabold text-white">التزام اليوم</p>
              <p className="text-[11px] leading-snug text-white/50">
               5 من 7 وجبات متسجّلة
                <br />
                فاضلت وجبتين وأدوّنهم 💪
              </p>
            </div>
          </div>
        </div>

        {/* Meal check card */}
        <div className="mx-5 rounded-3xl border border-violet-400/25 bg-gradient-to-b from-violet-500/15 to-transparent p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/25 text-violet-300">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-[13px] font-extrabold text-white">فحص الغداء</p>
                <p className="text-[10px] text-white/45">الموعد: 1:30 ظهراً</p>
              </div>
            </div>
            <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-300">
              اتأخّر 15 د
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <span className="flex items-center justify-center gap-1 rounded-xl bg-lime-400/15 py-2.5 text-[11px] font-extrabold text-lime-300">
              <Check className="h-3.5 w-3.5" /> أكلتها
            </span>
            <span className="flex items-center justify-center gap-1 rounded-xl bg-rose-400/15 py-2.5 text-[11px] font-extrabold text-rose-300">
              <Ban className="h-3.5 w-3.5" /> عكيت
            </span>
            <span className="flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] py-2.5 text-[11px] font-bold text-white/55">
              سكيب
            </span>
          </div>
        </div>

        {/* Macros */}
        <div className="mx-5 mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "سعرات", value: "1,840", color: "text-orange-300", icon: <Flame className="h-3.5 w-3.5" /> },
            { label: "بروتين", value: "128 ج", color: "text-cyan-300", icon: null },
            { label: "مياه", value: "2.1 ل", color: "text-blue-300", icon: null },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl border border-white/8 bg-white/[0.04] px-3 py-2.5 text-center">
              <p className={`font-display text-[13px] font-black ${m.color}`}>{m.value}</p>
              <p className="text-[10px] text-white/40">{m.label}</p>
            </div>
          ))}
        </div>

        {/* Chat teaser */}
        <div className="mx-5 mt-4 flex items-center gap-2.5 rounded-2xl border border-white/8 bg-white/[0.04] p-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-300">
            <MessageCircle className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-white/85">كابتن أحمد</p>
            <p className="truncate text-[10px] text-white/45">ممتاز! 82 كيلو — النزول ماشي كويس 🔥</p>
          </div>
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-lime-400 text-[10px] font-black text-[#0b1405]">
            2
          </span>
        </div>

        {/* Tab bar */}
        <div className="mt-auto grid grid-cols-4 border-t border-white/8 bg-[#080d18]/80 px-2 py-3">
          {[
            { label: "الرئيسية", active: true },
            { label: "وجباتي", active: false },
            { label: "الدردشة", active: false },
            { label: "حسابي", active: false },
          ].map((t) => (
            <div key={t.label} className="text-center">
              <span
                className={`mx-auto mb-1 block h-1.5 w-1.5 rounded-full ${
                  t.active ? "bg-lime-400" : "bg-white/15"
                }`}
              />
              <p className={`text-[10px] font-bold ${t.active ? "text-white" : "text-white/35"}`}>
                {t.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
