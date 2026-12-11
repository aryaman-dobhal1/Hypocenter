"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, Clock, ExternalLink, Layers, Waves } from "lucide-react";
import { useStore } from "@/state/store";
import { useRouteMode } from "@/components/shell/use-route-mode";
import { useCatalog } from "@/components/shell/experience";
import { cameraRef } from "@/components/globe/camera-rig";
import { Fact, Section, Sup } from "@/components/archive/investigation";
import { AftershockChart, magColor } from "@/components/archive/aftershock-chart";
import { fetchEventDetail, nearestBoundary, type EventDetailFull } from "@/lib/event-detail";
import { aftershockRadiusKm, aftershocksFromUsgs, type Aftershock } from "@/lib/archive/data";
import { usePlates, plateAt } from "@/lib/plates";
import { depthClass, energyFromMagnitude, energyRatio, faultingStyle, momentFromMw, mwFromMoment } from "@/lib/seismo";
import { distanceKm, formatLatLon } from "@/lib/geo";
import { DAY_MS, formatAgo, formatUtc, isoDate } from "@/lib/time";
import { FLAG_ISC } from "@/lib/catalog/format";
import { splitPlace } from "@/components/live/feed";

const fmt = (n: number) => n.toLocaleString("en-US");
const OFFSET = 0.42;
const NEARBY_KM = 100;

const KIND_PHRASE: Record<string, string> = {
  SUB: "a subduction zone",
  OCB: "an oceanic convergent boundary",
  CCB: "a continental collision boundary",
  OSR: "a mid-ocean spreading ridge",
  CRB: "a continental rift",
  OTF: "an oceanic transform fault",
  CTF: "a continental transform fault",
};

const PAGER: Record<string, { color: string; text: string }> = {
  green: { color: "#3ddc84", text: "Limited impact expected: little or no damage, low likelihood of fatalities." },
  yellow: { color: "var(--amber)", text: "Some fatalities and damage possible. A local or regional response may be needed." },
  orange: { color: "var(--orange)", text: "Significant casualties and damage likely. A national response may be needed." },
  red: { color: "var(--red)", text: "High casualties and extensive damage probable. An international response may be needed." },
};

const MMI = ["", "I Not felt", "II Weak", "III Weak", "IV Light", "V Moderate", "VI Strong", "VII Very strong", "VIII Severe", "IX Violent", "X+ Extreme"];
const mmiLabel = (v: number) => MMI[Math.max(1, Math.min(10, Math.round(v)))];

function Tectonics({ d }: { d: EventDetailFull }) {
  const plates = usePlates();
  const ctx = useMemo(() => {
    if (!plates) return null;
    const inside = plateAt(plates, d.lat, d.lon);
    const near = nearestBoundary(plates, d.lat, d.lon);
    const name = (code: string) => plates.plates.find((p) => p.code === code)?.name ?? code;
    const pair = near ? near.boundary.pair.split(/[-/\\]/).map(name) : [];
    return { inside, near, pair };
  }, [plates, d.lat, d.lon]);
  if (!ctx) return <p className="text-xs text-silver">Loading plate boundaries…</p>;
  const { inside, near, pair } = ctx;
  const sub = near && (near.boundary.cls === "SUB" || near.boundary.cls === "OCB");
  const dc = depthClass(d.depth);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-silver">
      <p>
        {inside ? <>The epicentre lies on the <span className="text-white">{inside.name} plate</span>. </> : null}
        {near && (
          <>
            The nearest plate boundary is {KIND_PHRASE[near.boundary.cls] ?? "a plate boundary"}
            {pair.length === 2 ? ` between the ${pair[0]} and ${pair[1]} plates` : ""}, about <span className="num text-white">{fmt(Math.round(near.km / 5) * 5)} km</span> away
            {near.boundary.vel ? <>, where the plates move about <span className="num text-white">{near.boundary.vel.toFixed(0)} mm</span> a year relative to each other</> : null}.
          </>
        )}
      </p>
      <p>
        {dc === "shallow"
          ? near && near.km < 150
            ? "At this depth the rupture was in the crust or along the plate interface, where most damaging earthquakes happen."
            : "At this depth the rupture was in the crust. Far from a plate boundary, earthquakes like this release stress built up inside the plate."
          : sub && near!.km < 600
            ? `At ${d.depth.toFixed(0)} km the rock is too hot and soft to break like the crust does. Earthquakes this deep happen inside the cold slab of ocean plate sinking into the mantle at the subduction zone.`
            : `At ${d.depth.toFixed(0)} km this is an ${dc} earthquake. Events this deep almost always occur inside slabs of ocean plate descending into the mantle.`}
      </p>
      <p className="text-[11px] text-dim">Plate outlines and boundary types from Bird (2003), PB2002. Distance is to the nearest boundary vertex, so it is approximate.</p>
    </div>
  );
}

