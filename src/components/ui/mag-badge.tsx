import { cn } from "@/lib/cn";

/** Magnitude as a number in a square whose size grows with magnitude, so it never relies on colour alone. */
export function MagBadge({ mag, size = "md", className }: { mag: number | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const m = mag ?? 0;
  const tone = m >= 7 ? "border-red/70 text-red" : m >= 6 ? "border-orange/70 text-orange" : m >= 5 ? "border-cyan/60 text-cyan" : "border-line-strong text-silver";
  const box = size === "lg" ? "h-14 w-14 text-2xl" : size === "sm" ? "h-7 w-9 text-sm" : "h-9 w-11 text-[17px]";
  return (
    <span className={cn("display inline-grid shrink-0 place-items-center rounded-[3px] border font-medium", tone, box, className)} aria-label={mag === null ? "Magnitude not available" : `Magnitude ${m.toFixed(1)}`}>
      {mag === null ? "–" : m.toFixed(1)}
    </span>
  );
}
