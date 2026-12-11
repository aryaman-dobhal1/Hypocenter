"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, ExternalLink, Link2, Radar, X } from "lucide-react";
import { Locator } from "@/components/ui/locator";
import { announce } from "@/components/shell/announcer";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { DepthBars } from "@/components/ui/depth-bars";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { MagMeter, splitPlace } from "@/components/live/feed";
import { magColor } from "@/components/archive/aftershock-chart";
import { useStore } from "@/state/store";
import { useCatalog } from "@/components/shell/experience";
import type { EventDetail, WindowStats } from "@/lib/catalog/catalog";
import { formatDay, formatUtc } from "@/lib/time";
import { formatLatLon } from "@/lib/geo";
import { depthClass, energyFromMagnitude, formatScientific, magnitudeClass, momentFromMw } from "@/lib/seismo";
import { usePlates } from "@/lib/plates";
import { BOUNDARY_STYLE } from "@/components/globe/plates";
import { Button, SectionTitle } from "@/components/ui/controls";
import { ARCHIVE } from "@/lib/archive/events";
import { sound } from "@/lib/sound";
import { shareUrl } from "@/lib/share";

function useWindowStats() {
  const { catalog, loadedYears } = useCatalog();
  const head = useStore((s) => s.head);
  const span = useStore((s) => s.span);
  const filter = useStore((s) => s.filter);
  const playing = useStore((s) => s.playing);
  const [stats, setStats] = useState<{ s: WindowStats; top: number[] } | null>(null);
  useEffect(() => {
    if (!catalog) return;
    const t = setTimeout(
      () => {
        const [d0, d1] = useStore.getState().window();
        setStats({ s: catalog.stats(d0, d1, filter), top: catalog.top(d0, d1, filter, 6) });
      },
      playing ? 200 : 80,
    );
    return () => clearTimeout(t);
  }, [catalog, loadedYears, head, span, filter, playing]);
  return stats;
}