function History({ d }: { d: EventDetailFull }) {
  const { catalog, loadedYears } = useCatalog();
  const stats = useMemo(() => {
    if (!catalog || loadedYears < 0) return null;
    let count = 0;
    let largest = -1;
    let before = 0;
    for (let i = 0; i < catalog.total; i++) {
      if (catalog.mag[i] === 0 || catalog.flags[i] & FLAG_ISC) continue;
      if (Math.abs(catalog.lat[i] - d.lat) > 1) continue;
      if (distanceKm(d.lat, d.lon, catalog.lat[i], catalog.lon[i]) > NEARBY_KM) continue;
      if (Math.abs(catalog.secs[i] * 1000 - d.time) < 60_000) continue; // this event itself
      count++;
      if (catalog.secs[i] * 1000 < d.time) before++;
      if (largest < 0 || catalog.mag[i] > catalog.mag[largest]) largest = i;
    }
    return { count, largest, before, complete: catalog.ready };
  }, [catalog, loadedYears, d.lat, d.lon, d.time]);
  if (!stats) return <p className="text-xs text-silver">Loading the 50-year catalogue…</p>;
  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-6">
        <Fact k={`M4.5+ within ${NEARBY_KM} km since 1975`} v={fmt(stats.count)} note={stats.complete ? "USGS ComCat, excluding this event" : "Still loading some years"} />
        {stats.largest >= 0 ? (
          <Fact
            k="Largest of them"
            v={<span style={{ color: magColor(catalog!.mag[stats.largest]) }}>M{catalog!.mag[stats.largest].toFixed(1)}</span>}
            note={formatUtc(catalog!.secs[stats.largest] * 1000).replace(/, .*$/, "")}
          />
        ) : (
          <Fact k="Largest of them" v="None" note="A quiet area in the instrumental record" />
        )}
      </dl>
      <Link
        href={`/?section=${d.lat.toFixed(2)},${d.lon.toFixed(2)},90`}
        className="mt-3 inline-flex items-center gap-2 border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan"
      >
        <Layers size={13} /> See 50 years beneath this place
      </Link>
    </div>
  );
}

function After({ d, now }: { d: EventDetailFull; now: number }) {
  const mag = d.mag ?? 0;
  const radius = aftershockRadiusKm(mag);
  const [state, setState] = useState<{ events: Aftershock[] | null; error: string | null }>({ events: null, error: null });
  useEffect(() => {
    const ctrl = new AbortController();
    aftershocksFromUsgs({ time: d.time, lat: d.lat, lon: d.lon }, radius, ctrl.signal).then(
      (events) => !ctrl.signal.aborted && setState({ events, error: null }),
      (err: Error) => err.name !== "AbortError" && setState({ events: null, error: err.message }),
    );
    return () => ctrl.abort();
  }, [d.time, d.lat, d.lon, radius]);
  const ev = state.events;
  const days = Math.min(365, (now - d.time) / DAY_MS);
  return (
    <Section title="What followed">
      <p className="mb-4 text-sm leading-relaxed text-silver">
        M4.5+ earthquakes within {fmt(radius)} km in the {days >= 365 ? "year" : `${days < 2 ? "hours" : `${Math.floor(days)} days`}`} after this one, straight from the USGS event service. The search area is scaled to the size of the rupture.
      </p>
      {state.error ? (
        <p className="border border-red/50 bg-red/10 p-3 text-xs text-white">The record of later events couldn’t be loaded ({state.error}).</p>
      ) : !ev ? (
        <p className="text-xs text-silver" role="status">
          Asking USGS for later events…
        </p>
      ) : ev.length === 0 ? (
        <p className="text-sm text-silver">None so far.</p>
      ) : (
        <>
          <dl className="well mb-4 grid grid-cols-3">
            {[
              ["First day", ev.filter((e) => e.time - d.time <= DAY_MS).length],
              ["First week", ev.filter((e) => e.time - d.time <= 7 * DAY_MS).length],
              [days >= 365 ? "First year" : "So far", ev.length],
            ].map(([k, v], i) => (
              <div key={k} className={i ? "border-l border-white/[0.06] p-3" : "p-3"}>
                <dt className="text-[11px] text-dim">{k}</dt>
                <dd className="num text-xl text-white">{fmt(v as number)}</dd>
              </div>
            ))}
          </dl>
          {ev.length >= 3 && <AftershockChart mainTime={d.time} mainMag={mag} events={ev} />}
        </>
      )}
    </Section>
  );
}

