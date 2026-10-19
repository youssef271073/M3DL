import Link from "next/link";
import Image from "next/image";

/**
 * شعار معضل — العلامة الرسمية (M بالرازيلر) من ملف الهوية المعتمد.
 */
export function Logo({ size = 42, withWord = true }: { size?: number; withWord?: boolean }) {
  return (
    <Link href="/" className="group inline-flex items-center gap-3" aria-label="معضل — الصفحة الرئيسية">
      <span
        className="relative inline-flex rounded-[15px] p-[2px] shadow-[0_10px_30px_-10px_rgba(37,99,235,0.8)] transition-transform duration-300 group-hover:scale-105 group-hover:rotate-3"
        style={{ background: "linear-gradient(135deg,#8b5cf6,#2563eb 55%,#22d3ee)" }}
      >
        <Image
          src="/brand/mark-512.png"
          alt=""
          width={size}
          height={size}
          priority
          className="rounded-[13px] bg-black"
        />
      </span>
      {withWord && (
        <span className="font-display text-2xl font-black tracking-tight text-white">
          معضل
          <span className="mr-1.5 align-middle text-[0.62rem] font-bold tracking-widest text-white/40">M3DL</span>
        </span>
      )}
    </Link>
  );
}
