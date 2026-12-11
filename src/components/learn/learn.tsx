"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useStore } from "@/state/store";
import { useRouteMode } from "@/components/shell/use-route-mode";
import { useCatalog } from "@/components/shell/experience";
import { cameraRef } from "@/components/globe/camera-rig";
import { magColor } from "@/components/archive/aftershock-chart";
import { FLAG_ISC } from "@/lib/catalog/format";
import { amplitudeRatio, energyRatio } from "@/lib/seismo";
import { Quiz } from "./quiz";

const fmt = (n: number) => n.toLocaleString("en-US");
const OFFSET = -0.5;

/** Ratio as words when it's large: "31.6", "1,000", "1.0 million", "31.6 billion". */
function ratioText(r: number) {
  if (r < 10) return r.toFixed(1);
  if (r < 1e6) return fmt(Math.round(r));
  const units: [number, string][] = [
    [1e12, "trillion"],
    [1e9, "billion"],
    [1e6, "million"],
  ];
  const [v, name] = units.find(([v]) => r >= v)!;
  return `${(r / v).toFixed(1)} ${name}`;
}

function Topic({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-8">
      <h2 className="display mb-3 text-[1.7rem] leading-tight text-white">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-silver [&_strong]:font-medium [&_strong]:text-white">{children}</div>
    </section>
  );
}

