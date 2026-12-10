"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ExternalLink, Layers, Clock } from "lucide-react";
import { useStore } from "@/state/store";
import { useRouteMode } from "@/components/shell/use-route-mode";
import { useCatalog } from "@/components/shell/experience";
import { cameraRef } from "@/components/globe/camera-rig";
import { AFTERSHOCK_DAYS, aftershockRadiusKm, aftershocksFromCatalog, aftershocksFromUsgs, type Aftershock, type ArchiveItem } from "@/lib/archive/data";
import { depthClass, energyFromMagnitude, energyRatio, faultingStyle, formatScientific, momentFromMw, mwFromMoment } from "@/lib/seismo";
import { formatLatLon } from "@/lib/geo";
import { CATALOG_START_DAY, DAY_MS, formatUtc, isoDate } from "@/lib/time";
import { AftershockChart } from "./aftershock-chart";

const fmt = (n: number) => n.toLocaleString("en-US");
/** The reading column sits on the right: shift the view so the epicentre stays in the open space. */
const OFFSET = 0.42;

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-7">
      <h2 className="wide mb-4 text-xs font-semibold text-silver">{title}</h2>
      {children}
    </section>
  );
}

export function Fact({ k, v, note }: { k: string; v: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="py-2.5">
      <dt className="text-[11px] text-dim">{k}</dt>
      <dd className="num text-base text-white">{v}</dd>
      {note && <dd className="text-[11px] leading-relaxed text-dim">{note}</dd>}
    </div>
  );
}

export function Sup({ x }: { x: number }) {
  const [m, e] = formatScientific(x).split(" × 10^");
  return (
    <>
      {m} × 10<sup>{e}</sup>
    </>
  );
}

