"use client";

import { useCallback, useEffect, useRef } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { SPANS, SPEEDS, useStore } from "@/state/store";
import { useCatalog } from "@/components/shell/experience";
import { CATALOG_START_DAY, dayFromIso, formatDay, isoDate, yearStartDay } from "@/lib/time";
import { Segmented } from "@/components/ui/controls";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/cn";

const MONTH = 30.4375;

/** Histogram of monthly event counts with the window and playhead; drag or use arrow keys to scrub. */
function Strip() {
  const { catalog, loadedYears } = useCatalog();
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const head = useStore((s) => s.head);
  const span = useStore((s) => s.span);
  const now = useStore((s) => s.now);
  const dragging = useRef(false);

  const x0 = CATALOG_START_DAY;
  const range = now - x0;

  useEffect(() => {
    const cv = canvas.current;
    const el = wrap.current;
    if (!cv || !el) return;
    const draw = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = w * dpr;
      cv.height = h * dpr;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      // Year ticks.
      ctx.font = "10px var(--font-archivo), sans-serif";
      for (let y = 1975; y <= new Date().getUTCFullYear(); y++) {
        const x = ((yearStartDay(y) - x0) / range) * w;
        const major = y % 10 === 0;
        ctx.fillStyle = major ? "rgba(150,180,220,0.28)" : "rgba(150,180,220,0.08)";
        ctx.fillRect(Math.round(x), major ? 0 : h - 26, 1, major ? h - 14 : 12);
        if (major || (w > 900 && y % 5 === 0)) {
          ctx.fillStyle = major ? "rgba(158,171,189,0.85)" : "rgba(102,116,138,0.8)";
          ctx.fillText(String(y), x + 3, h - 2);
        }
      }
      if (!catalog) return;
      const m = catalog.monthly;
      let max = 1;
      for (const v of m) max = Math.max(max, v);
      const barW = Math.max(1, (MONTH / range) * w - 0.4);
      const base = h - 16;
      const top = 6;
      for (let i = 0; i < m.length; i++) {
        if (!m[i]) continue;
        const x = ((x0 + i * MONTH - x0) / range) * w;
        const bh = Math.sqrt(m[i] / max) * (base - top);
        const big = catalog.monthlyMax[i];
        ctx.fillStyle = big >= 8 ? "rgba(255,48,79,0.95)" : big >= 7.5 ? "rgba(255,107,53,0.8)" : "rgba(0,217,255,0.38)";
        ctx.fillRect(x, base - bh, barW, bh);
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [catalog, loadedYears, x0, range]);

  const dayAt = useCallback(
    (clientX: number) => {
      const r = wrap.current!.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      return x0 + t * range;
    },
    [x0, range],
  );

  const set = useStore((s) => s.set);
  const onDown = (e: React.PointerEvent) => {
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    set({ head: dayAt(e.clientX), playing: false });
  };
  const onMove = (e: React.PointerEvent) => {
    if (dragging.current) set({ head: dayAt(e.clientX) });
  };
  const onUp = () => (dragging.current = false);
  const onKey = (e: React.KeyboardEvent) => {
    const step = span ?? 365.25;
    const s = useStore.getState();
    if (e.key === "ArrowLeft") s.set({ head: Math.max(x0, s.head - (e.shiftKey ? step : MONTH)) });
    else if (e.key === "ArrowRight") s.set({ head: Math.min(s.now, s.head + (e.shiftKey ? step : MONTH)) });
    else if (e.key === "Home") s.set({ head: x0 });
    else if (e.key === "End") s.set({ head: s.now });
    else return;
    e.preventDefault();
  };

  const hx = ((head - x0) / range) * 100;
  const wx = span === null ? 0 : Math.max(0, ((head - span - x0) / range) * 100);
  return (
    <div
      ref={wrap}
      role="slider"
      tabIndex={0}
      aria-label="Timeline playhead"
      aria-valuemin={1975}
      aria-valuemax={new Date().getUTCFullYear()}
      aria-valuenow={Math.floor(1970 + head / 365.25)}
      aria-valuetext={formatDay(head)}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onKeyDown={onKey}
      className="relative h-20 cursor-ew-resize touch-none select-none outline-offset-4"
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-y-0 border-x border-cyan/40 bg-cyan/[0.07]" style={{ left: `${wx}%`, width: `${Math.max(0.15, hx - wx)}%` }} />
      <div className="pointer-events-none absolute inset-y-0 w-px bg-cyan shadow-[0_0_12px_#00d9ff]" style={{ left: `${hx}%` }}>
        <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border border-cyan bg-obsidian" />
      </div>
    </div>
  );
}

export function Timeline({ compact }: { compact?: boolean }) {
  const head = useStore((s) => s.head);
  const span = useStore((s) => s.span);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const now = useStore((s) => s.now);
  const set = useStore((s) => s.set);

  const togglePlay = useCallback(() => {
    const s = useStore.getState();
    // Playing from "now" restarts from the beginning.
    if (!s.playing && s.head >= s.now - 0.5) s.set({ head: CATALOG_START_DAY + (s.span ?? 0) });
    s.set({ playing: !s.playing });
    sound.toggle();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code === "Space" && !["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(t.tagName) && t.getAttribute("role") !== "slider") {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  const precision = span !== null && span < 40 ? "day" : span !== null && span < 400 ? "month" : "day";
  const from = span === null ? CATALOG_START_DAY : head - span;

  return (
    <section aria-label="Time machine" className="panel pointer-events-auto px-4 pb-3 pt-3 sm:px-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="num text-2xl font-light tracking-tight text-white sm:text-3xl">{formatDay(head, precision)}</p>
          <p className="num mt-0.5 text-xs text-dim">
            {span === null ? "Everything since 1975" : `${formatDay(from)} to ${formatDay(head)}`}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" aria-label="Jump to 1975" onClick={() => set({ head: CATALOG_START_DAY + (span ?? 0), playing: false })} className="grid h-9 w-9 place-items-center text-silver hover:text-white">
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause" : "Play history"}
            className={cn("grid h-11 w-11 place-items-center border transition-colors", playing ? "border-cyan bg-cyan/15 text-cyan" : "border-line-strong text-white hover:border-cyan hover:text-cyan")}
          >
            {playing ? <Pause size={18} /> : <Play size={18} className="translate-x-px" />}
          </button>
          <button type="button" aria-label="Jump to now" onClick={() => set({ head: now, playing: false })} className="grid h-9 w-9 place-items-center text-silver hover:text-white">
            <SkipForward size={16} />
          </button>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-3">
            <Segmented label="Playback speed (days per second)" value={speed} onChange={(v) => set({ speed: v })} options={SPEEDS.map((v) => ({ value: v, label: `${v}×`, title: `${v} days of history per second` }))} className="w-[17rem]" />
            <Segmented
              label="Window length"
              value={span === null ? "all" : String(span)}
              onChange={(v) => set({ span: v === "all" ? null : Number(v) })}
              options={SPANS.map((s) => ({ value: s.days === null ? "all" : String(s.days), label: s.label }))}
              className="w-[19rem]"
            />
            <label className="flex items-center gap-2 text-xs text-silver">
              <span className="sr-only">Go to date</span>
              <input
                type="date"
                min="1975-01-01"
                max={isoDate(now)}
                value={isoDate(head)}
                onChange={(e) => {
                  const d = dayFromIso(e.target.value);
                  if (d !== null) set({ head: Math.min(now, d + 1), playing: false });
                }}
                className="num border border-line bg-transparent px-2 py-1.5 text-xs text-white [color-scheme:dark]"
              />
            </label>
          </div>
        )}
      </div>
      <div className="mt-3">
        <Strip />
      </div>
    </section>
  );
}
