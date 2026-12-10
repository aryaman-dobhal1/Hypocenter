"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Globe2 } from "lucide-react";
import { useStore } from "@/state/store";
import { useRouteMode } from "@/components/shell/use-route-mode";
import { useCatalog } from "@/components/shell/experience";
import { aggregate, DEPTH_BIN_KM, periodStats, type Aggregates, type PeriodStats } from "@/lib/analytics";
import type { Catalog } from "@/lib/catalog/catalog";
import { formatScientific } from "@/lib/seismo";
import { BarChart, type Bar } from "./bar-chart";

const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const sci = (x: number) => {
  const [m, e] = formatScientific(x).split(" × 10^");
  return (
    <>
      {m} × 10<sup>{e}</sup>
    </>
  );
};

function Figure({ title, caption, children }: { title: string; caption?: React.ReactNode; children: React.ReactNode }) {
  return (
    <figure className="min-w-0">
      <h3 className="mb-2 text-sm font-medium text-white">{title}</h3>
      {children}
      {caption && <figcaption className="mt-2 text-xs leading-relaxed text-silver">{caption}</figcaption>}
    </figure>
  );
}

function evenYear(key: string) {
  const y = Number(key);
  return y % 10 === 0 || y === 1975;
}

function yearBars(agg: Aggregates, pick: (y: Aggregates["years"][number]) => number, unit: string, highlightTop = 0, labeller?: (y: Aggregates["years"][number]) => string): Bar[] {
  const ranked = new Set(
    [...agg.years]
      .sort((a, b) => pick(b) - pick(a))
      .slice(0, highlightTop)
      .map((y) => y.year),
  );
  const thisYear = new Date().getUTCFullYear();
  return agg.years.map((y) => ({
    key: String(y.year),
    value: pick(y),
    highlight: ranked.has(y.year),
    muted: y.year === thisYear,
    label: ranked.has(y.year) && labeller ? labeller(y) : undefined,
    tooltip: (
      <>
        <p className="num text-sm text-white">{y.year}</p>
        <p className="text-silver">
          {unit === "energy" ? sci(pick(y)) : fmt(pick(y))} {unit === "energy" ? "J (estimate)" : unit}
        </p>
        {y.year === thisYear && <p className="text-dim">Year to date</p>}
      </>
    ),
  }));
}

function Trends({ agg }: { agg: Aggregates }) {
  const early = periodStats(agg, 1975, 1999);
  const late = periodStats(agg, 2000, new Date().getUTCFullYear());
  const m7Change = early.m7PerYear ? (late.m7PerYear - early.m7PerYear) / early.m7PerYear : 0;
  const flat = Math.abs(m7Change) < 0.2;
  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-1 text-lg font-medium text-white">Earthquakes per year</h2>
      {!agg.complete ? (
        <p className="mb-5 max-w-3xl text-sm leading-relaxed text-silver">The comparison between 1975–1999 and the years since 2000 appears once every year has loaded.</p>
      ) : (
        <p className="mb-5 max-w-3xl text-sm leading-relaxed text-silver">
        M4.5+ earthquakes went from {fmt(early.perYear)} a year in 1975–1999 to {fmt(late.perYear)} a year since 2000, while M7+ averaged {fmt(early.m7PerYear, 1)} and {fmt(late.m7PerYear, 1)}.{" "}
        {flat
          ? "Most of the rise in smaller events reflects denser seismic networks detecting more of them; large earthquakes, recorded reliably throughout, show no comparable increase."
          : "Part of the change in smaller events reflects denser seismic networks; differences in large-event rates over a few decades are within natural variability."}
        </p>
      )}
      <div className="grid gap-8 lg:grid-cols-3">
        <Figure title="M4.5 and above">
          <BarChart label="Earthquakes of M4.5 and above per year" bars={yearBars(agg, (y) => y.count, "earthquakes")} xTick={evenYear} />
        </Figure>
        <Figure title="M6 and above">
          <BarChart label="Earthquakes of M6 and above per year" bars={yearBars(agg, (y) => y.m6, "earthquakes")} xTick={evenYear} />
        </Figure>
        <Figure title="M7 and above">
          <BarChart label="Earthquakes of M7 and above per year" bars={yearBars(agg, (y) => y.m7, "earthquakes")} xTick={evenYear} />
        </Figure>
      </div>
      <p className="mt-3 text-[11px] text-dim">Each chart has its own scale. The current year is shown faded because it is not over.</p>
    </section>
  );
}

