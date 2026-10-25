import { Plus } from "lucide-react";

export type FaqItem = { question: string; answer: string };

export function FAQ({ items }: { items: FaqItem[] }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {items.map((item, i) => (
        <details key={item.question} className="faq-item group" name="faq" open={i === 0}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-right">
            <span className="font-display text-base font-extrabold text-white sm:text-lg">{item.question}</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60 transition-transform group-open:rotate-45">
              <Plus className="h-4 w-4" />
            </span>
          </summary>
          <p className="px-6 pb-6 text-[0.95rem] leading-relaxed text-white/60">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