function WindowSummary() {
  const stats = useWindowStats();
  const { catalog } = useCatalog();
  const select = useStore((s) => s.select);
  const flyTo = useStore((s) => s.flyTo);
  const loaded = useStore((s) => s.loaded);
  const [places, setPlaces] = useState<Record<number, string>>({});
  const top = stats?.top;
  useEffect(() => {
    if (!catalog || !top?.length) return;
    let live = true;
    Promise.all(top.map((i) => catalog.describe(i).then((d) => [i, d.place] as const))).then((r) => live && setPlaces(Object.fromEntries(r)), () => {});
    return () => {
      live = false;
    };
  }, [catalog, top]);

  if (!stats || !catalog) return <LoadingCatalogue />;
  const { s } = stats;
  const pick = (i: number) => {
    select({ kind: "catalog", index: i });
    flyTo(catalog.lat[i], catalog.lon[i], 2.2, 1.3);
    sound.select();
  };
  const strongest = s.strongest;
  const [near, main] = strongest >= 0 && places[strongest] ? splitPlace(places[strongest]) : [null, strongest >= 0 ? catalog.index.regions[catalog.region[strongest]] : ""];
  return (
    <div>
      <SectionTitle aside={loaded.years < loaded.totalYears && <span className="text-[10px] text-dim">partial: still loading</span>}>In this window</SectionTitle>
      <div className="well grid grid-cols-2">
        <div className="border-r border-white/[0.06] p-3">
          <p className="text-[11px] text-dim">Earthquakes</p>
          <AnimatedNumber value={s.count} className="num mt-0.5 block text-2xl font-light tracking-tight text-white" />
          <p className="num mt-0.5 truncate text-[11px] text-silver">
            {s.isc ? `${s.isc.toLocaleString("en-US")} small ones from ISC` : `${s.perDay >= 10 ? s.perDay.toFixed(0) : s.perDay.toFixed(1)} per day`}
          </p>
        </div>
        <div className="p-3">
          <p className="text-[11px] text-dim">M6 and above</p>
          <AnimatedNumber value={s.strong} className="num mt-0.5 block text-2xl font-light tracking-tight text-white" />
          <p className="num mt-0.5 text-[11px] text-silver">mean magnitude {s.count ? s.meanMag.toFixed(2) : "–"}</p>
        </div>
        {strongest >= 0 && (
          <button
            type="button"
            onClick={() => pick(strongest)}
            onMouseEnter={() => useStore.setState({ hoverCatalog: strongest })}
            onMouseLeave={() => useStore.setState({ hoverCatalog: null })}
            className="feed-row col-span-2 flex items-center gap-3 border-t border-white/[0.06] p-3 text-left"
          >
            <MagMeter mag={catalog.mag[strongest]} />
            <span className="min-w-0">
              <span className="block text-[11px] text-dim">
                Strongest, {formatDay(catalog.day[strongest])}
              </span>
              <span className="block truncate text-sm text-white">
                {near && <span className="mr-1 text-[11px] text-dim">{near}</span>}
                {main}
              </span>
            </span>
          </button>
        )}
        <div className="col-span-2 border-t border-white/[0.06] p-3">
          <p className="text-[11px] text-dim">Most active region</p>
          <p className="truncate text-sm text-white">{s.topRegion ?? "–"}</p>
          {s.topRegion && (
            <>
              <span className="mt-1.5 block h-[3px] bg-white/[0.06]" aria-hidden="true">
                <motion.span className="block h-full bg-cyan/80" initial={{ width: 0 }} animate={{ width: `${(s.topRegionCount / Math.max(1, s.count)) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
              </span>
              <p className="num mt-1 text-[11px] text-silver">
                {s.topRegionCount.toLocaleString("en-US")} events, {((s.topRegionCount / Math.max(1, s.count)) * 100).toFixed(0)}% of the window
              </p>
            </>
          )}
        </div>
      </div>

      {s.count > 0 && (
        <div className="mt-5">
          <SectionTitle>By magnitude</SectionTitle>
          <MagBins bins={s.magBins} />
        </div>
      )}

      {s.count > 0 && (
        <div className="mt-5">
          <SectionTitle>By depth</SectionTitle>
          <DepthBars counts={s.depthBins} />
        </div>
      )}

      {stats.top.length > 0 && (
        <div className="mt-5">
          <SectionTitle>Strongest events</SectionTitle>
          <ol className="-mx-2.5 divide-y divide-white/[0.04]">
            {stats.top.map((i) => {
              const [n, m] = places[i] ? splitPlace(places[i]) : [null, catalog.index.regions[catalog.region[i]]];
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    onMouseEnter={() => useStore.setState({ hoverCatalog: i })}
                    onMouseLeave={() => useStore.setState({ hoverCatalog: null })}
                    onFocus={() => useStore.setState({ hoverCatalog: i })}
                    onBlur={() => useStore.setState({ hoverCatalog: null })}
                    className={cn("feed-row flex w-full items-center gap-3 px-2.5 py-2 text-left", catalog.mag[i] >= 7 && "bg-gradient-to-r from-orange/[0.08] to-transparent")}
                  >
                    <MagMeter mag={catalog.mag[i]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-white">
                        {n && <span className="mr-1 text-[11px] text-dim">{n}</span>}
                        {m}
                      </span>
                      <span className="num block text-[11px] text-dim">
                        {formatDay(catalog.day[i])}, {catalog.depth[i].toFixed(0)} km deep
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

const MAG_BIN_LABELS = ["<4.5", "4.5–5", "5–6", "6–7", "7+"];
const MAG_BIN_COLOR = ["var(--silver)", "#5fb8d6", "var(--cyan)", "var(--orange)", "var(--red)"];

/** Counts per magnitude band. Log heights: each band holds roughly ten times fewer events than the last. */
function MagBins({ bins }: { bins: readonly number[] }) {
  const max = Math.max(1, ...bins);
  return (
    <div>
      <div className="flex h-16 items-end gap-[3px]" role="img" aria-label={`Events by magnitude: ${bins.map((b, i) => `${MAG_BIN_LABELS[i]} ${b}`).join(", ")}`}>
        {bins.map((b, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="num mb-1 text-[10px] text-silver">{b ? b.toLocaleString("en-US") : ""}</span>
            <motion.span
              className="block w-full"
              style={{ background: MAG_BIN_COLOR[i], opacity: 0.85 }}
              initial={false}
              animate={{ height: b ? `${Math.max(4, (Math.log10(b + 1) / Math.log10(max + 1)) * 72)}%` : "2px" }}
              transition={{ type: "spring", stiffness: 180, damping: 26 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px]">
        {MAG_BIN_LABELS.map((l) => (
          <span key={l} className="num flex-1 text-center text-[10px] text-dim">
            M{l}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-dim">Bar heights on a log scale.</p>
    </div>
  );
}

/** First-load state: the catalogue streams in year by year, newest first. */
function LoadingCatalogue() {
  const loaded = useStore((s) => s.loaded);
  const pct = loaded.totalYears ? (loaded.years / loaded.totalYears) * 100 : 0;
  return (
    <div role="status">
      <SectionTitle>In this window</SectionTitle>
      <p className="text-sm text-silver">Loading the catalogue{loaded.totalYears ? `: ${loaded.years} of ${loaded.totalYears} years` : "…"}</p>
      <span className="mt-2 block h-[3px] overflow-hidden bg-white/[0.06]">
        <motion.span className="block h-full bg-cyan" animate={{ width: `${Math.max(4, pct)}%` }} transition={{ duration: 0.5 }} />
      </span>
    </div>
  );
}

function Row({ k, v, note }: { k: string; v: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2 border-b border-line py-1.5 text-sm last:border-0">
      <dt className="text-xs text-dim">{k}</dt>
      <dd className="num min-w-0 text-white">
        {v}
        {note && <span className="block text-[11px] leading-snug text-silver">{note}</span>}
      </dd>
    </div>
  );
}

export function EventFacts({
  d,
}: {
  d: Pick<EventDetail, "mag" | "magType" | "time" | "lat" | "lon" | "depth" | "depthLikelyFixed" | "reviewed"> & { magFamily?: string; source?: EventDetail["source"]; author?: string | null };
}) {
  const isMw = d.magType.toLowerCase().startsWith("mw");
  return (
    <dl>
      <Row k="Magnitude" v={`${d.mag.toFixed(1)} ${d.magType}`} note={`${magnitudeClass(d.mag)}${d.magFamily ? `, ${d.magFamily.toLowerCase()} scale` : ""}`} />
      <Row k="Origin time" v={formatUtc(d.time)} />
      <Row
        k="Depth"
        v={`${d.depth.toFixed(1)} km`}
        note={
          <>
            {depthClass(d.depth)} (USGS class)
            {d.depthLikelyFixed && <span className="block text-amber">This looks like a fixed default depth: the true depth was not resolved.</span>}
          </>
        }
      />
      <Row k="Epicentre" v={formatLatLon(d.lat, d.lon)} />
      {d.source === "ISC Bulletin" ? (
        <Row k="Source" v="ISC Bulletin" note={d.author ? `Located by ${d.author === "NDI" ? "India's National Center for Seismology (NDI)" : `agency ${d.author}`}` : undefined} />
      ) : (
        <Row k="Status" v={d.reviewed ? "Reviewed by a seismologist" : "Automatic solution"} />
      )}
      <Row
        k="Seismic moment"
        v={`${formatScientific(momentFromMw(d.mag))} N·m`}
        note={isMw ? "From Mw: M₀ = 10^(1.5·Mw + 9.1)" : "Estimate: treats this magnitude as if it were Mw"}
      />
      <Row k="Radiated energy" v={`≈ ${formatScientific(energyFromMagnitude(d.mag))} J`} note="Estimate from log E = 1.5·M + 4.8" />
    </dl>
  );
}

/** The selected event's headline: a large magnitude readout and the place, nearest town first. */
function EventHeader({ mag, place, sub }: { mag: number | null; place: string; sub: string }) {
  const [near, main] = splitPlace(place);
  useEffect(() => {
    if (place) announce(`Selected: ${mag === null ? "earthquake of unknown magnitude" : `magnitude ${mag.toFixed(1)} earthquake`}, ${place}.${sub && sub !== place ? ` ${sub}.` : ""}`);
  }, [mag, place, sub]);
  return (
    <div className="pr-6">
      <div className="flex items-end gap-4">
        <span className="num text-[2.9rem] font-semibold leading-[0.85] tracking-tight" style={{ color: mag === null ? "var(--dim)" : magColor(Math.max(mag, 4.5)) }}>
          {mag === null ? "–" : mag.toFixed(1)}
        </span>
        <span className="pb-1">
          <span className="block text-[10px] text-dim">Magnitude</span>
          <MagMeter mag={mag} bare />
        </span>
      </div>
      {near && <p className="mt-3 text-xs text-silver">{near}</p>}
      <h2 className={`${near ? "" : "mt-3 "}text-lg font-medium leading-snug text-white`}>{main}</h2>
      <p className="text-xs text-dim">{sub}</p>
    </div>
  );
}

function ExploreLink({ id }: { id: string }) {
  return (
    <Link
      href={`/event?id=${encodeURIComponent(id)}`}
      className="group mt-3 flex items-center justify-between border border-cyan/50 bg-gradient-to-r from-cyan/15 to-cyan/[0.03] px-3.5 py-2.5 text-xs font-medium tracking-[0.06em] text-cyan transition-colors hover:border-cyan hover:from-cyan/25"
    >
      EXPLORE THIS EARTHQUAKE
      <ArrowUpRight size={14} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}

function EventPanel({ index }: { index: number }) {
  const { catalog } = useCatalog();
  const [d, setD] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = useStore((s) => s.set);
  const flyTo = useStore((s) => s.flyTo);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!catalog) return;
    let live = true;
    catalog.describe(index).then(
      (v) => live && setD(v),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [catalog, index]);
  const archive = useMemo(() => (d ? ARCHIVE.find((a) => d.time >= Date.parse(a.search.start) && d.time < Date.parse(a.search.end) && d.mag >= a.search.minMag) : undefined), [d]);

  if (error) return <p className="text-sm text-red">{error}</p>;
  if (!d) return <p className="text-sm text-dim">Loading event…</p>;
  return (
    <div>
      <EventHeader mag={d.mag} place={d.place} sub={d.region} />
      <div className="mt-3">
        <Locator lat={d.lat} lon={d.lon} color={magColor(Math.max(d.mag, 4.5))} label={d.place} />
      </div>
      {d.source !== "ISC Bulletin" && <ExploreLink id={d.id} />}
      {archive && (
        <Link href={`/archive/${archive.slug}`} className="mt-3 block border border-orange/50 bg-orange/10 px-3 py-2 text-sm text-white hover:border-orange">
          Open the investigation: {archive.name}
        </Link>
      )}
      <div className="mt-3">
        <EventFacts d={d} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" className="text-xs" onClick={() => flyTo(d.lat, d.lon, 1.6, 1.4)}>
          <Radar size={13} /> Fly to
        </Button>
        <Button
          variant="outline"
          className="text-xs"
          onClick={() => set({ section: { lat: d.lat, lon: d.lon, azimuth: 90, halfWidthKm: 150, label: "Through this event" } })}
        >
          <ArrowDownToLine size={13} /> Cross-section
        </Button>
        <Button
          variant="outline"
          className="text-xs"
          onClick={() => {
            const day = d.time / 86_400_000;
            set({ focus: { lat: d.lat, lon: d.lon, radiusKm: 350, label: d.place }, span: 365.25, head: Math.min(useStore.getState().now, day + 365.25), playing: false });
            flyTo(d.lat, d.lon, 1.75, 1.4);
          }}
        >
          Year after, nearby
        </Button>
        <Button
          variant="ghost"
          className="text-xs"
          onClick={async () => {
            await navigator.clipboard.writeText(shareUrl({ event: d.id }));
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          <Link2 size={13} /> {copied ? "Link copied" : "Copy link"}
        </Button>
      </div>
      <a href={d.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs text-cyan hover:underline">
        {d.source === "ISC Bulletin" ? "ISC event record" : "USGS event page"} ({d.id}) <ExternalLink size={11} />
      </a>
    </div>
  );
}

function PlatePanel({ code }: { code: string }) {
  const data = usePlates();
  const set = useStore((s) => s.set);
  const p = data?.plates.find((q) => q.code === code);
  if (!data || !p) return null;
  const names = (codes: string[]) => codes.map((c) => data.plates.find((q) => q.code === c)?.name ?? c).join(", ");
  const total = Object.values(p.boundaryKm).reduce((a, b) => a + (b ?? 0), 0);
  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] text-dim">Tectonic plate</p>
          <h2 className="display text-[1.35rem] leading-tight text-white">{p.name}</h2>
        </div>
        <button type="button" aria-label="Close plate details" onClick={() => set({ plate: null })} className="text-silver hover:text-white">
          <X size={16} />
        </button>
      </div>
      <dl className="mt-3">
        <Row k="Area" v={`≈ ${(p.areaKm2 / 1e6).toFixed(p.areaKm2 > 1e6 ? 1 : 2)} million km²`} note="Computed from the PB2002 outline" />
        <Row k="Neighbours" v={<span className="text-sm">{names(p.neighbours) || "–"}</span>} />
        <Row
          k="Relative motion"
          v={p.relVelocity ? `${p.relVelocity[0]}–${p.relVelocity[1]} mm/yr` : "–"}
          note="Speed relative to neighbouring plates along its boundaries (PB2002 steps)"
        />
      </dl>
      <p className="mt-3 text-[11px] text-dim">Boundary length by type</p>
      <ul className="mt-1 space-y-1">
        {(Object.keys(BOUNDARY_STYLE) as (keyof typeof BOUNDARY_STYLE)[]).map((k) => {
          const km = p.boundaryKm[k] ?? 0;
          if (!km) return null;
          return (
            <li key={k} className="text-xs text-silver">
              <span className="flex justify-between">
                <span>{BOUNDARY_STYLE[k].label}</span>
                <span className="num text-white">{km.toLocaleString("en-US")} km</span>
              </span>
              <span className="mt-0.5 block h-1 bg-line">
                <span className="block h-1" style={{ width: `${(km / total) * 100}%`, background: BOUNDARY_STYLE[k].color }} />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-dim">Bird (2003), An updated digital model of plate boundaries. Absolute plate motion is not part of this dataset, so it isn’t shown.</p>
    </div>
  );
}

function LivePanel({ id }: { id: string }) {
  const e = useStore((s) => s.live.find((v) => v.id === id));
  const flyTo = useStore((s) => s.flyTo);
  if (!e) return <p className="text-sm text-dim">This event is no longer in the selected feed.</p>;
  return (
    <div>
      <EventHeader mag={e.mag} place={e.place} sub={e.status === "reviewed" ? "Reviewed by USGS" : "Automatic solution: may be revised"} />
      <div className="mt-3">
        <Locator lat={e.lat} lon={e.lon} color={magColor(Math.max(e.mag ?? 0, 4.5))} label={e.place} />
      </div>
      <ExploreLink id={e.id} />
      <dl className="mt-3">
        <Row k="Magnitude" v={e.mag === null ? "Not yet computed" : `${e.mag.toFixed(1)} ${e.magType}`} />
        <Row k="Origin time" v={formatUtc(e.time)} />
        <Row k="First seen here" v={formatUtc(e.firstSeen)} note="When this page first received it from the USGS feed" />
        <Row k="Last updated" v={formatUtc(e.updated)} note="By USGS" />
        <Row k="Depth" v={`${e.depth.toFixed(1)} km`} note={depthClass(e.depth)} />
        <Row k="Epicentre" v={formatLatLon(e.lat, e.lon)} />
        {e.tsunami && <Row k="Tsunami" v="Flagged by USGS" note="Check official tsunami warning centres for warnings." />}
        {e.alert && <Row k="PAGER alert" v={e.alert} />}
        {e.felt !== null && <Row k="Felt reports" v={e.felt.toLocaleString("en-US")} />}
      </dl>
      <div className="mt-3 flex gap-2">
        <Button variant="outline" className="text-xs" onClick={() => flyTo(e.lat, e.lon, 1.7, 1.3)}>
          <Radar size={13} /> Fly to
        </Button>
        <a href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 text-xs text-cyan hover:underline">
          USGS event page <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
}

export function SelectionPanel() {
  const selected = useStore((s) => s.selected);
  const select = useStore((s) => s.select);
  if (!selected) return null;
  return (
    <div className="relative">
      <button type="button" aria-label="Close details" onClick={() => select(null)} className="absolute right-0 top-0 z-10 text-silver hover:text-white">
        <X size={16} />
      </button>
      {selected.kind === "catalog" ? <EventPanel key={selected.index} index={selected.index} /> : <LivePanel id={selected.id} />}
    </div>
  );
}

export function RightPanel() {
  const selected = useStore((s) => s.selected);
  const plate = useStore((s) => s.plate);
  const focus = useStore((s) => s.focus);
  const set = useStore((s) => s.set);
  return (
    <aside aria-label="Details" className="panel pointer-events-auto flex max-h-full w-[21rem] flex-col">
      <div className="space-y-5 overflow-y-auto scroll-thin p-4">
        {focus && (
          <div className="flex items-center justify-between border border-cyan/40 bg-cyan/5 px-3 py-2">
            <span className="min-w-0 truncate text-xs text-white">Within {focus.radiusKm.toLocaleString("en-US")} km of {focus.label}</span>
            <button type="button" aria-label="Clear focus" onClick={() => set({ focus: null })} className="text-silver hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}
        {selected ? <SelectionPanel /> : plate ? <PlatePanel code={plate} /> : <WindowSummary />}
      </div>
    </aside>
  );
}
