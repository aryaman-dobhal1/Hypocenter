"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Pause, Play, SkipBack, SkipForward } from "lucide-react";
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

  const [hover, setHover] = useState<{ x: number; w: number; i: number } | null>(null);

  // Decade bands, year ticks and the monthly histogram. Months inside the current window are drawn
  // brighter, so the strip shows what the globe is showing.
  const draw = useCallback(() => {
    const cv = canvas.current;
    const el = wrap.current;
    if (!cv || !el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const lastYear = new Date(now * 86_400_000).getUTCFullYear();
    for (let d = 1970; d <= lastYear; d += 10) {
      const xa = Math.max(0, ((yearStartDay(Math.max(1975, d)) - x0) / range) * w);
      const xb = Math.min(w, ((yearStartDay(d + 10) - x0) / range) * w);
      if ((d / 10) % 2 === 0) {
        ctx.fillStyle = "rgba(150,190,230,0.025)";
        ctx.fillRect(xa, 0, xb - xa, h - 16);
      }
    }
    ctx.font = `10px ${getComputedStyle(document.body).fontFamily}`;
    for (let y = 1975; y <= lastYear; y++) {
      const x = ((yearStartDay(y) - x0) / range) * w;
      const major = y % 10 === 0;
      ctx.fillStyle = major ? "rgba(150,190,230,0.3)" : "rgba(150,190,230,0.09)";
      ctx.fillRect(Math.round(x), major ? 0 : h - 22, 1, major ? h - 14 : 6);
      if (major || (w > 900 && y % 5 === 0)) {
        ctx.fillStyle = major ? "rgba(200,215,235,0.9)" : "rgba(127,140,161,1)";
        ctx.fillText(String(y), x + 3, h - 3);
      }
    }
    if (!catalog) return;
    const m = catalog.monthly;
    let max = 1;
    for (const v of m) max = Math.max(max, v);
    const barW = Math.max(1, (MONTH / range) * w - 0.5);
    const base = h - 18;
    const top = 6;
    const { head: hd, span: sp } = useStore.getState();
    const w0 = sp === null ? -Infinity : hd - sp;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      const day = x0 + i * MONTH;
      const x = ((day - x0) / range) * w;
      const bh = Math.sqrt(m[i] / max) * (base - top);
      const big = catalog.monthlyMax[i];
      const inside = day + MONTH > w0 && day <= hd;
      const a = inside ? 1 : 0.4;
      ctx.fillStyle = big >= 8 ? `rgba(255,48,79,${0.95 * a})` : big >= 7.5 ? `rgba(255,107,53,${0.85 * a})` : `rgba(0,217,255,${(inside ? 0.62 : 0.2).toFixed(2)})`;
      ctx.fillRect(x, base - bh, barW, bh);
      if (hover?.i === i) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillRect(x, base - bh, barW, bh);
      }
    }
  }, [catalog, now, x0, range, hover]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);
  // The window and the months loaded so far change what is drawn.
  useEffect(draw, [draw, loadedYears, head, span]);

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
    const r = wrap.current!.getBoundingClientRect();
    setHover({ x: e.clientX - r.left, w: r.width, i: Math.floor((dayAt(e.clientX) - x0) / MONTH) });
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
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKey}
      className="relative h-20 cursor-ew-resize touch-none select-none outline-offset-4"
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-y-0 border-x border-cyan/40 bg-cyan/[0.07]" style={{ left: `${wx}%`, width: `${Math.max(0.15, hx - wx)}%` }} />
      <div className="pointer-events-none absolute inset-y-0 w-px bg-cyan shadow-[0_0_12px_#00d9ff]" style={{ left: `${hx}%` }}>
        <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border border-cyan bg-obsidian" />
      </div>
      {hover && catalog && hover.i >= 0 && hover.i < catalog.monthly.length && (
        <div
          className="pointer-events-none absolute top-0 z-10 whitespace-nowrap border border-line-strong bg-obsidian/95 px-2.5 py-1 text-[11px] shadow-[0_8px_24px_rgb(0_0_0/0.5)]"
          style={{ left: Math.min(Math.max(hover.x, 90), hover.w - 90), transform: "translateX(-50%)" }}
        >
          <span className="text-white">{formatDay(x0 + hover.i * MONTH + 15, "month")}</span>
          <span className="num ml-2 text-silver">{catalog.monthly[hover.i].toLocaleString("en-US")} events</span>
          {catalog.monthlyMax[hover.i] > 0 && (
            <span className="num ml-2" style={{ color: catalog.monthlyMax[hover.i] >= 7.5 ? "var(--orange)" : "var(--cyan)" }}>
              largest M{catalog.monthlyMax[hover.i].toFixed(1)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Hear history: M6+ earthquakes as notes during playback. Turning it on also turns sound on. */
function SonifyToggle() {
  const on = useStore((s) => s.sonify);
  return (
    <button
      type="button"
      aria-pressed={on}
      title="Hear each M6+ earthquake as playback passes it: pitch shows depth (deep is low), loudness shows magnitude, left and right follow longitude"
      onClick={() => {
        if (!on && !sound.settings.enabled) void sound.setEnabled(true);
        useStore.setState({ sonify: !on });
      }}
      className={cn("ml-1 flex h-9 items-center gap-1.5 border px-2.5 text-xs transition-colors", on ? "border-cyan/70 bg-cyan/10 text-cyan" : "border-line text-silver hover:border-line-strong hover:text-white")}
    >
      <AudioLines size={14} /> <span className="hidden lg:inline">{on ? "Listening" : "Listen"}</span>
    </button>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Jump to the end of a chosen month: quicker than the date field for travelling decades. */
function YearMonth({ head, now, onPick }: { head: number; now: number; onPick: (day: number) => void }) {
  const d = new Date(head * 86_400_000);
  const y = d.getUTCFullYear();
  const mo = d.getUTCMonth();
  const last = new Date(now * 86_400_000).getUTCFullYear();
  const go = (year: number, month: number) => onPick(Date.UTC(year, month + 1, 1) / 86_400_000);
  const cls = "num cursor-pointer border-0 bg-transparent py-1.5 pl-2 pr-1 text-xs text-white focus:outline-none [color-scheme:dark]";
  return (
    <span className="flex items-center bg-black/25 shadow-[inset_0_0_0_1px_rgb(150_190_230/0.1)]">
      <label>
        <span className="sr-only">Year</span>
        <select value={y} onChange={(e) => go(Number(e.target.value), mo)} className={cls}>
          {Array.from({ length: last - 1974 }, (_, i) => 1975 + i).map((v) => (
            <option key={v} value={v} className="bg-midnight">
              {v}
            </option>
          ))}
        </select>
      </label>
      <span className="h-4 w-px bg-line-strong" aria-hidden="true" />
      <label>
        <span className="sr-only">Month</span>
        <select value={mo} onChange={(e) => go(y, Number(e.target.value))} className={cls}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i} className="bg-midnight">
              {m}
            </option>
          ))}
        </select>
      </label>
    </span>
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
          <SonifyToggle />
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
            <YearMonth head={head} now={now} onPick={(d) => set({ head: Math.min(now, d), playing: false })} />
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
