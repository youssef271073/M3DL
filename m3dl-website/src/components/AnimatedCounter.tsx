// Render the real value on the server rather than scheduling animation frames
// for every counter (including zero-valued launch statistics).
export function AnimatedCounter({ end, suffix = "" }: {
  end: number; suffix?: string; duration?: number;
}) {
  return (
    <span className="font-display text-4xl font-black tracking-tight sm:text-5xl">
      <span className="text-gradient-strong">{end.toLocaleString("en-US")}</span>
      <span className="text-lime-300">{suffix}</span>
    </span>
  );
}
