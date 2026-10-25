import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Realistic iPhone 17 Pro Max mockup — pure CSS, no images.
 *
 * The device is drawn ONCE at a fixed 300×624 "natural" size and is
 * scaled down responsively via a GPU transform on the stage wrapper
 * (see `--phone-scale` in globals.css). Inner app screens are passed
 * as `screen` and are clipped by the display's rounded corners.
 * The Dynamic Island is rendered above every slide and NEVER moves.
 */
export function IPHoneMock({
  screen,
  tabs,
  activeTab = 0,
  className,
}: {
  screen: ReactNode;
  tabs?: { icon: LucideIcon; label: string }[];
  activeTab?: number;
  className?: string;
}) {
  return (
    <div className={`m3dl-iphone ${className ?? ""}`}>
      <div className="m3dl-antenna" aria-hidden="true" />
      <div className="m3dl-iphone-screen">
        <div className="m3dl-island" aria-hidden="true" />
        {screen}
        {tabs && (
          <div className="m3dl-tabbar" aria-hidden="true">
            {tabs.map((t, i) => (
              <div key={t.label} className={`m3dl-tab ${i === activeTab ? "is-active" : ""}`}>
                <t.icon className="m3dl-tab-icon h-[13px] w-[13px]" strokeWidth={2.2} />
                <span>{t.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Responsive stage around the phone: applies the scaled transform,
 * the idle floating animation and the breathing floor shadow.
 */
export function PhoneStage({
  children,
  className,
  floating = true,
}: {
  children: ReactNode;
  className?: string;
  floating?: boolean;
}) {
  return (
    <div className={`m3dl-phone-stage ${className ?? ""}`}>
      <div className="m3dl-phone-natural">
        <div className={floating ? "m3dl-phone-float" : undefined}>{children}</div>
      </div>
      <div className="m3dl-floor-shadow" aria-hidden="true" />
    </div>
  );
}