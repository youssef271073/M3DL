import type { ReactNode } from "react";

// Server-rendered wrappers: content is visible immediately, with no hydration,
// per-card observers or animated blur layers on mobile GPUs.
export function Reveal({ children, className, as: Tag = "div" }: {
  children: ReactNode; className?: string; delay?: number;
  as?: "div" | "section" | "li" | "article";
}) {
  return <Tag className={className}>{children}</Tag>;
}

export function RevealGroup({ children, className }: {
  children: ReactNode; className?: string; stagger?: number;
}) {
  return <div className={className}>{children}</div>;
}

export function RevealItem({ children, className }: {
  children: ReactNode; className?: string;
}) {
  return <div className={className}>{children}</div>;
}
