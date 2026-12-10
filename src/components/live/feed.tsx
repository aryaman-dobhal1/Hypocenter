"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LocateFixed } from "lucide-react";
import { useStore } from "@/state/store";
import { PERIODS, type FeedPeriod, type LiveEvent } from "@/lib/live/feeds";
import { distanceKm } from "@/lib/geo";
import { formatAgo } from "@/lib/time";
import { depthClass } from "@/lib/seismo";
import { Segmented, SectionTitle } from "@/components/ui/controls";
import { magColor } from "@/components/archive/aftershock-chart";
import { cn } from "@/lib/cn";
import { locateAndWatch } from "./watchlist";

export const LIST_LIMIT = 250;
/** USGS's own threshold for its "significant earthquakes" feeds. */
export const SIGNIFICANT_SIG = 600;

type Tab = "newest" | "largest" | "significant" | "nearest";

/** "8 km E of Nikolaevsk, Alaska" → ["8 km E of", "Nikolaevsk, Alaska"]. */
export function splitPlace(place: string): [string | null, string] {
  const m = /^(\d+(?:\.\d+)? km [NSEW]{1,3} of) (.+)$/.exec(place);
  return m ? [m[1], m[2]] : [null, place];
}

export const isMajor = (e: LiveEvent) => (e.mag ?? 0) >= 6 || e.alert !== null || e.sig >= SIGNIFICANT_SIG;

/* ── Activity histogram ─────────────────────────────────────── */

const BINS: Record<FeedPeriod, { n: number; ms: number; unit: string }> = {
  hour: { n: 12, ms: 5 * 60_000, unit: "5 minutes" },
  day: { n: 24, ms: 3_600_000, unit: "hour" },
  week: { n: 28, ms: 6 * 3_600_000, unit: "6 hours" },
  month: { n: 30, ms: 86_400_000, unit: "day" },
};

