import type { ReactNode } from "react";

/**
 * رأس موحّد للصفحات الداخلية — عنوان بتدرّج + وصف + orbs خلفية.
 */
export function PageHeader({
  eyebrow,
  title,
  highlight,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle?: string;
  icon?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden pb-14 pt-20 sm:pt-24">
      <div className="orb orb-violet anim-float" style={{ width: 420, height: 420, top: -180, right: -100 }} />
      <div className="orb orb-blue anim-float-delayed" style={{ width: 380, height: 380, top: -120, left: -140 }} />
      <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6">
        <span className="eyebrow mb-5">{eyebrow}</span>
        <h1 className="font-display text-4xl font-black leading-tight text-white sm:text-5xl lg:text-6xl">
          {title} <span className="text-gradient-strong">{highlight}</span>
        </h1>
        {subtitle && (
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/60">{subtitle}</p>
        )}
      </div>
    </section>
  );
}
