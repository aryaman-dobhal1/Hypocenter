"use client";

import { useState } from "react";
import { ArrowDownToLine, ChevronDown, Crosshair, Route, RotateCcw, X } from "lucide-react";
import { TourList } from "@/components/stories/story-player";
import { HEAT_STOPS } from "@/lib/heat-grid";
import { useStore, type ColorMode, type Lighting, type MarkerStyle } from "@/state/store";
import { useCatalog } from "@/components/shell/experience";
import { Button, SectionTitle, Segmented, Toggle } from "@/components/ui/controls";
import { SECTION_PRESETS, WHY_DEPTH } from "@/lib/sections";
import { BOUNDARY_STYLE } from "@/components/globe/plates";
import { HOME } from "@/components/globe/camera-rig";
import { SearchBox } from "./search";
import { OnThisDay } from "./on-this-day";
import { Discover } from "./discover";
import { DetectiveCases } from "@/components/detective/detective";
import { cn } from "@/lib/cn";
import { sound } from "@/lib/sound";

const DEPTHS = [
  { id: "all", label: "All", min: -10, max: 1000 },
  { id: "shallow", label: "0–70", min: -10, max: 70 },
  { id: "mid", label: "70–300", min: 70, max: 300 },
  { id: "deep", label: "300+", min: 300, max: 1000 },
] as const;

const fill = (v: number, min: number, max: number) => ({ "--fill": `${((v - min) / (max - min)) * 100}%` }) as React.CSSProperties;

/** Panel heading: what the time machine holds, and how much of it has arrived. */
function Header() {
  const { catalog } = useCatalog();
  const loaded = useStore((s) => s.loaded);
  const done = loaded.totalYears > 0 && loaded.years >= loaded.totalYears;
  const pct = loaded.totalYears ? (loaded.years / loaded.totalYears) * 100 : 0;
  return (
    <div>
      <p className="flex items-center gap-2.5 text-[10px] text-silver">
        <span className="h-2 w-2 rotate-45 border border-cyan" aria-hidden="true" />
        <span className="font-semibold text-cyan">Time machine</span>
        <span className="h-px flex-1 bg-gradient-to-r from-cyan/40 to-transparent" aria-hidden="true" />
        <span>USGS · ISC</span>
      </p>
      <h1 className="mt-3 text-xl font-medium tracking-tight text-white">Fifty years of earthquakes</h1>
      <p className="num mt-1 text-xs text-silver">
        {catalog ? `${catalog.total.toLocaleString("en-US")} events, ${catalog.index.firstYear} to today` : "Loading the catalogue…"}
      </p>
      {!done && (
        <span className="mt-2 block h-[2px] overflow-hidden bg-white/[0.06]" role="progressbar" aria-label="Catalogue loading" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <span className="block h-full bg-cyan transition-[width] duration-500" style={{ width: `${Math.max(3, pct)}%` }} />
        </span>
      )}
    </div>
  );
}

