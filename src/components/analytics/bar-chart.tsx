"use client";

import { useMemo, useState } from "react";
import { scaleBand, scaleLinear, scaleLog } from "d3-scale";
import { useWidth } from "@/lib/hooks/use-width";

export type Bar = { key: string; value: number; tooltip: React.ReactNode; label?: string; highlight?: boolean; muted?: boolean };

const M = { top: 18, right: 8, bottom: 24, left: 44 };

/**
 * One-series bar chart: thin bars with a 2px gap, recessive grid, a hover tooltip, and direct labels only on
 * highlighted bars. `xTick` decides which category keys get an axis label.
 */
export function BarChart({
  bars,
  height = 180,
  log = false,
  color = "var(--cyan)",
  highlightColor = "var(--orange)",
  format = (v: number) => v.toLocaleString("en-US"),
  xTick = () => true,
  label,
}: {
  bars: Bar[];
  height?: number;
  log?: boolean;
  color?: string;
  highlightColor?: string;
  format?: (v: number) => string;
  xTick?: (key: string, i: number) => boolean;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const [hover, setHover] = useState<number | null>(null);
  const x = useMemo(() => scaleBand<string>().domain(bars.map((b) => b.key)).range([M.left, width - M.right]).paddingInner(0), [bars, width]);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const y = useMemo(
    () => (log ? scaleLog().domain([1, max]).range([height - M.bottom, M.top]).nice() : scaleLinear().domain([0, max]).range([height - M.bottom, M.top]).nice()),
    [log, max, height],
  );
  const ticks = log ? (y.ticks(4) as number[]).filter((t) => Number.isInteger(Math.log10(t))) : (y.ticks(4) as number[]);
  const bw = Math.max(1, x.bandwidth() - 2);
  const base = height - M.bottom;
  const h = hover === null ? null : bars[hover];

  return (
    <div ref={ref} className="relative">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={label}
        className="block touch-none"
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          const i = Math.floor((px - M.left) / x.step());
          setHover(i >= 0 && i < bars.length ? i : null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="rgb(150 180 220 / 0.08)" />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="num fill-dim text-[10px]">
              {format(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const top = b.value > 0 ? y(Math.max(b.value, log ? 1 : 0)) : base;
          return (
            <g key={b.key}>
              <rect
                x={(x(b.key) ?? 0) + 1}
                y={top}
                width={bw}
                height={Math.max(0, base - top)}
                rx={Math.min(2, bw / 2)}
                fill={b.highlight ? highlightColor : color}
                fillOpacity={b.muted ? 0.3 : hover === null || hover === i ? 0.9 : 0.45}
              />
              {b.label && (
                <text x={(x(b.key) ?? 0) + x.bandwidth() / 2} y={top - 5} textAnchor="middle" className="num fill-white text-[10px]">
                  {b.label}
                </text>
              )}
              {xTick(b.key, i) && (
                <text x={(x(b.key) ?? 0) + x.bandwidth() / 2} y={height - 8} textAnchor="middle" className="num fill-dim text-[10px]">
                  {b.key}
                </text>
              )}
            </g>
          );
        })}
        <line x1={M.left} x2={width - M.right} y1={base} y2={base} stroke="rgb(150 180 220 / 0.25)" />
      </svg>
      {h && hover !== null && (
        <div className="panel pointer-events-none absolute z-10 whitespace-nowrap bg-obsidian/95 px-3 py-2 text-xs" style={{ left: Math.min((x(h.key) ?? 0) + x.bandwidth() + 8, width - 220), top: 0 }}>
          {h.tooltip}
        </div>
      )}
    </div>
  );
}
