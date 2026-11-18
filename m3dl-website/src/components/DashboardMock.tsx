import { Users, Wallet, TrendingUp, Bell } from "lucide-react";

const bars = [38, 55, 42, 70, 58, 84, 66, 92, 74, 88, 62, 96];

/**
 * موك لوحة تحكم مالك الجيم — نوافذ وإحصائيات ورسم أعمدة.
 */
export function DashboardMock() {
  return (
    <div className="window w-full">
      <div className="window-bar">
        <span className="dot bg-[#ff5f57]" />
        <span className="dot bg-[#febc2e]" />
        <span className="dot bg-[#28c840]" />
        <div className="mx-auto flex items-center gap-2 rounded-full border border-white/8 bg-black/30 px-4 py-1 text-[11px] text-white/55">
          <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
          m3dl.vercel.app / لوحة المالك
        </div>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <div className="hidden w-14 shrink-0 flex-col items-center gap-4 border-l border-white/[0.06] py-5 sm:flex">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={`h-8 w-8 rounded-xl ${i === 0 ? "bg-gradient-to-br from-violet-500 to-blue-500" : "bg-white/[0.06]"}`}
            />
          ))}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-display text-base font-extrabold text-white">لوحة الجيم</p>
              <p className="text-[11px] text-white/55">نظرة عامة على أداء هذا الشهر</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white/70">
              <Bell className="h-3.5 w-3.5" />
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />3 جديدة
            </span>
          </div>

          {/* Stat cards */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            {[
              { icon: <Users className="h-4 w-4" />, label: "متدربي نشطين", value: "128", up: "+12" },
              { icon: <Wallet className="h-4 w-4" />, label: "إيراد الشهر", value: "48.5K", up: "+18%" },
              { icon: <TrendingUp className="h-4 w-4" />, label: "نسبة التجديد", value: "87%", up: "+4%" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/8 bg-white/[0.04] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-violet-300">{s.icon}</span>
                  <span className="rounded-full bg-lime-400/10 px-2 py-0.5 text-[10px] font-bold text-lime-300">
                    {s.up}
                  </span>
                </div>
                <p className="font-display text-xl font-black text-white">{s.value}</p>
                <p className="text-[10px] text-white/55">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Chart */}
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-[13px] font-extrabold text-white">الإيرادات — آخر 12 شهرًا</p>
              <div className="flex items-center gap-1.5 text-[10px] text-white/55">
                <span className="h-2 w-2 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
               2026
              </div>
            </div>
            <div className="flex h-24 items-end gap-1.5" dir="ltr">
              {bars.map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-md bg-gradient-to-t from-violet-600/60 to-cyan-400/90 transition-all"
                  style={{ height: `${h}%`, opacity: 0.55 + (i / bars.length) * 0.45 }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