function Energy({ agg, catalog }: { agg: Aggregates; catalog: Catalog }) {
  const total = agg.years.reduce((t, y) => t + y.energy, 0);
  const top = [...agg.years].sort((a, b) => b.energy - a.energy).slice(0, 2);
  const share = total ? top.reduce((t, y) => t + y.energy, 0) / total : 0;
  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-1 text-lg font-medium text-white">Energy released</h2>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-silver">
        Because energy grows about 32-fold per magnitude unit, a handful of great earthquakes dominate. {top.map((y) => y.year).join(" and ")} alone account for {fmt(share * 100)}% of all the energy estimated for M4.5+ earthquakes since 1975.
      </p>
      <Figure title="Estimated radiated energy per year (joules)" caption="Estimated from each event’s magnitude with log₁₀E = 1.5·M + 4.8, then summed. The labels give each highlighted year’s largest earthquake.">
        <BarChart
          label="Estimated seismic energy released per year"
          bars={yearBars(agg, (y) => y.energy, "energy", 4, (y) => (y.largest >= 0 ? `M${catalog.mag[y.largest].toFixed(1)}` : ""))}
          height={220}
          format={(v) => (v === 0 ? "0" : formatScientific(v, 0).replace(" × 10^", "e"))}
          xTick={evenYear}
        />
      </Figure>
    </section>
  );
}

function Depths({ agg }: { agg: Aggregates }) {
  const bars: Bar[] = Array.from(agg.depth, (n, i) => {
    const lo = i * DEPTH_BIN_KM;
    const spike = lo === 10 || lo === 30;
    return {
      key: String(lo),
      value: n,
      highlight: spike,
      tooltip: (
        <>
          <p className="num text-sm text-white">{i === agg.depth.length - 1 ? `${lo}+ km` : `${lo}–${lo + DEPTH_BIN_KM} km`}</p>
          <p className="text-silver">{fmt(n)} earthquakes</p>
          {spike && <p className="text-amber">Includes events placed at a default depth</p>}
        </>
      ),
    };
  });
  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-1 text-lg font-medium text-white">How deep</h2>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-silver">
        Most earthquakes are in the top 70 km. Below that the count falls away, then rises again between about 500 and 650 km, where slabs of old ocean plate reach the bottom of the transition zone. The vertical scale is logarithmic so the deep events stay visible.
      </p>
      <Figure
        title="Earthquakes by depth, 10 km bins"
        caption={
          <>
            The orange spikes are partly an artefact: when a depth can’t be resolved, agencies fix it at a default value, most often 10 km or 33–35 km. Hypocenter flags those events individually.
          </>
        }
      >
        <BarChart label="Earthquakes by depth in 10 km bins" bars={bars} log height={200} xTick={(k) => Number(k) % 100 === 0} />
      </Figure>
    </section>
  );
}

const pct = (a: number, b: number) => {
  if (!a) return "–";
  const d = ((b - a) / a) * 100;
  return `${d > 0 ? "+" : ""}${fmt(d)}%`;
};