export function EventView({ id }: { id: string }) {
  const [state, setState] = useState<{ d: EventDetailFull | null; error: string | null; at: number }>({ d: null, error: null, at: 0 });
  useRouteMode("archive", { fly: false });

  useEffect(() => {
    const ctrl = new AbortController();
    fetchEventDetail(id, ctrl.signal).then(
      (d) => setState({ d, error: null, at: Date.now() }),
      (err: Error) => err.name !== "AbortError" && setState({ d: null, error: err.message, at: Date.now() }),
    );
    return () => ctrl.abort();
  }, [id]);

  const d = state.d;
  useEffect(() => {
    if (!d) return;
    const s = useStore.getState();
    const day = d.time / DAY_MS;
    useStore.setState({ marker: { lat: d.lat, lon: d.lon, mag: d.mag ?? 4 }, head: Math.min(s.now, day + 30), span: 365 * 50 });
    s.flyTo(d.lat, d.lon, 2.2, 1.6);
    void cameraRef.current?.setFocalOffset(window.innerWidth >= 1024 ? OFFSET : 0, 0, 0, true);
  }, [d]);

  return (
    <motion.article
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed bottom-14 right-0 top-16 w-full overflow-y-auto scroll-thin bg-obsidian/90 backdrop-blur-sm md:bottom-4 md:right-4 md:top-20 md:w-[36rem] md:bg-transparent md:backdrop-blur-none"
    >
      <div className="panel min-h-full bg-obsidian/85 px-6 pb-8 pt-6 md:px-9">
        <Link href="/live" className="inline-flex items-center gap-1.5 text-xs text-silver hover:text-cyan">
          <ArrowLeft size={12} /> Live earthquakes
        </Link>
        {state.error ? (
          <div className="mt-8 border border-red/50 bg-red/10 p-4 text-sm text-white">
            <p className="font-medium">This event couldn’t be loaded.</p>
            <p className="mt-1 text-silver">{state.error}.</p>
          </div>
        ) : !d ? (
          <p className="mt-8 text-sm text-silver" role="status">
            Loading the USGS record for {id}…
          </p>
        ) : (
          <Body d={d} now={state.at} />
        )}
      </div>
    </motion.article>
  );
}

