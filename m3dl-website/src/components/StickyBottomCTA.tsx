"use client";

import { MessageCircle } from "lucide-react";
import { DownloadAppButton } from "./DownloadAppButton";

/**
 * Sticky bottom action bar — mobile only (< 640px).
 * Keeps "download" and "WhatsApp" one tap away while scrolling,
 * without covering content: the footer reserves extra bottom padding.
 */
export function StickyBottomCTA() {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#05070d]/95 backdrop-blur-md sm:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      role="region"
      aria-label="تنزيل التطبيق والتواصل السريع"
    >
      <div className="mx-auto flex max-w-lg items-center gap-3 px-4 pt-3">
        <DownloadAppButton
          label="حمّل التطبيق"
          className="btn btn-lime flex-1 justify-center"
        />
        <a
          href="https://wa.me/201279303708"
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost flex-1 justify-center"
        >
          <MessageCircle className="h-4 w-4" />
          واتساب
        </a>
      </div>
    </div>
  );
}

export default StickyBottomCTA;