function ActivitySpark({ events, period, now }: { events: LiveEvent[]; period: FeedPeriod; now: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const { n, ms, unit } = BINS[period];
  const bins = useMemo(() => {
    const out = Array.from({ length: n }, () => ({ count: 0, max: -1 }));
    for (const e of events) {
      const k = n - 1 - Math.floor((now - e.time) / ms);
      if (k < 0 || k >= n) continue;
      out[k].count++;
      out[k].max = Math.max(out[k].max, e.mag ?? -1);
    }
    return out;
  }, [events, n, ms, now]);
  const peak = Math.max(1, ...bins.map((b) => b.count));
  const h = hover !== null ? bins[hover] : null;
  return (
    <div className="mb-4">
      <div className="mb-1.5 flex items-baseline justify-between text-[11px]">
        <span className="text-dim">Earthquakes per {unit}</span>
        <span className="num text-silver" aria-live="off">
          {h ? `${h.count} · ${formatAgo(now - (n - 1 - hover!) * ms - ms / 2, now)}` : `peak ${peak} per ${unit}`}
        </span>
      </div>
      <div className="flex h-10 items-end gap-[2px]" onMouseLeave={() => setHover(null)} role="img" aria-label={`Histogram of earthquakes per ${unit} over the ${PERIODS.find((p) => p.id === period)?.label.toLowerCase()}, peak ${peak}.`}>
        {bins.map((b, i) => (
          <span key={i} onMouseEnter={() => setHover(i)} className="flex h-full flex-1 items-end">
            <motion.span
              className={cn("block w-full rounded-t-[1px]", hover === i ? "opacity-100" : "opacity-80")}
              initial={false}
              animate={{ height: `${b.count ? Math.max(6, (b.count / peak) * 100) : 2}%` }}
              transition={{ type: "spring", stiffness: 200, damping: 26 }}
              style={{ background: b.count ? (b.max >= 6 ? "var(--orange)" : "var(--cyan)") : "rgb(150 190 230 / 0.12)" }}
            />
          </span>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-dim">
        <span>{PERIODS.find((p) => p.id === period)?.label}</span>
        <span>now</span>
      </div>
    </div>
  );
}

/* ── Rows ───────────────────────────────────────────────────── */

/** Magnitude as a number with a ten-step meter beneath it: length and colour both carry it. */
export function MagMeter({ mag, bare = false }: { mag: number | null; bare?: boolean }) {
  const m = mag ?? 0;
  const color = mag === null ? "var(--dim)" : magColor(Math.max(m, 4.5));
  const lit = Math.round(Math.min(10, Math.max(0, m)));
  return (
    <span className={cn("flex shrink-0 flex-col items-start", !bare && "w-11")} aria-label={bare ? undefined : mag === null ? "Magnitude not available" : `Magnitude ${m.toFixed(1)}`} aria-hidden={bare || undefined}>
      {!bare && (
        <span className="num text-[17px] font-semibold leading-none" style={{ color: m >= 5 ? color : "var(--white)" }}>
          {mag === null ? "–" : m.toFixed(1)}
        </span>
      )}
      <span className={cn("flex gap-px", !bare && "mt-1.5")} aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="h-[3px] w-[3px]" style={{ background: i < lit ? color : "rgb(150 190 230 / 0.15)" }} />
        ))}
      </span>
    </span>
  );
}

function FeedRow({ e, now, isNew, refPoint, selected }: { e: LiveEvent; now: number; isNew: boolean; refPoint: { lat: number; lon: number; name: string } | null; selected: boolean }) {
  const [near, main] = splitPlace(e.place);
  const major = isMajor(e);
  const km = refPoint ? distanceKm(refPoint.lat, refPoint.lon, e.lat, e.lon) : null;
  return (
    <motion.li layout="position" initial={isNew ? { opacity: 0, x: -14 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <button
        type="button"
        aria-current={selected}
        onMouseEnter={() => useStore.setState({ hoverLive: e.id })}
        onMouseLeave={() => useStore.setState({ hoverLive: null })}
        onFocus={() => useStore.setState({ hoverLive: e.id })}
        onBlur={() => useStore.setState({ hoverLive: null })}
        onClick={() => {
          const s = useStore.getState();
          s.select({ kind: "live", id: e.id });
          s.flyTo(e.lat, e.lon, 2.3, 1.3);
        }}
        className={cn("feed-row flex w-full items-center gap-3 px-2.5 py-2 text-left", major && "bg-gradient-to-r from-orange/[0.09] to-transparent", selected && "bg-cyan/[0.06]")}
      >
        <MagMeter mag={e.mag} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[13px] leading-snug", major ? "font-medium text-white" : "text-white/90")}>
            {near && <span className="mr-1 text-[11px] font-normal text-dim">{near}</span>}
            {main}
          </span>
          <span className="num mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-dim">
            <span>{formatAgo(e.time, now)}</span>
            <span>{e.depth.toFixed(0)} km {depthClass(e.depth) === "shallow" ? "" : depthClass(e.depth)}</span>
            {km !== null && <span className="text-silver">{km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en-US")} km from {refPoint!.name}</span>}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {isNew && <span className="border border-cyan/60 px-1 text-[10px] leading-4 text-cyan">New</span>}
          {e.tsunami && <span className="border border-cyan/40 px-1 text-[10px] leading-4 text-cyan">Tsunami flag</span>}
          {e.alert && <span className="border px-1 text-[10px] capitalize leading-4" style={{ borderColor: ALERT[e.alert] ?? "var(--line-strong)", color: ALERT[e.alert] ?? "var(--silver)" }}>PAGER {e.alert}</span>}
          {e.status !== "reviewed" && !isNew && <span className="text-[10px] text-dim">auto</span>}
        </span>
      </button>
    </motion.li>
  );
}

const ALERT: Record<string, string> = { green: "#3ddc84", yellow: "var(--amber)", orange: "var(--orange)", red: "var(--red)" };

/* ── List ───────────────────────────────────────────────────── */

export function FeedList({ now }: { now: number }) {
  const events = useStore((s) => s.live);
  const status = useStore((s) => s.feedStatus);
  const feed = useStore((s) => s.feed);
  const watch = useStore((s) => s.watch);
  const selected = useStore((s) => s.selected);
  const [tab, setTab] = useState<Tab>("newest");
  const refPoint = watch[0] ?? null;

  const rows = useMemo(() => {
    let list = events;
    if (tab === "largest") list = [...events].sort((a, b) => (b.mag ?? -9) - (a.mag ?? -9));
    else if (tab === "significant") list = events.filter((e) => e.sig >= SIGNIFICANT_SIG || e.alert !== null || e.tsunami);
    else if (tab === "nearest" && refPoint) list = [...events].sort((a, b) => distanceKm(refPoint.lat, refPoint.lon, a.lat, a.lon) - distanceKm(refPoint.lat, refPoint.lon, b.lat, b.lon));
    return list.slice(0, LIST_LIMIT);
  }, [events, tab, refPoint]);

  return (
    <div>
      <SectionTitle>Activity</SectionTitle>
      {events.length > 0 && <ActivitySpark events={events} period={feed.period} now={status.fetched ?? now} />}
      <Segmented
        label="Order the feed"
        className="mb-2"
        value={tab}
        onChange={setTab}
        options={[
          { value: "newest", label: "Newest" },
          { value: "largest", label: "Largest" },
          { value: "significant", label: "Significant", title: `USGS significance ${SIGNIFICANT_SIG}+, a PAGER alert, or a tsunami flag` },
          { value: "nearest", label: "Nearest", title: "Closest to your first watched place" },
        ]}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
          {tab === "nearest" && !refPoint ? (
            <div className="well p-3 text-xs leading-relaxed text-silver">
              <p>Sort by distance from a place you choose. Add a watched place on the left, or use your location.</p>
              <button type="button" onClick={() => void locateAndWatch()} className="mt-2 inline-flex items-center gap-1.5 text-cyan hover:underline">
                <LocateFixed size={12} /> Use my location
              </button>
            </div>
          ) : status.state === "ready" && !rows.length ? (
            <p className="well p-3 text-xs leading-relaxed text-silver">
              {tab === "significant"
                ? `Nothing in this feed reaches USGS significance ${SIGNIFICANT_SIG}, a PAGER alert or a tsunami flag. That is the usual state of things.`
                : "No earthquakes in this feed yet. Choose a longer period or a lower magnitude threshold."}
            </p>
          ) : (
            <ol className="-mx-2.5 divide-y divide-white/[0.04]">
              {rows.map((e) => (
                <FeedRow key={e.id} e={e} now={now} isNew={status.since !== null && e.firstSeen > status.since} refPoint={refPoint} selected={selected?.kind === "live" && selected.id === e.id} />
              ))}
            </ol>
          )}
        </motion.div>
      </AnimatePresence>
      {events.length > LIST_LIMIT && rows.length === LIST_LIMIT && (
        <p className="mt-2 text-[11px] text-dim">
          Listing {LIST_LIMIT} of {events.length.toLocaleString("en-US")}. Every event is on the globe.
        </p>
      )}
    </div>
  );
}