function Body({ d, now }: { d: EventDetailFull; now: number }) {
  const [near, main] = splitPlace(d.place || d.title);
  const mag = d.mag ?? 0;
  const mech = d.mechanism;
  const moment = mech?.scalarMoment ?? momentFromMw(mag);
  const style = mech ? faultingStyle(mech.rake1, mech.dip1) : null;
  const azimuth = mech ? Math.round((mech.strike1 + 90) % 360) : 90;
  const day = d.time / DAY_MS;
  const [full, setFull] = useState(false);
  const shown = full ? d.tectonicSummary : d.tectonicSummary.slice(0, 3);
  const pager = d.alert ? PAGER[d.alert] : null;
  const inCatalog = d.time < Date.UTC(new Date(now).getUTCFullYear(), 0, 1) && mag >= 4.5;

  return (
    <>
      <header className="pb-8 pt-6">
        <p className="num text-xs text-silver">
          {formatUtc(d.time)} · {formatAgo(d.time, now)}
        </p>
        {near && <p className="mt-3 text-sm text-silver">{near}</p>}
        <h1 className="mt-1 text-[1.9rem] font-semibold leading-[1.08] tracking-tight text-white md:text-[2.3rem]">{main}</h1>
        <div className="mt-7 flex items-end gap-7">
          <p className="leading-none">
            <span className="block text-[11px] text-dim">Magnitude{d.magType ? ` (${d.magType})` : ""}</span>
            <span className="num display block text-[4.75rem] font-medium leading-[0.9]" style={{ color: magColor(Math.max(mag, 4.5)) }}>
              {d.mag === null ? "–" : mag.toFixed(1)}
            </span>
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-0.5 pb-1 text-sm">
            <dt className="text-[11px] text-dim">Depth</dt>
            <dt className="text-[11px] text-dim">Epicentre</dt>
            <dd className="num text-white">{d.depth.toFixed(1)} km</dd>
            <dd className="num text-white">{formatLatLon(d.lat, d.lon)}</dd>
            <dd className="text-[11px] text-dim">{depthClass(d.depth)}</dd>
            <dd className="text-[11px] text-dim">{d.status === "reviewed" ? "Reviewed by USGS" : "Automatic solution, may change"}</dd>
          </dl>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-[11px]">
          {pager && (
            <span className="border px-2 py-1 capitalize" style={{ borderColor: pager.color, color: pager.color }}>
              PAGER {d.alert}
            </span>
          )}
          {d.tsunami && (
            <span className="inline-flex items-center gap-1 border border-cyan/50 px-2 py-1 text-cyan">
              <Waves size={11} /> Tsunami flag
            </span>
          )}
          {d.mmi !== null && <span className="border border-line-strong px-2 py-1 text-silver">Peak shaking {mmiLabel(d.mmi)}</span>}
          {d.felt !== null && d.felt > 0 && <span className="border border-line-strong px-2 py-1 text-silver">{fmt(d.felt)} felt reports</span>}
        </div>
      </header>

      <Section title="Tectonic setting">
        <Tectonics d={d} />
      </Section>

      {d.tectonicSummary.length > 0 && (
        <Section title="What USGS says">
          <blockquote className="space-y-3 border-l-2 border-cyan/50 pl-4 text-sm leading-relaxed text-silver">
            {shown.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </blockquote>
          {d.tectonicSummary.length > 3 && (
            <button type="button" onClick={() => setFull(!full)} className="mt-3 text-[11px] text-cyan hover:underline">
              {full ? "Show less" : `Read all ${d.tectonicSummary.length} paragraphs`}
            </button>
          )}
        </Section>
      )}

      <Section title="The rupture">
        <dl className="grid grid-cols-2 gap-x-6">
          <Fact k="Seismic moment" v={<><Sup x={moment} /> N·m</>} note={mech?.scalarMoment ? `From the USGS ${d.mechanismSource} (Mw ${mwFromMoment(moment).toFixed(2)})` : "Estimate from the magnitude: M₀ = 10^(1.5·M + 9.1)"} />
          <Fact k="Radiated energy (estimate)" v={<>≈ <Sup x={energyFromMagnitude(mag)} /> J</>} note={mag >= 6 ? `About ${energyRatio(mag, 6).toFixed(0)}× an M6.0, from log E = 1.5·M + 4.8` : "From log E = 1.5·M + 4.8"} />
          {style ? <Fact k="Faulting" v={style} note={`From the rake of the first nodal plane (${d.mechanismSource})`} /> : <Fact k="Faulting" v="Not determined" note="USGS computes moment tensors mainly for M4.5+ events" />}
          {mech && <Fact k="Nodal planes (strike/dip/rake)" v={<span className="text-sm">{mech.strike1}°/{mech.dip1}°/{mech.rake1}° · {mech.strike2}°/{mech.dip2}°/{mech.rake2}°</span>} note="One is the fault; the waveforms alone can’t say which" />}
        </dl>
      </Section>

      {(pager || d.mmi !== null || (d.felt ?? 0) > 0) && (
        <Section title="Shaking and impact">
          <dl className="grid grid-cols-2 gap-x-6">
            {d.mmi !== null && <Fact k="Strongest shaking (ShakeMap)" v={mmiLabel(d.mmi)} note={`Modified Mercalli intensity ${d.mmi.toFixed(1)}, estimated from instruments and models`} />}
            {d.felt !== null && d.felt > 0 && <Fact k="Did You Feel It?" v={`${fmt(d.felt)} reports`} note={d.cdi !== null ? `Strongest reported intensity ${mmiLabel(d.cdi)}` : undefined} />}
          </dl>
          {pager && (
            <p className="mt-3 border-l-2 pl-3 text-xs leading-relaxed text-silver" style={{ borderColor: pager.color }}>
              <span className="capitalize text-white">PAGER {d.alert}.</span> {pager.text} PAGER is the USGS rapid estimate of losses, made within minutes from shaking and population data.
            </p>
          )}
        </Section>
      )}

      {mag >= 5.5 && <After d={d} now={now} />}

      <Section title="This place, 1975 to today">
        <History d={d} />
      </Section>

      <Section title="Explore">
        <div className="flex flex-wrap gap-2">
          {inCatalog && (
            <Link href={`/?t=${isoDate(day + 30)}&span=31&event=${encodeURIComponent(d.id)}`} className="inline-flex items-center gap-2 border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan">
              <Clock size={13} /> Open in the time machine
            </Link>
          )}
          <Link href={`/?section=${d.lat.toFixed(2)},${d.lon.toFixed(2)},${azimuth}`} className="inline-flex items-center gap-2 border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan">
            <Layers size={13} /> Cut through the Earth here
          </Link>
        </div>
      </Section>

      <Section title="Source">
        <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-cyan hover:underline">
          USGS event page: {d.title} <ExternalLink size={10} />
        </a>
        <p className="mt-2 text-[11px] text-dim">
          Network {d.network.toUpperCase() || "unknown"}, event id {d.id}, last updated {formatUtc(d.updated)}.
        </p>
      </Section>
    </>
  );
}