function Picker({ value, onChange, name, years }: { value: [number, number]; onChange: (v: [number, number]) => void; name: string; years: number[] }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {[0, 1].map((k) => (
        <label key={k} className="flex items-center gap-2">
          <span className="sr-only">
            {name} {k ? "last year" : "first year"}
          </span>
          {k === 1 && <span className="text-dim">to</span>}
          <select
            value={value[k]}
            onChange={(e) => onChange(k ? [value[0], Number(e.target.value)] : [Number(e.target.value), value[1]])}
            className="num border border-line-strong bg-midnight px-2 py-1 text-white"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

function Compare({ agg, catalog }: { agg: Aggregates; catalog: Catalog }) {
  const first = agg.years[0].year;
  const last = agg.years.at(-1)!.year;
  const [a, setA] = useState<[number, number]>([1975, 1999]);
  const [b, setB] = useState<[number, number]>([2000, last]);
  const sa = useMemo(() => periodStats(agg, Math.min(...a), Math.max(...a)), [agg, a]);
  const sb = useMemo(() => periodStats(agg, Math.min(...b), Math.max(...b)), [agg, b]);
  const years = agg.years.map((y) => y.year);
  const regionName = (r: number) => catalog.index.regions[r];
  const largest = (s: PeriodStats) => (s.largest >= 0 ? `M${catalog.mag[s.largest].toFixed(1)}, ${new Date(catalog.secs[s.largest] * 1000).getUTCFullYear()}` : "–");
  const globeHref = (s: PeriodStats) => `/?t=${Math.min(s.to, last)}-12-31&span=${Math.round(s.years * 365.25)}`;

  const rows: [string, React.ReactNode, React.ReactNode, string][] = [
    ["M4.5+ per year", fmt(sa.perYear), fmt(sb.perYear), pct(sa.perYear, sb.perYear)],
    ["M6+ per year", fmt(sa.m6PerYear, 1), fmt(sb.m6PerYear, 1), pct(sa.m6PerYear, sb.m6PerYear)],
    ["M7+ per year", fmt(sa.m7PerYear, 1), fmt(sb.m7PerYear, 1), pct(sa.m7PerYear, sb.m7PerYear)],
    ["Energy per year (J, estimate)", sci(sa.energy / sa.years), sci(sb.energy / sb.years), pct(sa.energy / sa.years, sb.energy / sb.years)],
    ["Mean depth", `${fmt(sa.meanDepth)} km`, `${fmt(sb.meanDepth)} km`, pct(sa.meanDepth, sb.meanDepth)],
    ["Largest", largest(sa), largest(sb), ""],
  ];

  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-1 text-lg font-medium text-white">Compare two periods</h2>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-silver">
        Rates are per year, so periods of different lengths compare fairly. The current year counts as the fraction already elapsed. Short periods swing widely: one great earthquake can change the energy figure a hundredfold.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead>
            <tr className="border-b border-line align-bottom">
              <th className="py-2 pr-4 font-normal text-dim">Years {first}–{last}</th>
              <th className="py-2 pr-4 font-normal">
                <span className="mb-1.5 block text-[11px] text-dim">Period A</span>
                <Picker value={a} onChange={setA} name="Period A" years={years} />
              </th>
              <th className="py-2 pr-4 font-normal">
                <span className="mb-1.5 block text-[11px] text-dim">Period B</span>
                <Picker value={b} onChange={setB} name="Period B" years={years} />
              </th>
              <th className="py-2 font-normal text-dim">B vs A</th>
            </tr>
          </thead>
          <tbody className="num">
            {rows.map(([k, va, vb, d]) => (
              <tr key={k} className="border-b border-line/60">
                <td className="py-2 pr-4 text-silver">{k}</td>
                <td className="py-2 pr-4 text-white">{va}</td>
                <td className="py-2 pr-4 text-white">{vb}</td>
                <td className="py-2 text-silver">{d}</td>
              </tr>
            ))}
            <tr className="align-top">
              <td className="py-3 pr-4 text-silver">Most active regions</td>
              {[sa, sb].map((s, i) => (
                <td key={i} className="py-3 pr-4">
                  <ol className="space-y-0.5 text-xs">
                    {s.topRegions.map((r) => (
                      <li key={r.region} className="flex justify-between gap-3">
                        <span className="truncate text-white">{regionName(r.region)}</span>
                        <span className="text-dim">{fmt(r.share * 100)}%</span>
                      </li>
                    ))}
                  </ol>
                </td>
              ))}
              <td />
            </tr>
            <tr>
              <td />
              {[sa, sb].map((s, i) => (
                <td key={i} className="pb-2 pr-4">
                  <Link href={globeHref(s)} className="inline-flex items-center gap-1.5 text-xs text-cyan hover:underline">
                    <Globe2 size={12} /> Show on the globe
                  </Link>
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Analytics() {
  useRouteMode("archive", { fly: false });
  const { catalog, loadedYears } = useCatalog();
  useEffect(() => {
    const s = useStore.getState();
    useStore.setState({ span: null, head: s.now });
    s.flyTo(5, 150, 5.2, 1.4);
  }, []);
  // loadedYears re-aggregates as years stream in.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const agg = useMemo(() => (catalog ? aggregate(catalog) : null), [catalog, loadedYears]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed inset-x-0 bottom-14 top-16 overflow-y-auto scroll-thin md:inset-x-4 md:bottom-4 md:top-20"
    >
      <div className="panel min-h-full bg-obsidian/90 px-6 pb-10 pt-8 md:px-10">
        <div className="mx-auto max-w-6xl">
          <h1 className="wide text-3xl font-semibold leading-none text-white md:text-4xl">Analytics</h1>
          <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-silver">
            Fifty years of the USGS catalogue in numbers: how often earthquakes happen, how much energy they release, how deep they are, and how one period compares with another. These figures use USGS M4.5+ events only, not the smaller Indian-region events from the ISC.
          </p>
          {!agg ? (
            <p className="mt-8 text-sm text-silver" role="status">
              Loading the catalogue…
            </p>
          ) : (
            <>
              {!agg.complete && (
                <p className="mt-6 border border-amber/50 bg-amber/10 px-3 py-2 text-xs text-white" role="status">
                  Still loading: {loadedYears} of {catalog!.years.length} years. Figures update as data arrives.
                </p>
              )}
              <div className="mt-6">
                <Trends agg={agg} />
                <Energy agg={agg} catalog={catalog!} />
                <Depths agg={agg} />
                <Compare agg={agg} catalog={catalog!} />
              </div>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}
