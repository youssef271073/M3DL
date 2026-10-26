"use client";

import { useEffect, useState } from "react";
import { Download, Monitor, Apple } from "lucide-react";

/**
 * Device-aware "download the app" CTA.
 *
 * - Android + desktop → starts the APK download immediately (no intermediate
 *   page, no QR dialog): one click, the browser fetches the file right away.
 * - iOS                → clean "Coming Soon" notice until the iOS build ships,
 *   with an optional link to continue in the browser.
 *
 * The APK is served from this site's own `public/` folder, so the link never
 * depends on a third-party file host.
 */
const APK_URL = "/downloads/m3dl-latest.apk";
const APP_STORE_URL = ""; // fill in once the iOS build is published
const WEB_APP_URL = "https://m3dl.vercel.app/portal.html";

type Device = "android" | "ios" | "desktop";

function detectDevice(): Device {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "desktop";
}

/** Start the APK download without navigating away from the current page. */
function startDownload() {
  const a = document.createElement("a");
  a.href = APK_URL;
  a.download = "m3dl-latest.apk";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function DownloadAppButton({
  label = "حمّل التطبيق",
  className = "btn btn-lime",
  webUrl = WEB_APP_URL,
}: {
  label?: string;
  className?: string;
  /** Where "continue in browser" leads — defaults to the main portal. */
  webUrl?: string;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setDevice(detectDevice());
  }, []);

  function handleClick() {
    if (device === "ios" && !APP_STORE_URL) {
      setOpen(true); // Coming Soon — no dead link.
      return;
    }
    if (device === "ios") {
      window.location.href = APP_STORE_URL;
      return;
    }
    startDownload();
  }

  return (
    <>
      <button type="button" onClick={handleClick} className={className}>
        <Download className="h-5 w-5" />
        {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تطبيق معضل لنظام iOS"
          onClick={() => setOpen(false)}
        >
          <div className="card w-full max-w-md p-7 text-center" onClick={(e) => e.stopPropagation()}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lime-400/15 text-lime-300">
              <Apple className="h-7 w-7" />
            </span>
            <h3 className="mt-4 font-display text-2xl font-black text-white">Coming Soon</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/60">
              نسخة iPhone لسه تحت المراجعة في App Store — هتنزل قريب جداً. في الوقت الحالي تقدر
              تستخدم معضل من المتصفح على طول.
            </p>

            <a
              href={webUrl}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 py-3 font-bold text-slate-900 transition hover:bg-lime-200"
            >
              <Monitor className="h-5 w-5" />
              المتابعة من المتصفح
            </a>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-3 w-full rounded-xl border border-white/10 px-5 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/5"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export { APK_URL, APP_STORE_URL, WEB_APP_URL };
export default DownloadAppButton;