function Filters() {
  const f = useStore((s) => s.filter);
  const setFilter = useStore((s) => s.setFilter);
  const { catalog } = useCatalog();
  const depthId = DEPTHS.find((d) => d.min === f.minDepth && d.max === f.maxDepth)?.id ?? "custom";
  return (
    <div>
      <SectionTitle aside={<span className="num text-xs text-dim">M{f.minMag.toFixed(1)} to {f.maxMag >= 10 ? "max" : f.maxMag.toFixed(1)}</span>}>Magnitude</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[11px] text-dim">
          Minimum
          <input type="range" className="slider w-full" style={fill(Math.max(2, f.minMag), 2, 8)} min={2} max={8} step={0.1} value={Math.max(2, f.minMag)} onChange={(e) => setFilter({ minMag: Number(e.target.value) })} aria-label="Minimum magnitude" aria-valuetext={`M${Math.max(2, f.minMag).toFixed(1)}`} />
        </label>
        <label className="text-[11px] text-dim">
          Maximum
          <input type="range" className="slider w-full" style={fill(f.maxMag, 5, 10)} min={5} max={10} step={0.1} value={f.maxMag} onChange={(e) => setFilter({ maxMag: Number(e.target.value) })} aria-label="Maximum magnitude" aria-valuetext={f.maxMag >= 10 ? "No maximum" : `M${f.maxMag.toFixed(1)}`} />
        </label>
      </div>

      <div className="mt-4">
        <SectionTitle aside={depthId === "custom" && <span className="num text-xs text-dim">{f.minDepth}–{f.maxDepth} km</span>}>Depth (km)</SectionTitle>
        <Segmented
          label="Depth range"
          value={depthId}
          onChange={(v) => {
            const d = DEPTHS.find((x) => x.id === v);
            if (d) setFilter({ minDepth: d.min, maxDepth: d.max });
          }}
          options={[...DEPTHS.map((d) => ({ value: d.id as string, label: d.label })), ...(depthId === "custom" ? [{ value: "custom", label: "Custom" }] : [])]}
        />
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-[11px] text-dim">
            From <span className="num">{Math.max(0, f.minDepth)} km</span>
            <input type="range" className="slider w-full" style={fill(Math.max(0, f.minDepth), 0, 700)} min={0} max={700} step={10} value={Math.max(0, f.minDepth)} onChange={(e) => setFilter({ minDepth: Number(e.target.value) === 0 ? -10 : Number(e.target.value) })} aria-label="Minimum depth" aria-valuetext={`${Math.max(0, f.minDepth)} km`} />
          </label>
          <label className="text-[11px] text-dim">
            To <span className="num">{f.maxDepth >= 1000 ? "700+" : f.maxDepth} km</span>
            <input type="range" className="slider w-full" style={fill(Math.min(710, f.maxDepth), 10, 710)} min={10} max={710} step={10} value={Math.min(710, f.maxDepth)} onChange={(e) => setFilter({ maxDepth: Number(e.target.value) >= 710 ? 1000 : Number(e.target.value) })} aria-label="Maximum depth" aria-valuetext={f.maxDepth >= 1000 ? "No maximum" : `${f.maxDepth} km`} />
          </label>
        </div>
      </div>

      {f.region !== null && catalog && (
        <div className="mt-4 flex items-center justify-between border border-cyan/40 bg-cyan/5 px-3 py-2">
          <span className="text-xs text-white">Region: {catalog.index.regions[f.region]}</span>
          <button type="button" aria-label="Clear region filter" onClick={() => setFilter({ region: null })} className="text-silver hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function ViewControls() {
  const colorMode = useStore((s) => s.colorMode);
  const markerStyle = useStore((s) => s.markerStyle);
  const lighting = useStore((s) => s.lighting);
  const layers = useStore((s) => s.layers);
  const set = useStore((s) => s.set);
  const toggleLayer = useStore((s) => s.toggleLayer);
  const isc = useStore((s) => s.filter.isc);
  const setFilter = useStore((s) => s.setFilter);
  return (
    <div className="space-y-4">
      <div>
        <SectionTitle>Colour by</SectionTitle>
        <Segmented<ColorMode>
          label="Colour events by"
          value={colorMode}
          onChange={(v) => set({ colorMode: v })}
          options={[
            { value: "magnitude", label: "Magnitude" },
            { value: "depth", label: "Depth" },
            { value: "age", label: "Age" },
          ]}
        />
      </div>
      <div>
        <SectionTitle>Draw events as</SectionTitle>
        <Segmented<MarkerStyle>
          label="Draw events as"
          value={markerStyle}
          onChange={(v) => set({ markerStyle: v })}
          options={[
            { value: "points", label: "Points", title: "Size grows with magnitude" },
            { value: "energy", label: "Energy", title: "Size follows the energy each earthquake released" },
            { value: "density", label: "Density", title: "A glow showing where earthquakes cluster" },
            { value: "heat", label: "Heat", title: "Radiated energy per half-degree cell" },
          ]}
        />
        {markerStyle !== "points" && (
          <p className="mt-2 text-[11px] leading-relaxed text-dim">
            {markerStyle === "energy"
              ? "Disc diameter grows tenfold for every two magnitude units (area ∝ energy^⅔, from log E = 1.5·M + 4.8). The largest earthquakes swamp everything else, as they do in the energy budget."
              : markerStyle === "density"
                ? "Every event adds a faint glow; brightness shows how many earthquakes overlap there, not how strong they were."
                : "Estimated radiated energy (log E = 1.5·M + 4.8) summed over each half-degree cell in the window, shown as the magnitude of one earthquake releasing the same total. A fainter halo (half a magnitude unit lower) marks the area around active cells."}
          </p>
        )}
        {markerStyle === "heat" && <HeatLegend />}
      </div>
      <div>
        <SectionTitle>Lighting</SectionTitle>
        <Segmented<Lighting>
          label="Lighting"
          value={lighting}
          onChange={(v) => set({ lighting: v })}
          options={[
            { value: "cinematic", label: "Studio", title: "Lit from the upper left, follows the camera" },
            { value: "night", label: "Night Earth", title: "City lights, Sun behind the planet" },
            { value: "real", label: "Real sun", title: "Sun position at the playhead's date and time (approximate)" },
          ]}
        />
      </div>
      <div className="space-y-2.5">
        <SectionTitle>Layers</SectionTitle>
        <Toggle label="India: all magnitudes" description="ISC Bulletin for the Indian region, down to about M2.5" checked={isc} onChange={() => setFilter({ isc: !isc })} />
        <Toggle label="Tectonic plates" description="PB2002 boundaries; click a plate for details" checked={layers.plates} onChange={() => toggleLayer("plates")} />
        <Toggle label="Plate motion" description="PB2002 relative velocities as arrows; flowing dashes show direction" checked={layers.motion} onChange={() => toggleLayer("motion")} />
        <Toggle label="Major-event pillars" description="M6+ as columns, height by magnitude" checked={layers.pillars} onChange={() => toggleLayer("pillars")} />
        <Toggle label="Clouds" checked={layers.clouds} onChange={() => toggleLayer("clouds")} />
      </div>
    </div>
  );
}

function SectionControls() {
  const section = useStore((s) => s.section);
  const placing = useStore((s) => s.placingSection);
  const set = useStore((s) => s.set);
  const preset = SECTION_PRESETS.find((p) => section && p.lat === section.lat && p.lon === section.lon);
  if (!section) {
    return (
      <div>
        <Button
          variant="outline"
          className="w-full py-3 text-[13px] font-semibold"
          onClick={() => {
            const p = SECTION_PRESETS[0];
            sound.whoosh();
            set({ section: { lat: p.lat, lon: p.lon, azimuth: p.azimuth, halfWidthKm: p.halfWidthKm, label: p.label }, selected: null });
          }}
        >
          <ArrowDownToLine size={14} /> Descend into the Earth
        </Button>
        <p className="mt-2 text-xs leading-relaxed text-dim">Slice the planet along a profile and see each earthquake at its true depth.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {SECTION_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              set({ section: { lat: p.lat, lon: p.lon, azimuth: p.azimuth, halfWidthKm: p.halfWidthKm, label: p.label } });
              sound.whoosh(1);
            }}
            className={cn("border px-2 py-1 text-xs transition-colors", preset?.id === p.id ? "border-cyan bg-cyan/15 text-cyan" : "border-line text-silver hover:border-line-strong hover:text-white")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-silver">{preset?.text ?? "A profile through the point you chose. Rotate it to cut across the trend of the earthquakes."}</p>
      <label className="block text-[11px] text-dim">
        Profile direction <span className="num text-silver">{Math.round(section.azimuth)}°</span>
        <input type="range" className="slider w-full" min={0} max={359} value={section.azimuth} onChange={(e) => set({ section: { ...section, azimuth: Number(e.target.value) } })} aria-label="Profile direction" aria-valuetext={`${Math.round(section.azimuth)} degrees from north`} />
      </label>
      <label className="block text-[11px] text-dim">
        Slice thickness <span className="num text-silver">±{section.halfWidthKm} km</span>
        <input type="range" className="slider w-full" min={25} max={600} step={25} value={section.halfWidthKm} onChange={(e) => set({ section: { ...section, halfWidthKm: Number(e.target.value) } })} aria-label="Slice thickness" aria-valuetext={`plus or minus ${section.halfWidthKm} km`} />
      </label>
      <div className="flex gap-2">
        <Button variant={placing ? "primary" : "outline"} className="flex-1 text-xs" onClick={() => set({ placingSection: !placing })}>
          <Crosshair size={13} /> {placing ? "Click the globe" : "Place on globe"}
        </Button>
        <Button
          variant="ghost"
          className="text-xs"
          onClick={() => {
            set({ section: null, placingSection: false });
            sound.whoosh(1);
          }}
        >
          Return to surface
        </Button>
      </div>
      <p className="border-l border-orange/60 pl-3 text-xs leading-relaxed text-silver">{WHY_DEPTH}</p>
    </div>
  );
}

function HeatLegend() {
  const css = HEAT_STOPS.map(([, [r, g, b]], i) => `rgb(${r} ${g} ${b}) ${(i / (HEAT_STOPS.length - 1)) * 100}%`).join(",");
  return (
    <div className="mt-2" aria-label="Heat colour scale: equivalent magnitude per cell from 4.5 to 8.5 and above">
      <div className="h-1.5 w-full" style={{ background: `linear-gradient(to right, ${css})` }} />
      <div className="num mt-1 flex justify-between text-[10px] text-dim">
        {HEAT_STOPS.map(([m], i) => (
          <span key={m}>{i === HEAT_STOPS.length - 1 ? `M${m}+` : `M${m}`}</span>
        ))}
      </div>
    </div>
  );
}

export function Legend() {
  const colorMode = useStore((s) => s.colorMode);
  const plates = useStore((s) => s.layers.plates);
  const motion = useStore((s) => s.layers.motion);
  const palette = useStore((s) => s.palette);
  const cb = palette === "colorblind";
  const stops =
    colorMode === "magnitude"
      ? cb
        ? ["#26508c", "#8c8f85", "#ffe640"]
        : ["#8ca6c7", "#00d9ff", "#ff6b35", "#ff304f"]
      : colorMode === "depth"
        ? cb
          ? ["#ffe640", "#8c8f85", "#26509a"]
          : ["#ffc766", "#ff8c40", "#00d9ff", "#8c73ff"]
        : ["#d9f7ff", "#1f4091"];
  const labels = colorMode === "magnitude" ? ["4.5", "5.5", "6.8", "7.6+"] : colorMode === "depth" ? ["0 km", "70", "300", "600+"] : ["Recent", "Oldest in window"];
  return (
    <div>
      <SectionTitle>Legend</SectionTitle>
      <div className="h-1.5 w-full" style={{ background: `linear-gradient(to right, ${stops.join(",")})` }} />
      <div className="num mt-1 flex justify-between text-[10px] text-dim">
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <div className="mt-3 flex items-end gap-3 text-[10px] text-dim">
        {[4.5, 5.5, 6.5, 7.5].map((m) => (
          <span key={m} className="flex flex-col items-center gap-1">
            <span className="rounded-full bg-silver" style={{ width: 2 + (m - 4.5) * 3, height: 2 + (m - 4.5) * 3 }} />M{m}
          </span>
        ))}
        <span className="ml-1">Size grows with magnitude, so colour is never the only cue.</span>
      </div>
      {plates && (
        <ul className="mt-3 space-y-1.5">
          {Object.values(BOUNDARY_STYLE).map((b) => (
            <li key={b.label} className="flex items-center gap-2 text-xs text-silver">
              <svg width="28" height="6" aria-hidden="true">
                <line x1="0" y1="3" x2="28" y2="3" stroke={b.color} strokeWidth={b.width} strokeDasharray={b.dash ? (b.pattern === "dotted" ? "1.5 3" : "6 4") : undefined} />
              </svg>
              {b.label}
              <span className="text-dim">({b.pattern})</span>
            </li>
          ))}
        </ul>
      )}
      {motion && (
        <p className="mt-3 flex gap-2 text-[11px] leading-relaxed text-silver">
          <svg width="28" height="10" viewBox="0 0 28 10" className="mt-0.5 shrink-0" aria-hidden="true">
            <path d="M1 5h11M12 5l-4-3M12 5l-4 3M27 5H16M16 5l4-3M16 5l4 3" stroke="#ffd2b8" strokeWidth="1.4" fill="none" />
          </svg>
          <span>
            Plate motion: arrow pairs show how the two plates move relative to each other across a boundary (PB2002), each side at half the relative speed. Longer arrows are faster: 10 km of arrow per mm a year. Pairs meet at subduction zones, part at ridges and slide past at transforms.
          </span>
        </p>
      )}
    </div>
  );
}

function Tours() {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white hover:bg-white/5">
        <span className="flex items-center gap-2">
          <Route size={14} className="text-cyan" /> Guided tours
        </span>
        <ChevronDown size={14} className={cn("text-silver transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-line p-1">
          <TourList />
        </div>
      )}
    </div>
  );
}

export function LeftPanel() {
  const set = useStore((s) => s.set);
  const flyTo = useStore((s) => s.flyTo);
  return (
    <aside aria-label="Explore controls" className="panel pointer-events-auto flex max-h-full w-[19rem] flex-col">
      <div className="space-y-5 overflow-y-auto scroll-thin p-4">
        <Header />
        <SearchBox />
        <Tours />
        <OnThisDay />
        <Discover />
        <DetectiveCases />
        <Filters />
        <div className="border-t border-line pt-4">
          <ViewControls />
        </div>
        <div className="border-t border-line pt-4">
          <SectionTitle>Beneath the surface</SectionTitle>
          <SectionControls />
        </div>
        <div className="border-t border-line pt-4">
          <Legend />
        </div>
        <Button
          variant="ghost"
          className="w-full text-xs"
          onClick={() => {
            set({ section: null, focus: null, selected: null, plate: null });
            useStore.getState().setFilter({ region: null });
            flyTo(HOME.lat, HOME.lon, HOME.distance, 1.2);
          }}
        >
          <RotateCcw size={13} /> Reset view
        </Button>
      </div>
    </aside>
  );
}