function MagnitudeComparator() {
  const [a, setA] = useState(8);
  const [b, setB] = useState(6);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  const e = energyRatio(hi, lo);
  const amp = amplitudeRatio(hi, lo);
  return (
    <div className="mt-5 border border-line p-5">
      <div className="grid grid-cols-2 gap-6">
        {(
          [
            ["First earthquake", a, setA],
            ["Second earthquake", b, setB],
          ] as const
        ).map(([label, v, set]) => (
          <label key={label} className="block text-[11px] text-dim">
            {label}
            <span className="num display block text-[2.1rem] font-medium" style={{ color: magColor(v) }}>
              M{v.toFixed(1)}
            </span>
            <input type="range" className="slider mt-2 w-full" min={3} max={9.5} step={0.1} value={v} onChange={(ev) => set(Number(ev.target.value))} aria-label={`${label} magnitude`} aria-valuetext={`M${v.toFixed(1)}`} />
          </label>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-6 border-t border-line pt-4" aria-live="polite">
        <p>
          <span className="block text-[11px] text-dim">Energy released</span>
          <span className="num block text-2xl text-white">{hi === lo ? "Equal" : `${ratioText(e)}×`}</span>
          {hi !== lo && (
            <span className="block text-[11px] text-dim">
              It takes {ratioText(e)} M{lo.toFixed(1)} earthquakes to release the energy of one M{hi.toFixed(1)}.
            </span>
          )}
        </p>
        <p>
          <span className="block text-[11px] text-dim">Shaking on a seismogram</span>
          <span className="num block text-2xl text-white">{hi === lo ? "Equal" : `${ratioText(amp)}×`}</span>
          <span className="block text-[11px] text-dim">Wave amplitude at the same distance: ten times per magnitude unit.</span>
        </p>
      </div>
    </div>
  );
}

const BINS = [4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

function GutenbergRichter() {
  const { catalog, loadedYears } = useCatalog();
  const counts = useMemo(() => {
    if (!catalog) return null;
    const c = new Array<number>(BINS.length).fill(0);
    for (const y of catalog.years) {
      if (!y.loaded) continue;
      for (let i = y.start; i < y.start + y.count; i++) {
        if (catalog.flags[i] & FLAG_ISC) continue;
        const m = catalog.mag[i];
        if (m < 4.5) continue;
        c[Math.min(BINS.length - 1, Math.floor((m - 4.5) / 0.5))]++;
      }
    }
    return c;
    // loadedYears re-runs this as years stream in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, loadedYears]);
  if (!counts) return <p className="text-xs text-dim">Loading the catalogue…</p>;
  const max = Math.log10(Math.max(...counts, 10));
  const complete = catalog?.ready;
  return (
    <figure className="mt-5">
      <ul className="space-y-1.5">
        {BINS.map((m, i) => (
          <li key={m} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-3 text-xs">
            <span className="num text-silver">{i === BINS.length - 1 ? "M9 and up" : `M${m.toFixed(1)}–${(m + 0.5).toFixed(1)}`}</span>
            <span className="h-2.5 bg-white/[0.04]">
              <span className="block h-full" style={{ width: `${counts[i] ? (Math.log10(counts[i] + 1) / max) * 100 : 0}%`, background: magColor(m + 0.25) }} />
            </span>
            <span className="num text-right text-white">{fmt(counts[i])}</span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-[11px] leading-relaxed text-dim">
        USGS M4.5+ earthquakes in Hypocenter’s catalogue, 1975 to today{complete ? "" : " (still loading, so counts are rising)"}. Bar lengths use a logarithmic scale, so equal steps mean roughly tenfold drops.
      </figcaption>
    </figure>
  );
}

const TOPICS: [string, string][] = [
  ["what", "What is an earthquake?"],
  ["magnitude", "Magnitude"],
  ["frequency", "Big ones are rare"],
  ["intensity", "Magnitude is not shaking"],
  ["depth", "How deep do earthquakes go?"],
  ["plates", "Where earthquakes happen"],
  ["aftershocks", "Aftershocks"],
  ["prediction", "Can earthquakes be predicted?"],
  ["safety", "When the ground shakes"],
  ["quiz", "Test yourself"],
];

export function Learn() {
  useRouteMode("archive", { fly: false });
  useEffect(() => {
    const s = useStore.getState();
    useStore.setState({ span: null, head: s.now });
    s.flyTo(10, 140, 3.4, 1.4);
    void cameraRef.current?.setFocalOffset(window.innerWidth >= 1024 ? OFFSET : 0, 0, 0, true);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed bottom-14 left-0 top-16 w-full overflow-y-auto scroll-thin bg-obsidian/90 md:bottom-4 md:left-4 md:top-20 md:w-[38rem] md:bg-transparent"
    >
      <article className="panel min-h-full bg-obsidian/85 px-6 pb-10 pt-8 md:px-10">
        <h1 className="display text-[2.6rem] leading-none text-white md:text-[3.25rem]">Learn</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-silver">The ideas you need to read the globe: what magnitude measures, why some earthquakes are 600 km deep, and what happens after a big one.</p>
        <nav aria-label="Topics" className="mt-6">
          <ol className="grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
            {TOPICS.map(([id, t], i) => (
              <li key={id}>
                <a href={`#${id}`} className="flex gap-2 py-0.5 text-silver hover:text-cyan">
                  <span className="num w-4 text-dim">{i + 1}</span> {t}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-6">
          <Topic id="what" title="What is an earthquake?">
            <p>
              The plates that make up Earth’s outer shell move a few centimetres a year, but where they meet they lock together. Strain builds in the rock for decades or centuries until a fault <strong>slips suddenly</strong>, releasing that stored energy as seismic waves. This is the elastic rebound theory, proposed by Harry Fielding Reid after the 1906 San Francisco earthquake.
            </p>
            <p>
              The <strong>hypocentre</strong> is the point underground where the rupture starts; the <strong>epicentre</strong> is the point on the surface directly above it. A large rupture can then run for hundreds of kilometres along the fault.
            </p>
          </Topic>

          <Topic id="magnitude" title="Magnitude">
            <p>
              Magnitude measures the size of the earthquake at its source. Seismologists now use <strong>moment magnitude (Mw)</strong>, defined by Hanks and Kanamori in 1979, which is calculated from the seismic moment: the rigidity of the rock × the area of fault that slipped × the average slip.
            </p>
            <p>
              The scale is logarithmic. Each whole step means about <strong>32 times more energy</strong> and ten times larger waves on a seismogram. Two steps is a thousand times the energy. Try it:
            </p>
            <MagnitudeComparator />
          </Topic>

          <Topic id="frequency" title="Big ones are rare">
            <p>
              For every earthquake of a given size there are about ten that are one magnitude smaller. This pattern, the <strong>Gutenberg–Richter law</strong>, holds from tiny tremors to great earthquakes. Here it is in the real data on the globe:
            </p>
            <GutenbergRichter />
          </Topic>

          <Topic id="intensity" title="Magnitude is not shaking">
            <p>
              One earthquake has one magnitude, but the shaking it causes varies from place to place. <strong>Intensity</strong> describes the shaking and its effects at a particular location, usually on the Modified Mercalli scale from I (not felt) to XII (total destruction).
            </p>
            <p>Intensity depends on distance from the rupture, depth, the local ground (soft sediments amplify shaking) and how buildings are built. That is why a moderate shallow earthquake under a city can be deadlier than a far larger one offshore.</p>
          </Topic>

          <Topic id="depth" title="How deep do earthquakes go?">
            <p>
              USGS groups earthquakes as <strong>shallow</strong> (0–70 km), <strong>intermediate</strong> (70–300 km) and <strong>deep</strong> (300–700 km). Most are shallow, in the brittle crust. Below that, rock is normally too hot to break.
            </p>
            <p>
              The exceptions are subduction zones, where cold ocean plate sinks into the mantle. Earthquakes continue inside the sinking slab, tracing it down as a dipping band called a Wadati–Benioff zone, to about 700 km.{" "}
              <Link href="/?section=38.50,141.50,285" className="text-cyan hover:underline">
                See it in a cross-section beneath Japan
              </Link>
              .
            </p>
          </Topic>

          <Topic id="plates" title="Where earthquakes happen">
            <p>Most earthquakes outline plate boundaries:</p>
            <ul className="list-none space-y-2 pl-0">
              <li>
                <strong>Convergent boundaries</strong>, where plates collide or one sinks under another, host the largest earthquakes. Every M9 on record was a subduction megathrust.
              </li>
              <li>
                <strong>Transform boundaries</strong>, where plates slide past each other, such as the San Andreas Fault or the North Anatolian Fault, produce shallow strike-slip earthquakes.
              </li>
              <li>
                <strong>Divergent boundaries</strong>, the mid-ocean ridges where plates pull apart, produce frequent but generally smaller events.
              </li>
            </ul>
            <p>
              Earthquakes also happen inside plates, far from any boundary. They are rarer but can be devastating, like Latur in 1993 and Bhuj in 2001 in India.{" "}
              <Link href="/archive" className="text-cyan hover:underline">
                Read the investigations
              </Link>
              .
            </p>
          </Topic>

          <Topic id="aftershocks" title="Aftershocks">
            <p>
              A large earthquake changes the stress on the surrounding faults, and many of them fail in the days and years that follow. The rate of aftershocks falls roughly in proportion to 1/time, the <strong>Omori–Utsu law</strong>: ten days after the mainshock, aftershocks arrive at about a tenth of the rate they did after one day.
            </p>
            <p>
              The largest aftershock is typically about 1.2 magnitude units smaller than the mainshock, a pattern known as <strong>Båth’s law</strong>. The M9.1 Tōhoku earthquake of 2011 fits it exactly: its largest aftershock was an M7.9, half an hour later.
            </p>
          </Topic>

          <Topic id="prediction" title="Can earthquakes be predicted?">
            <p>
              No. No one has ever predicted a major earthquake by its date, place and size, and USGS states that it does not expect to in the foreseeable future. What seismologists can do is <strong>forecast</strong> probabilities: how likely an earthquake of a given size is in a region over years or decades.
            </p>
            <p>
              <strong>Early warning</strong> systems such as ShakeAlert on the US West Coast and Japan’s nationwide system detect an earthquake that has already begun and send alerts before the slower, more damaging waves arrive: seconds to tens of seconds of warning, enough to stop trains and take cover.
            </p>
          </Topic>

          <Topic id="safety" title="When the ground shakes">
            <p>
              <strong>Drop, cover and hold on.</strong> Get down on your hands and knees, cover your head and neck under a sturdy table if you can, and hold on until the shaking stops. Don’t run outside during shaking: falling debris near buildings is a major cause of injury.
            </p>
            <p>
              If you are on the coast and feel a strong or long earthquake, or see the sea suddenly draw back, <strong>move to high ground immediately</strong>. Don’t wait for an official warning: the first tsunami wave can arrive within minutes.
            </p>
            <p className="text-[11px] text-dim">Follow the guidance of your local emergency management agency; it knows your local hazards.</p>
          </Topic>

          <Topic id="quiz" title="Test yourself">
            <p>Eight questions on the ideas above, some comparing real earthquakes from the archive. Each new round mixes them differently.</p>
            <Quiz />
          </Topic>
        </div>

        <p className="border-t border-line pt-6 text-[11px] leading-relaxed text-dim">
          Sources: USGS Earthquake Hazards Program (Earthquake Facts, Earthquake Magnitude, Energy and Intensity, and Can you predict earthquakes?); Hanks &amp; Kanamori (1979); Båth (1965); Utsu (1961).{" "}
          <Link href="/about" className="text-cyan hover:underline">
            About the data
          </Link>
        </p>
      </article>
    </motion.div>
  );
}
