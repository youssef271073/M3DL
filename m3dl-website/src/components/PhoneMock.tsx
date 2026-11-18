import {
  Check,
  Ban,
  Flame,
  MessageCircle,
  UtensilsCrossed,
  House,
  TrendingUp,
  ShoppingBag,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { IPHoneMock, PhoneStage } from "./IPhoneMock";

/** Bottom navigation used by the real M3DL mobile app. */
export const M3DL_TABS: { icon: LucideIcon; label: string }[] = [
  { icon: House, label: "الرئيسية" },
  { icon: TrendingUp, label: "التقدم" },
  { icon: MessageCircle, label: "الدردشة" },
  { icon: ShoppingBag, label: "المتجر" },
];

/**
 * شاشة "فحص الوجبات" — الصفحة الرئيسية لتطبيق المتدرب.
 * تُرسم داخل إطار الموبايل (بدون إطار ولا تبويبات) عشان تُستخدم
 * كشريحة، أو لوحدها في PhoneMock.
 */
export function MealCheckScreen() {
  return (
    <div className="m3dl-screen-body">
      {/* Header */}
      <div className="m3dl-pop" style={{ animationDelay: "30ms" }}>
        <div className="flex items-center justify-between px-4 pb-2 pt-1">
          <div>
            <p className="text-[10px] font-medium text-white/55">مساء الخير</p>
            <p className="font-display text-[15px] font-extrabold text-white">محمود 👋</p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-[13px] font-black text-white">
            م
          </div>
        </div>
      </div>

      {/* Progress ring */}
      <div className="m3dl-pop mx-3.5 mb-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3" style={{ animationDelay: "120ms" }}>
        <div className="flex items-center gap-3">
          <div
            className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full"
            style={{
              background:
                "conic-gradient(#c8ff4d 0% 72%, rgba(255,255,255,0.08) 72% 100%)",
            }}
          >
            <div className="flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full bg-[#0b1120]">
              <span className="font-display text-sm font-black text-white">72%</span>
            </div>
          </div>
          <div className="space-y-1">
            <p className="font-display text-[13px] font-extrabold text-white">التزام اليوم</p>
            <p className="text-[11px] leading-snug text-white/50">
              5 من 7 وجبات متسجّلة
              <br />
              فاضلت وجبتين وأدوّنهم 💪
            </p>
          </div>
        </div>
      </div>

      {/* Meal check card */}
      <div className="m3dl-pop mx-3.5 rounded-2xl border border-violet-400/25 bg-gradient-to-b from-violet-500/15 to-transparent p-3" style={{ animationDelay: "210ms" }}>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7.5 w-7.5 items-center justify-center rounded-xl bg-violet-500/25 text-violet-300">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-[13px] font-extrabold text-white">فحص الغداء</p>
              <p className="text-[10px] text-white/55">الموعد: 1:30 ظهراً</p>
            </div>
          </div>
          <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-300">
            اتأخّر 15 د
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <span className="flex items-center justify-center gap-1 rounded-xl bg-lime-400/15 py-2 text-[10.5px] font-extrabold text-lime-300">
            <Check className="h-3.5 w-3.5" /> أكلتها
          </span>
          <span className="flex items-center justify-center gap-1 rounded-xl bg-rose-400/15 py-2 text-[10.5px] font-extrabold text-rose-300">
            <Ban className="h-3.5 w-3.5" /> عكيت
          </span>
          <span className="flex items-center justify-center rounded-xl bg-white/[0.06] py-2 text-[10.5px] font-bold text-white/55">
            سكيب
          </span>
        </div>
      </div>

      {/* Macros */}
      <div className="m3dl-pop mx-3.5 mt-2.5 grid grid-cols-3 gap-1.5" style={{ animationDelay: "300ms" }}>
        {[
          { label: "سعرات", value: "1,840", color: "text-orange-300", icon: <Flame className="h-3.5 w-3.5" /> },
          { label: "بروتين", value: "128 ج", color: "text-cyan-300", icon: null },
          { label: "مياه", value: "2.1 ل", color: "text-blue-300", icon: null },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-white/8 bg-white/[0.04] px-2.5 py-2 text-center">
            <p className={`font-display text-[13px] font-black ${m.color}`}>{m.value}</p>
            <p className="text-[10px] text-white/55">{m.label}</p>
          </div>
        ))}
      </div>

      {/* Chat teaser */}
      <div className="m3dl-pop mx-3.5 mt-2.5 flex items-center gap-2.5 rounded-xl border border-white/8 bg-white/[0.04] p-2.5" style={{ animationDelay: "390ms" }}>
        <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-300">
          <MessageCircle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold text-white/85">كابتن أحمد</p>
          <p className="truncate text-[10px] text-white/55">ممتاز! 82 كيلو — النزول ماشي كويس 🔥</p>
        </div>
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-lime-400 text-[10px] font-black text-[#0b1405]">
          2
        </span>
      </div>
    </div>
  );
}

/**
 * PhoneMock — iPhone frame with the real "فحص الوجبات" screen.
 * Static single-screen app mock (no slideshow logic).
 */
export function PhoneMock() {
  return (
    <PhoneStage>
      <IPHoneMock screen={<MealCheckScreen />} tabs={M3DL_TABS} activeTab={0} />
    </PhoneStage>
  );
}
