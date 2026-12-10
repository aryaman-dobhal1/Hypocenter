"use client";

import { motion } from "motion/react";
import { DEPTH_BANDS } from "@/lib/seismo";

/** Each USGS depth class keeps one colour everywhere: warm for shallow, cyan for intermediate, violet for deep. */
export const DEPTH_TONE: Record<string, string> = { shallow: "#ffa04d", intermediate: "var(--cyan)", deep: "var(--violet)" };

/** Counts by depth class as bars of the share of the total. `counts` follows DEPTH_BANDS order. */
export function DepthBars({ counts }: { counts: readonly number[] }) {
  const total = Math.max(1, counts.reduce((a, b) => a + b, 0));
  return (
    <ul className="space-y-2.5">
      {DEPTH_BANDS.map((b, i) => {
        const n = counts[i] ?? 0;
        const share = (n / total) * 100;
        return (
          <li key={b.id} className="text-xs">
            <span className="mb-1 flex items-baseline justify-between">
              <span className="flex items-center gap-2 text-silver">
                <span className="h-2 w-2 rotate-45" style={{ background: DEPTH_TONE[b.id] }} aria-hidden="true" />
                {b.label} <span className="text-dim">{b.id === "deep" ? "300+ km" : `${b.min}–${b.max} km`}</span>
              </span>
              <span className="num text-white">
                {n.toLocaleString("en-US")} <span className="text-dim">{Math.round(share)}%</span>
              </span>
            </span>
            <span className="block h-[5px] bg-white/[0.05]" aria-hidden="true">
              <motion.span
                className="block h-full"
                style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${DEPTH_TONE[b.id]} 35%, transparent), ${DEPTH_TONE[b.id]})` }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(share, n ? 1.5 : 0)}%` }}
                transition={{ duration: 0.9, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
