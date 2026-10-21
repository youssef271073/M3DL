import { Users, ClipboardList, MessageCircle, TrendingUp, Flame, CalendarCheck } from "lucide-react";

const adherence = [72, 85, 78, 90, 66, 88, 94, 81, 76, 92, 87, 96];

/**
 * موك لوحة تحكم الكابتن — متدربيه وخططه ورسائله والتزام متدربيه.
 * (لوحة المالك موجودة لوحدها في DashboardMock — ما بتتلبسش هنا.)
 */
export function CoachDashboardMock() {
  return (
    <div className="window w-full">
      <div className="window-bar">
        <span className="dot bg-[#ff5f57]" />
        <span className="dot bg-[#febc2e]" />
        <span className="dot bg-[#28c840]" />
        <div className="mx-auto flex items-center gap-2 rounded-full border border-white/8 bg-black/30 px-4 py-1 text-[11px] text-white/45">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
          m3dl.vercel.app / لوحة الكابتن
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
              <p className="font-display text-base font-extrabold text-white">لوحة الكابتن</p>
              <p className="text-[11px] text-white/40">متدربيك وخططك والتزامهم</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white/70">
              <CalendarCheck className="h-3.5 w-3.5" />
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />2 مواعيد اليوم
            </span>
          </div>

          {/* Stat cards */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            {[
              { icon: <Users className="h-4 w-4" />, label: "متدربيني", value: "24", up: "+3" },
              { icon: <ClipboardList className="h-4 w-4" />, label: "خطط نشطة", value: "18", up: "+2" },
              { icon: <Flame className="h-4 w-4" />, label: "سلسلة الالتزام", value: "12 يوم", up: "+4" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/8 bg-white/[0.04] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-violet-300">{s.icon}</span>
                  <span className="rounded-full bg-lime-400/10 px-2 py-0.5 text-[10px] font-bold text-lime-300">
                    {s.up}
                  </span>
                </div>
                <p className="font-display text-xl font-black text-white">{s.value}</p>
                <p className="text-[10px] text-white/40">{s.label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 lg:grid-cols-5">
            {/* Trainee list */}
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 lg:col-span-2">
              <p className="mb-3 font-display text-[13px] font-extrabold text-white">متدرّبوك</p>
              <div className="space-y-2">
                {[
                  { name: "أحمد م.", state: "التزم اليوم", ok: true },
                  { name: "سارة ك.", state: "مفلتش الأكل", ok: false },
                  { name: "يوسف ر.", state: "التزم اليوم", ok: true },
                ].map((t) => (
                  <div key={t.name} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2">
                    <span className="text-[12px] font-bold text-white/80">{t.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        t.ok ? "bg-lime-400/10 text-lime-300" : "bg-rose-400/10 text-rose-300"
                      }`}
                    >
                      {t.state}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Adherence chart */}
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 lg:col-span-3">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-display text-[13px] font-extrabold text-white">التزام المتدربين</p>
                <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                  <TrendingUp className="h-3 w-3" />
                  آخر 12 أسبوع
                </div>
              </div>
              <div className="flex h-20 items-end gap-1" dir="ltr">
                {adherence.map((h, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t-md bg-gradient-to-t from-violet-600/60 to-cyan-400/90 transition-all"
                    style={{ height: `${h}%`, opacity: 0.55 + (i / adherence.length) * 0.45 }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Messages strip */}
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
            <MessageCircle className="h-4 w-4 shrink-0 text-violet-300" />
            <span className="truncate text-[12px] text-white/60">
              أحمد م: وصلني تمرين أمس، حسّيت بحلوة — أنا جاهز ل-session يوم Thursday.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
