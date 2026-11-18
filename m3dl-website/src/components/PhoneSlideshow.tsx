"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, TouchEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  Flame,
  ShoppingBag,
  MessageCircleHeart,
  PackageCheck,
} from "lucide-react";
import { MealCheckScreen, M3DL_TABS } from "./PhoneMock";
import { IPHoneMock, PhoneStage } from "./IPhoneMock";

/* ============================================================
   M3DL product slideshow — iPhone 17 Pro Max showcase.
   Transitions are pure CSS (transform + opacity, GPU-friendly);
   React only manages an enter/leave state machine + timers.
   ============================================================ */

const AUTOPLAY_MS = 5200; // time between automatic slides
const TRANSITION_MS = 700; // full transition window (visible ~620ms)
const SWIPE_THRESHOLD = 46; // px before a swipe navigates

type Slide = {
  id: string;
  tab: number;
  eyebrow: string;
  title: string;
  desc: string;
  screen: ReactNode;
};

type Nav = { from: number; to: number; dir: 1 | -1; nonce: number };

const adherenceBars = [38, 55, 42, 70, 58, 84, 66, 92, 74, 88, 62, 96];

/* ------------------------------------------------------------------ */
/* App screens (mirror the real M3DL product app)                       */
/* ------------------------------------------------------------------ */

