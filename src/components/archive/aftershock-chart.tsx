"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { scaleLinear, scaleLog } from "d3-scale";
import type { Aftershock } from "@/lib/archive/data";
import { DAY_MS, formatUtc } from "@/lib/time";

/** CSS twin of magRamp in the globe shaders: silver → cyan → orange → red. */
export function magColor(m: number) {
  const stops: [number, [number, number, number]][] = [
    [4.5, [140, 166, 199]],
    [5.5, [0, 217, 255]],
    [6.8, [255, 107, 53]],
    [7.6, [255, 48, 79]],
  ];
  if (m <= stops[0][0]) return `rgb(${stops[0][1].join(",")})`;
  for (let i = 1; i < stops.length; i++) {
    const [m1, c1] = stops[i];
    const [m0, c0] = stops[i - 1];
    if (m <= m1) {
      const t = (m - m0) / (m1 - m0);
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(",")})`;
    }
  }
  return `rgb(${stops.at(-1)![1].join(",")})`;
}

const MIN_DAYS = 1 / 48; // 30 minutes: earlier events are drawn at the left edge
const TICKS: [number, string][] = [
  [1 / 24, "1 hour"],
  [1, "1 day"],
  [7, "1 week"],
  [30.44, "1 month"],
  [365, "1 year"],
];
const H = 230;
const M = { top: 14, right: 12, bottom: 30, left: 38 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(480);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const afterLabel = (days: number) =>
  days < 1 / 24 ? `${Math.max(1, Math.round(days * 1440))} min after` : days < 2 ? `${Math.round(days * 24)} h after` : `${Math.round(days)} days after`;

/**
 * Aftershock magnitude against time since the mainshock, on a logarithmic time axis. Aftershock rates fall
 * off roughly as 1/t (the Omori–Utsu law), so a log axis spreads the sequence evenly instead of crushing the
 * first days into the left edge.
 */
export function AftershockChart({ mainTime, mainMag, events }: { mainTime: number; mainMag: number; events: Aftershock[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const x = useMemo(() => scaleLog().domain([MIN_DAYS, 365]).range([M.left, width - M.right]).clamp(true), [width]);
  const maxMag = Math.max(mainMag - 0.3, ...events.map((e) => e.mag), 6);
  const y = useMemo(() => scaleLinear().domain([4.4, Math.ceil(maxMag * 2) / 2]).range([H - M.bottom, M.top]), [maxMag]);
  const pts = useMemo(
    () =>
      events
        .map((e, i) => ({ i, days: (e.time - mainTime) / DAY_MS, e }))
        .sort((a, b) => a.e.mag - b.e.mag) // largest drawn last, on top
        .map((p) => ({ ...p, cx: x(Math.max(p.days, MIN_DAYS)), cy: y(p.e.mag), r: 2.5 + (p.e.mag - 4.5) * 1.6 })),
    [events, mainTime, x, y],
  );

  const onMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    let best: number | null = null;
    let bestD = 14 * 14; // hit radius larger than the marks
    for (const p of pts) {
      const d = (p.cx - px) ** 2 + (p.cy - py) ** 2;
      if (d < bestD) [best, bestD] = [p.i, d];
    }
    setHover(best);
  };
  const hovered = hover === null ? null : pts.find((p) => p.i === hover);
  const yTicks = y.ticks(5).filter((t) => Number.isInteger(t * 2));

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={H} role="img" aria-label={`Aftershocks of magnitude 4.5 and above in the year after the mainshock: ${events.length} events.`} onPointerMove={onMove} onPointerLeave={() => setHover(null)} className="block touch-none">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="rgb(150 180 220 / 0.08)" />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="num fill-dim text-[10px]">
              M{t.toFixed(t % 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {TICKS.map(([d, label], i) => (
          <g key={label}>
            <line x1={x(d)} x2={x(d)} y1={M.top} y2={H - M.bottom} stroke="rgb(150 180 220 / 0.08)" />
            <text x={x(d)} y={H - M.bottom + 16} textAnchor={i === TICKS.length - 1 ? "end" : "middle"} className="fill-dim text-[10px]">
              {label}
            </text>
          </g>
        ))}
        {pts.map((p) => (
          <circle key={p.i} cx={p.cx} cy={p.cy} r={p.r} fill={magColor(p.e.mag)} fillOpacity={hover === p.i ? 1 : 0.75} stroke="#05070b" strokeWidth={1.5} />
        ))}
        {hovered && <circle cx={hovered.cx} cy={hovered.cy} r={hovered.r + 4} fill="none" stroke="white" strokeWidth={1.5} />}
      </svg>
      {hovered && (
        <div
          className="panel pointer-events-none absolute z-10 whitespace-nowrap px-3 py-2 text-xs"
          style={{ left: Math.min(hovered.cx + 12, width - 190), top: Math.max(0, hovered.cy - 52) }}
        >
          <p className="num text-sm text-white">M{hovered.e.mag.toFixed(1)}</p>
          <p className="text-silver">
            {afterLabel(hovered.days)}, {hovered.e.depth.toFixed(0)} km deep
          </p>
          <p className="text-dim">{formatUtc(hovered.e.time)}</p>
        </div>
      )}
    </div>
  );
}