function Aftershocks({ item }: { item: ArchiveItem }) {
  const u = item.record.usgs;
  const { catalog } = useCatalog();
  const radius = aftershockRadiusKm(u.mag);
  const early = u.time < CATALOG_START_DAY * DAY_MS;
  const [state, setState] = useState<{ events: Aftershock[] | null; error: string | null }>({ events: null, error: null });

  useEffect(() => {
    const ctrl = new AbortController();
    const main = { time: u.time, lat: u.lat, lon: u.lon, mag: u.mag };
    const run = early ? aftershocksFromUsgs(main, radius, ctrl.signal) : catalog ? aftershocksFromCatalog(catalog, main, radius) : null;
    run?.then(
      (events) => !ctrl.signal.aborted && setState({ events, error: null }),
      (err: Error) => err.name !== "AbortError" && setState({ events: null, error: err.message }),
    );
    return () => ctrl.abort();
  }, [catalog, early, radius, u.time, u.lat, u.lon, u.mag]);

  const summary = useMemo(() => {
    const ev = state.events;
    if (!ev) return null;
    const within = (d: number) => ev.filter((e) => e.time - u.time <= d * DAY_MS).length;
    const largest = [...ev].sort((a, b) => b.mag - a.mag).slice(0, 5);
    return { day: within(1), week: within(7), total: ev.length, largest };
  }, [state.events, u.time]);

  return (
    <Section title="Aftershocks">
      <p className="mb-4 text-sm leading-relaxed text-silver">
        Earthquakes of M4.5 and above within {fmt(radius)} km of the epicentre in the year that followed, a search area scaled to the size of the rupture.
        {early &&
          " This earthquake predates Hypocenter’s catalogue, so these come straight from the USGS event service. Seismic networks of the time missed many smaller events, so treat the counts as a minimum. The globe shows the area’s activity over the 50 years since 1975."}
      </p>
      {state.error ? (
        <p className="border border-red/50 bg-red/10 p-3 text-xs text-white">The aftershock record couldn’t be loaded ({state.error}). Reload the page to try again.</p>
      ) : !summary ? (
        <p className="text-xs text-silver" role="status">
          Gathering aftershocks…
        </p>
      ) : summary.total === 0 ? (
        <p className="text-sm text-silver">No M4.5+ aftershocks were catalogued in this area within a year.</p>
      ) : (
        <>
          <dl className="mb-4 grid grid-cols-3 border border-line">
            {[
              ["First day", summary.day],
              ["First week", summary.week],
              ["First year", summary.total],
            ].map(([k, v], i) => (
              <div key={k} className={i ? "border-l border-line p-3" : "p-3"}>
                <dt className="text-[11px] text-dim">{k}</dt>
                <dd className="num text-xl text-white">{fmt(v as number)}</dd>
              </div>
            ))}
          </dl>
          <AftershockChart mainTime={u.time} mainMag={u.mag} events={state.events!} />
          <p className="mt-2 text-[11px] leading-relaxed text-dim">
            Time runs on a logarithmic scale: aftershock rates fall roughly in proportion to 1/time (the Omori–Utsu law), so each step right covers more time than the last. Early aftershocks are undercounted because they are lost in the mainshock’s coda.
          </p>
          <h3 className="mb-1 mt-5 text-xs text-silver">Largest aftershocks</h3>
          <ol>
            {summary.largest.map((e) => (
              <li key={e.time} className="flex items-baseline justify-between gap-4 border-b border-line/60 py-1.5 text-xs">
                <span className="num text-white">M{e.mag.toFixed(1)}</span>
                <span className="flex-1 text-silver">{formatUtc(e.time).replace(/:\d\d UTC$/, " UTC")}</span>
                <span className="text-dim">{e.depth.toFixed(0)} km deep</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}

export function Investigation({ item, prev, next }: { item: ArchiveItem; prev: ArchiveItem | null; next: ArchiveItem | null }) {
  const { record } = item;
  const u = record.usgs;
  const ncei = record.ncei;
  const tsunami = record.tsunami?.maxWaterHeight ? record.tsunami : null;
  const mech = u.mechanism;
  const radius = aftershockRadiusKm(u.mag);
  const day = u.time / DAY_MS;
  const early = day < CATALOG_START_DAY;
  const [full, setFull] = useState(false);
  useRouteMode("archive", { fly: false });

  // Globe: beacon on the epicentre; for catalogue-era events, the year of aftershocks around it.
  useEffect(() => {
    const s = useStore.getState();
    useStore.setState({
      marker: { lat: u.lat, lon: u.lon, mag: u.mag },
      focus: { lat: u.lat, lon: u.lon, radiusKm: radius, label: item.name },
      head: early ? s.now : Math.min(s.now, day + AFTERSHOCK_DAYS),
      span: early ? null : AFTERSHOCK_DAYS + 1,
    });
    s.flyTo(u.lat, u.lon, 2.4, 1.6);
    void cameraRef.current?.setFocalOffset(window.innerWidth >= 1024 ? OFFSET : 0, 0, 0, true);
  }, [u.lat, u.lon, u.mag, radius, item.name, day, early]);

  const narrative = u.tectonicSummary.length ? u.tectonicSummary.filter((p) => !/^Hayes et al\.|^References?:/i.test(p)) : u.impactSummary;
  const narrativeLabel = u.tectonicSummary.length ? "USGS tectonic summary" : "USGS historical summary";
  const shown = full ? narrative : narrative.slice(0, 3);
  const moment = mech?.scalarMoment ?? momentFromMw(u.mag);
  const style = mech ? faultingStyle(mech.rake1, mech.dip1) : null;
  const azimuth = mech ? Math.round((mech.strike1 + 90) % 360) : 90;
  const machineHref = early ? null : `/?t=${isoDate(day + 30)}&span=31`;
  const sectionHref = `/?section=${u.lat.toFixed(2)},${u.lon.toFixed(2)},${azimuth}`;

  return (
    <motion.article
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed bottom-14 right-0 top-16 w-full overflow-y-auto scroll-thin bg-obsidian/90 backdrop-blur-sm md:bottom-4 md:right-4 md:top-20 md:w-[36rem] md:bg-transparent md:backdrop-blur-none"
    >
      <div className="panel min-h-full bg-obsidian/80 px-6 pb-8 pt-6 md:px-9">
        <Link href="/archive" className="inline-flex items-center gap-1.5 text-xs text-silver hover:text-cyan">
          <ArrowLeft size={12} /> All investigations
        </Link>

        <header className="pb-8 pt-6">
          <p className="num text-xs text-silver">{formatUtc(u.time)}</p>
          <h1 className="wide mt-2 text-[2.1rem] font-semibold leading-[1.02] text-white md:text-[2.6rem]">{item.name}</h1>
          <p className="mt-2 text-sm text-silver">{item.place}</p>
          <div className="mt-7 flex items-end gap-6">
            <p className="leading-none">
              <span className="block text-[11px] text-dim">Moment magnitude</span>
              <span className="num wide block text-[4.5rem] font-semibold leading-[0.9]" style={{ color: u.mag >= 7.6 ? "var(--red)" : "var(--orange)" }}>
                {u.mag.toFixed(1)}
              </span>
            </p>
            <dl className="grid grid-cols-2 gap-x-6 pb-1 text-sm">
              <dt className="text-[11px] text-dim">Depth</dt>
              <dt className="text-[11px] text-dim">Setting</dt>
              <dd className="num text-white">{u.depth.toFixed(0)} km</dd>
              <dd className="text-white">{item.setting}</dd>
              <dd className="text-[11px] text-dim">{depthClass(u.depth)}</dd>
              <dd className="text-[11px] text-dim">{item.plates[0] === item.plates[1] ? `Within the ${item.plates[0]} plate` : `${item.plates[0]} and ${item.plates[1]} plates`}</dd>
            </dl>
          </div>
          <p className="mt-7 text-[15px] leading-relaxed text-white">{item.significance}</p>
          <a href={item.significanceSource.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-dim hover:text-cyan">
            Source: {item.significanceSource.title} <ExternalLink size={10} />
          </a>
        </header>

        {narrative.length > 0 && (
          <Section title="What happened">
            <blockquote className="space-y-3 border-l-2 border-cyan/50 pl-4 text-sm leading-relaxed text-silver">
              {shown.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </blockquote>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-dim">
              <a href={u.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-cyan">
                {narrativeLabel}, quoted from the event page <ExternalLink size={10} />
              </a>
              {narrative.length > 3 && (
                <button type="button" onClick={() => setFull(!full)} className="text-cyan hover:underline">
                  {full ? "Show less" : `Read all ${narrative.length} paragraphs`}
                </button>
              )}
            </p>
          </Section>
        )}

        <Section title="The rupture">
          <dl className="grid grid-cols-2 gap-x-6">
            <Fact k="Seismic moment" v={<><Sup x={moment} /> N·m</>} note={mech?.scalarMoment ? `From the USGS moment tensor (Mw ${mwFromMoment(moment).toFixed(2)})` : "Computed from Mw: M₀ = 10^(1.5·Mw + 9.1)"} />
            <Fact k="Radiated energy (estimate)" v={<>≈ <Sup x={energyFromMagnitude(u.mag)} /> J</>} note={`About ${fmt(Math.round(energyRatio(u.mag, 7)))}× an M7.0, from log E = 1.5·M + 4.8`} />
            <Fact k="Epicentre" v={formatLatLon(u.lat, u.lon)} />
            {style ? <Fact k="Faulting" v={style} note="From the rake of the first nodal plane" /> : <Fact k="Faulting" v="No moment tensor in ComCat" note="Instrumental solutions are rare before the 1970s" />}
          </dl>
          {mech && (
            <div className="mt-3">
              <table className="num w-full text-left text-xs">
                <caption className="mb-1 text-left text-[11px] text-dim">Nodal planes. One is the fault; the other is a mathematical twin that the waveforms alone can’t rule out.</caption>
                <thead className="text-dim">
                  <tr>
                    <th className="py-1 font-normal">Plane</th>
                    <th className="py-1 font-normal">Strike</th>
                    <th className="py-1 font-normal">Dip</th>
                    <th className="py-1 font-normal">Rake</th>
                  </tr>
                </thead>
                <tbody className="text-white">
                  <tr className="border-t border-line">
                    <td className="py-1.5">1</td>
                    <td>{mech.strike1}°</td>
                    <td>{mech.dip1}°</td>
                    <td>{mech.rake1}°</td>
                  </tr>
                  <tr className="border-t border-line">
                    <td className="py-1.5">2</td>
                    <td>{mech.strike2}°</td>
                    <td>{mech.dip2}°</td>
                    <td>{mech.rake2}°</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {(ncei || tsunami) && (
          <Section title="Impact">
            {ncei && (
              <dl className="grid grid-cols-2 gap-x-6">
                {ncei.deaths !== null && <Fact k="Deaths" v={fmt(ncei.deaths)} note={ncei.includesSecondaryEffects ? "Includes deaths from the tsunami or other secondary effects" : undefined} />}
                {ncei.injuries !== null && <Fact k="Injuries" v={fmt(ncei.injuries)} />}
                {ncei.housesDestroyed !== null && <Fact k="Houses destroyed" v={fmt(ncei.housesDestroyed)} />}
                {ncei.damageMillions !== null && <Fact k="Damage" v={ncei.damageMillions >= 1000 ? `$${(ncei.damageMillions / 1000).toFixed(1)} billion` : `$${fmt(Math.round(ncei.damageMillions))} million`} note="In US dollars of the time, not adjusted for inflation" />}
              </dl>
            )}
            {tsunami && (
              <div className="mt-4 border border-cyan/40 bg-cyan/5 p-4">
                <p className="text-[11px] text-dim">Tsunami: highest water level recorded</p>
                <p className="num text-2xl text-white">{tsunami.maxWaterHeight!.toFixed(1)} m</p>
                {tsunami.deaths ? <p className="text-xs text-silver">{fmt(tsunami.deaths)} deaths attributed to the tsunami by NCEI</p> : null}
                <a href={tsunami.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-cyan hover:underline">
                  NCEI tsunami record <ExternalLink size={10} />
                </a>
              </div>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-dim">
              Figures from the NOAA NCEI Global Significant Earthquake Database. Casualty counts differ between sources and are revised for years afterwards; treat them as the record’s best figure, not an exact count.
            </p>
          </Section>
        )}

        <Aftershocks item={item} />

        <Section title="Explore">
          <div className="flex flex-wrap gap-2">
            {machineHref && (
              <Link href={machineHref} className="inline-flex items-center gap-2 border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan">
                <Clock size={13} /> Replay the month in the time machine
              </Link>
            )}
            <Link href={sectionHref} className="inline-flex items-center gap-2 border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan">
              <Layers size={13} /> Cut through the Earth here
            </Link>
          </div>
          <p className="mt-2 text-[11px] text-dim">The cross-section runs perpendicular to the fault strike{mech ? ` (${mech.strike1}°)` : ""}.</p>
        </Section>

        <Section title="Sources">
          <ul className="space-y-2 text-xs">
            <li>
              <a href={u.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan hover:underline">
                USGS event page: {u.title} <ExternalLink size={10} />
              </a>
            </li>
            {ncei && (
              <li>
                <a href={ncei.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan hover:underline">
                  NOAA NCEI significant earthquake record {ncei.id} <ExternalLink size={10} />
                </a>
              </li>
            )}
            {u.links.slice(0, 6).map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-silver hover:text-cyan">
                  {l.title} <ExternalLink size={10} />
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] leading-relaxed text-dim">The aftershock search radius is 0.6 times the rupture length from Wells &amp; Coppersmith (1994) plus 75 km, kept between 100 and 700 km. It is a search area, not a measured aftershock zone.</p>
        </Section>

        <nav className="grid grid-cols-2 gap-3 border-t border-line pt-6 text-xs" aria-label="Other investigations">
          {prev ? (
            <Link href={`/archive/${prev.slug}`} className="group flex items-center gap-3 text-silver hover:text-white">
              <ArrowLeft size={14} className="shrink-0 group-hover:text-cyan" />
              <span>
                <span className="block text-[11px] text-dim">{new Date(prev.record.usgs.time).getUTCFullYear()}</span>
                {prev.name}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/archive/${next.slug}`} className="group flex items-center justify-end gap-3 text-right text-silver hover:text-white">
              <span>
                <span className="block text-[11px] text-dim">{new Date(next.record.usgs.time).getUTCFullYear()}</span>
                {next.name}
              </span>
              <ArrowRight size={14} className="shrink-0 group-hover:text-cyan" />
            </Link>
          )}
        </nav>
      </div>
    </motion.article>
  );
}