function ProgressScreen() {
  return (
    <div className="m3dl-slide">
      <div className="m3dl-pop px-4 pt-1.5" style={{ animationDelay: "30ms" }}>
        <p className="text-[10px] font-medium text-white/55">أسبوعك الرابع 👀</p>
        <p className="font-display text-[15px] font-extrabold text-white">تقدمك بالرقم 📈</p>
      </div>

      <div className="m3dl-pop mx-3.5 mt-3 grid grid-cols-3 gap-2" style={{ animationDelay: "120ms" }}>
        {[
          { label: "الوزن", value: "82 كجم", sub: "نزل 1.4" },
          { label: "القوة", value: "+18%", sub: "من البداية" },
          { label: "الاستمرارية", value: "12 يوم", sub: "سلسلة 🔥" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/8 bg-white/[0.04] px-2 py-2 text-center">
            <p className="font-display text-[13.5px] font-black text-white">{s.value}</p>
            <p className="text-[10px] font-bold text-white/50">{s.label}</p>
            <p className="mt-0.5 text-[9px] text-lime-300/80">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="m3dl-pop mx-3.5 mt-2.5 rounded-2xl border border-white/8 bg-white/[0.04] p-3" style={{ animationDelay: "210ms" }}>
        <div className="mb-2 flex items-center justify-between">
          <p className="font-display text-[12px] font-extrabold text-white">التزام آخر 12 أسبوع</p>
          <span className="flex items-center gap-1 text-[10px] text-white/55">
            <Flame className="h-3 w-3 text-orange-400" /> 87%
          </span>
        </div>
        <div className="flex h-14 items-end gap-[3px]" dir="ltr">
          {adherenceBars.map((h, i) => (
            <div
              key={i}
              className="min-w-0 flex-1 rounded-t-[3px] bg-gradient-to-t from-violet-600/60 to-cyan-400/90"
              style={{ height: `${h}%`, opacity: 0.5 + (i / adherenceBars.length) * 0.5 }}
            />
          ))}
        </div>
      </div>

      <div className="m3dl-pop mx-3.5 mt-2.5 rounded-2xl border border-white/8 bg-white/[0.04] p-3" style={{ animationDelay: "300ms" }}>
        <div className="flex items-center justify-between">
          <p className="font-display text-[12px] font-extrabold text-white">المياه النهاردة</p>
          <p className="text-[10.5px] font-bold text-blue-300">2.1 / 3.0 لتر</p>
        </div>
        <div className="mt-2 h-[7px] overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full w-[70%] rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" />
        </div>
      </div>
    </div>
  );
}

function ChatScreen() {
  return (
    <div className="m3dl-slide">
      <div className="m3dl-pop flex items-center justify-between px-4 pt-1.5 pb-0.5" style={{ animationDelay: "30ms" }}>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-500 text-[13px] font-black text-white">
            أ
          </span>
          <div>
            <p className="font-display text-[13px] font-extrabold text-white">كابتن أحمد</p>
            <p className="flex items-center gap-1 text-[10px] font-bold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> متصل دلوقتي
            </p>
          </div>
        </div>
        <MessageCircleHeart className="h-[18px] w-[18px] text-cyan-300" />
      </div>

      <div className="m3dl-pop mt-2.5 flex justify-start px-4" style={{ animationDelay: "120ms" }}>
        <div className="max-w-[80%] rounded-2xl rounded-br-md border border-white/8 bg-white/[0.05] px-3 py-2 text-[10.5px] leading-snug text-white/85">
          ممتاز يا محمود! التزامك الأسبوع ده جامد 🔥
        </div>
      </div>
      <div className="m3dl-pop mt-2 flex justify-end px-4" style={{ animationDelay: "180ms" }}>
        <div className="max-w-[80%] rounded-2xl rounded-bl-md bg-gradient-to-br from-violet-500/80 to-blue-500/80 px-3 py-2 text-[10.5px] leading-snug text-white">
          شكراً يا كابتن 💪 هكمّل على كده
        </div>
      </div>
      <div className="m3dl-pop mt-2 flex justify-start px-4" style={{ animationDelay: "240ms" }}>
        <div className="max-w-[80%] rounded-2xl rounded-br-md border border-white/8 bg-white/[0.05] px-3 py-2 text-[10.5px] leading-snug text-white/85">
          بكرة يوم راحة — نام كويس ونرجع أقوى 🛌
        </div>
      </div>

      <div className="m3dl-pop mt-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2.5" style={{ animationDelay: "300ms" }}>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
          <p className="text-[10.5px] text-white/50">كابتن أحمد بيكتب…</p>
        </div>
      </div>
    </div>
  );
}

function StoreScreen() {
  return (
    <div className="m3dl-slide">
      <div className="m3dl-pop flex items-center justify-between px-4 pt-1.5 pb-0.5" style={{ animationDelay: "30ms" }}>
        <div>
          <p className="text-[10px] font-medium text-white/55">خصم المتجر</p>
          <p className="font-display text-[15px] font-extrabold text-white">المتجر 🛍️</p>
        </div>
        <span className="rounded-full bg-lime-400/15 px-2.5 py-1 text-[10px] font-bold text-lime-300">
          كوبون WELCOME15
        </span>
      </div>

      <div className="m3dl-pop mx-3.5 mt-3 overflow-hidden rounded-2xl border border-cyan-400/20 bg-gradient-to-b from-cyan-500/12 to-transparent" style={{ animationDelay: "120ms" }}>
        <div className="flex items-center gap-3 p-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-blue-500/20 text-cyan-300">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[12.5px] font-extrabold text-white">واي بروتين 2 كجم</p>
            <p className="text-[10px] text-white/55">بالفانيليا — توصيل خلال 24 ساعة</p>
            <div className="mt-1 flex items-center gap-1.5">
              <p className="font-display text-[13px] font-black text-lime-300">1,062 ج</p>
              <p className="text-[10px] text-white/55 line-through">1,250 ج</p>
              <span className="rounded-full bg-rose-400/15 px-2 text-[9.5px] font-bold text-rose-300">15%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="m3dl-pop mx-3.5 mt-2.5 rounded-2xl border border-white/8 bg-white/[0.04] p-3" style={{ animationDelay: "210ms" }}>
        <div className="mb-2.5 flex items-center justify-between">
          <p className="font-display text-[12px] font-extrabold text-white">تتبّع الطلب</p>
          <span className="flex items-center gap-1 rounded-full bg-cyan-400/10 px-2 py-0.5 text-[9.5px] font-bold text-cyan-300">
            <PackageCheck className="h-3 w-3" /> في الطريق 🛵
          </span>
        </div>
        <div className="flex items-center justify-between">
          {["تأكيد", "تجهيز", "توصيل", "استلام"].map((step, i) => (
            <div key={step} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[8.5px] ${
                  i <= 2 ? "bg-cyan-400/20 text-cyan-300" : "border border-white/15 bg-white/[0.04] text-white/55"
                }`}
              >
                {i <= 2 ? "✓" : i + 1}
              </span>
              <span className={`text-[8.5px] ${i <= 2 ? "font-bold text-white/75" : "text-white/55"}`}>{step}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full w-[72%] rounded-full bg-gradient-to-r from-cyan-400 to-violet-500" />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The slideshow                                                        */
/* ------------------------------------------------------------------ */

export function PhoneSlideshow({ overlay }: { overlay?: ReactNode }) {
  const slides: Slide[] = [
    {
      id: "meal-check",
      tab: 0,
      eyebrow: "للمتدرب",
      title: "فحص وجباتك اليومي",
      desc: "سجّل وجبتك بلمسة — والكابتن يبقى على طول الخط.",
      screen: <MealCheckScreen />,
    },
    {
      id: "progress",
      tab: 1,
      eyebrow: "للمتدرب",
      title: "تقدمك كله رقم",
      desc: "وزنك، قوتك، والتزامك — لحظة بلحظة من غير حسابات.",
      screen: <ProgressScreen />,
    },
    {
      id: "chat",
      tab: 2,
      eyebrow: "تواصل مباشر",
      title: "كابتنك على طول الخط",
      desc: "رسايل وصور وتحفيز — على مدار اليوم.",
      screen: <ChatScreen />,
    },
    {
      id: "store",
      tab: 3,
      eyebrow: "المتجر والتوصيل",
      title: "تسوّق وتتبّع طلبك",
      desc: "تصفّح المنتجات المتاحة وتابع حالة طلبك من التطبيق.",
      screen: <StoreScreen />,
    },
  ];

  const n = slides.length;

  const [index, setIndex] = useState(0);
  const [nav, setNav] = useState<Nav | null>(null);
  const [enterActive, setEnterActive] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);

  const keystate = useRef({ index: 0, playing: true, reduced: false, interact: false });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);
  const unlockRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nonceRef = useRef(0);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  function clearTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function schedule() {
    clearTimer();
    const s = keystate.current;
    if (!s.playing || s.reduced || s.interact) return;
    timerRef.current = setTimeout(() => go(1), AUTOPLAY_MS);
  }

  useEffect(() => {
    keystate.current.index = index;
    keystate.current.playing = playing;
    keystate.current.reduced = reduced;
    schedule();
    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, playing, reduced]);

  /* Respect prefers-reduced-motion: no autoplay, fade-only handled by CSS */
  useEffect(() => {
    const isReduced =
      typeof window !== "undefined" &&
      typeof (window as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia === "function" &&
      (window as { matchMedia: (q: string) => { matches: boolean } }).matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
    if (isReduced) {
      setReduced(true);
      setPlaying(false);
    }
  }, []);

  /* Second rAF lets the entering slide paint in its off-screen pose first */
  useEffect(() => {
    if (!nav) return;
    setEnterActive(false);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEnterActive(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [nav]);

  useEffect(
    () => () => {
      clearTimer();
      if (unlockRef.current) clearTimeout(unlockRef.current);
    },
    []
  );

  function endTransition() {
    busyRef.current = false;
    setNav(null);
  }

  function startNav(from: number, to: number, dir: 1 | -1) {
    if (busyRef.current || from === to) return;
    busyRef.current = true;
    nonceRef.current += 1;
    setNav({ from, to, dir, nonce: nonceRef.current });
    setEnterActive(false);
    keystate.current.index = to;
    setIndex(to);
    schedule();
    if (unlockRef.current) clearTimeout(unlockRef.current);
    unlockRef.current = setTimeout(endTransition, TRANSITION_MS);
  }

  function go(dir: 1 | -1) {
    startNav(keystate.current.index, (keystate.current.index + dir + n) % n, dir);
  }

  function jumpTo(i: number) {
    const from = keystate.current.index;
    if (from === i) return;
    const fwd = (i - from + n) % n;
    const dir: 1 | -1 = fwd * 2 <= n ? 1 : -1;
    startNav(from, i, dir);
  }

  function togglePlay() {
    setPlaying((p) => !p);
  }

  function setInteract(v: boolean) {
    keystate.current.interact = v;
    schedule();
  }

  /* Touch swipe (RTL: finger moving right = next) */
  function onTouchStart(e: TouchEvent) {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  }

  function onTouchEnd(e: TouchEvent) {
    const t0 = touchRef.current;
    touchRef.current = null;
    if (!t0 || nav) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - t0.x;
    const dy = t.clientY - t0.y;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.25) {
      go(dx > 0 ? 1 : -1);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const isSelf = e.target === e.currentTarget;
    switch (e.key) {
      case "ArrowLeft": // RTL: forward = left
        e.preventDefault();
        go(1);
        break;
      case "ArrowRight":
        e.preventDefault();
        go(-1);
        break;
      case "Home":
        if (isSelf) {
          e.preventDefault();
          jumpTo(0);
        }
        break;
      case "End":
        if (isSelf) {
          e.preventDefault();
          jumpTo(n - 1);
        }
        break;
      case " ":
        if (isSelf) {
          e.preventDefault();
          togglePlay();
        }
        break;
    }
  }

  const current = slides[index];

  const slideLayer = (() => {
    if (!nav) {
      return (
        <div key={`idle-${current.id}`} className="m3dl-slide">
          {current.screen}
        </div>
      );
    }
    const dirCls = nav.dir === 1 ? "next" : "prev";
    const leaveCls = `m3dl-slide m3dl-slide-transit m3dl-slide-leave-${dirCls}`;
    const enterCls = enterActive
      ? "m3dl-slide m3dl-slide-transit m3dl-slide-enter-active"
      : `m3dl-slide m3dl-slide-transit m3dl-slide-enter-${dirCls}`;
    return (
      <>
        <div key={`leave-${nav.nonce}`} className={leaveCls} style={{ zIndex: 1 }} aria-hidden="true">
          {slides[nav.from].screen}
        </div>
        <div key={`enter-${nav.nonce}`} className={enterCls} style={{ zIndex: 2 }}>
          {slides[nav.to].screen}
        </div>
      </>
    );
  })();

  const caption = (() => {
    if (!nav) {
      return (
        <div key={`cap-idle-${current.id}`} className="m3dl-caption">
          <CaptionContent slide={current} />
        </div>
      );
    }
    return (
      <>
        <div key={`cap-leave-${nav.nonce}`} className="m3dl-caption is-leaving" aria-hidden="true">
          <CaptionContent slide={slides[nav.from]} />
        </div>
        <div key={`cap-enter-${nav.nonce}`} className="m3dl-caption">
          <CaptionContent slide={slides[nav.to]} animate />
        </div>
      </>
    );
  })();

  return (
    <div
      className="slideshow-root flex flex-col items-center gap-4"
      role="region"
      aria-roledescription="عرض شرائح"
      aria-label="لقطات من تطبيق معضل"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onMouseEnter={() => setInteract(true)}
      onMouseLeave={() => setInteract(false)}
      onFocus={() => setInteract(true)}
      onBlur={() => setInteract(false)}
    >
      <div className="relative flex flex-wrap items-center justify-center gap-5 sm:gap-7">
        <button
          type="button"
          className="m3dl-nav-btn"
          aria-label="الشريحة السابقة"
          onClick={() => go(-1)}
        >
          <ArrowRight className="h-5 w-5" />
        </button>

        <PhoneStage>
          <IPHoneMock
            screen={<div className="m3dl-slide-layer">{slideLayer}</div>}
            tabs={M3DL_TABS}
            activeTab={slides[index].tab}
          />
        </PhoneStage>

        {overlay}

        <button
          type="button"
          className="m3dl-nav-btn"
          aria-label="الشريحة التالية"
          onClick={() => go(1)}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      </div>

      {/* Animated caption — reserved height, no layout shift between slides */}
      <div className="m3dl-caption-wrap w-full max-w-[320px]">{caption}</div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="m3dl-dots" role="group" aria-label="التنقّل بين شرائح تطبيق معضل">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className={`m3dl-dot ${i === index ? "is-active" : ""}`}
              aria-label={`الشريحة ${i + 1}: ${s.title}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => jumpTo(i)}
            />
          ))}
        </div>
        <button
          type="button"
          className="m3dl-play-toggle"
          aria-pressed={playing}
          title={playing ? "إيقاف التشغيل التلقائي مؤقتًا" : "استئناف التشغيل التلقائي"}
          onClick={togglePlay}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "إيقاف مؤقت" : "تشغيل تلقائي"}
        </button>
      </div>
    </div>
  );
}

/** Staggered caption lines for the current slide. */
function CaptionContent({ slide, animate }: { slide: Slide; animate?: boolean }) {
  const pop = animate ? "m3dl-pop" : "";
  return (
    <div className="flex flex-col items-center text-center">
      <p
        className={`${pop} eyebrow my-0 text-[0.8rem]`}
        style={animate ? { animationDelay: "0ms" } : undefined}
      >
        {slide.eyebrow}
      </p>
      <h3
        className={`${pop} font-display text-[1.05rem] font-extrabold text-white sm:text-xl`}
        style={animate ? { animationDelay: "90ms" } : undefined}
      >
        {slide.title}
      </h3>
      <p
        className={`${pop} mt-1 text-[0.82rem] leading-snug text-white/60 sm:text-sm`}
        style={animate ? { animationDelay: "180ms" } : undefined}
      >
        {slide.desc}
      </p>
    </div>
  );
}
