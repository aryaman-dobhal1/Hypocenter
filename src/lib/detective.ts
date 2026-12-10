// Earthquake Detective: investigation cases. Each step moves the globe and reveals evidence that is
// computed here from the catalogue (USGS M4.5+ since 1975) and PB2002; the conclusions are standard
// plate tectonics, checked against that evidence.
import { FLAG_FIXED_DEPTH, FLAG_ISC, FLAG_NOT_EARTHQUAKE } from "./catalog/format";
import { buildBoundaryIndex, nearestBoundaryExact, nearestBoundaryFast } from "./boundary-index";
import type { CatalogLike } from "./discovery";
import type { PlatesData } from "./plates";

export type Box = { minLat: number; maxLat: number; minLon: number; maxLon: number };
export type Bar = { label: string; value: number };
export type Evidence = { facts: { label: string; value: string }[]; bars?: { title: string; unit: string; items: Bar[] } };

export type StepView = {
  lat: number;
  lon: number;
  distance: number;
  colorMode?: "magnitude" | "depth";
  plates?: boolean;
  motion?: boolean;
  section?: string;
  minDepth?: number;
};

export type Step = { title: string; prompt: string; action: string; view: StepView; evidence: (c: CatalogLike, p: PlatesData) => Evidence };
export type Choice = { text: string; correct?: true; why: string };
export type Case = { id: string; title: string; question: string; steps: Step[]; conclusion: { question: string; choices: Choice[]; explanation: string } };

// ---- helpers over the catalogue -------------------------------------------------------------

const usable = (c: CatalogLike, i: number) => (c.flags[i] & (FLAG_ISC | FLAG_NOT_EARTHQUAKE)) === 0;

/** Boxes may cross the antimeridian: minLon > maxLon then means "from minLon east to maxLon". */
export function inBox(b: Box, lat: number, lon: number) {
  if (lat < b.minLat || lat > b.maxLat) return false;
  return b.minLon <= b.maxLon ? lon >= b.minLon && lon <= b.maxLon : lon >= b.minLon || lon <= b.maxLon;
}

export function eventsIn(c: CatalogLike, b: Box): number[] {
  const out: number[] = [];
  for (const y of c.years) {
    if (!y.loaded) continue;
    for (let i = y.start; i < y.start + y.count; i++) if (usable(c, i) && inBox(b, c.lat[i], c.lon[i])) out.push(i);
  }
  return out;
}

export function countAll(c: CatalogLike, test: (i: number) => boolean = () => true) {
  let n = 0;
  for (const y of c.years) if (y.loaded) for (let i = y.start; i < y.start + y.count; i++) if (usable(c, i) && test(i)) n++;
  return n;
}

export function median(xs: number[]) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function quantile(xs: number[], q: number) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
}

/** Median depth in longitude bands (edges in order of travel), for depth-versus-distance evidence. */
export function depthByLon(c: CatalogLike, idx: number[], edges: number[], norm = (lon: number) => lon): Bar[] {
  const bars: Bar[] = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    const lo = Math.min(edges[k], edges[k + 1]);
    const hi = Math.max(edges[k], edges[k + 1]);
    const depths = idx.filter((i) => (c.flags[i] & FLAG_FIXED_DEPTH) === 0 && norm(c.lon[i]) >= lo && norm(c.lon[i]) < hi).map((i) => c.depth[i]);
    const mid = (edges[k] + edges[k + 1]) / 2;
    bars.push({ label: lonLabel(mid), value: Math.round(median(depths)) });
  }
  return bars;
}

export function lonLabel(lon: number) {
  let l = lon;
  while (l < -180) l += 360;
  while (l > 180) l -= 360;
  return Math.abs(l) < 0.5 ? "180°" : `${Math.abs(Math.round(l))}°${l < 0 ? "W" : "E"}`;
}

const fmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-GB") : "no data");
const pct = (a: number, b: number) => `${b ? Math.round((100 * a) / b) : 0}%`;
const yearOf = (c: CatalogLike, i: number) => new Date(c.day[i] * 86_400_000).getUTCFullYear();

function strongest(c: CatalogLike, idx: number[]) {
  let best = -1;
  for (const i of idx) if (best < 0 || c.mag[i] > c.mag[best]) best = i;
  return best;
}

function boundaryVelocity(p: PlatesData, test: (pair: string, kind: string) => boolean) {
  const runs = p.boundaries.filter((b) => test(b.pair, b.kind));
  const km = runs.reduce((s, b) => s + b.lengthKm, 0);
  const mean = runs.reduce((s, b) => s + b.vel * b.lengthKm, 0) / Math.max(1, km);
  const max = runs.reduce((m, b) => Math.max(m, b.vel), 0);
  return { mean, max, km };
}

const has = (pair: string, a: string, b: string) => {
  const parts = pair.split(/[-\\/]/);
  return parts.includes(a) && parts.includes(b);
};

// ---- the cases ------------------------------------------------------------------------------

const ANDES: Box = { minLat: -45, maxLat: 5, minLon: -82, maxLon: -60 };
const ANDES_BAND: Box = { minLat: -30, maxLat: -15, minLon: -80, maxLon: -60 };
const TONGA: Box = { minLat: -32, maxLat: -12, minLon: 172, maxLon: -170 };
const TONGA_BAND: Box = { minLat: -24, maxLat: -16, minLon: 175, maxLon: -171 };
const HAWAII: Box = { minLat: 18.5, maxLat: 20.5, minLon: -156.5, maxLon: -154.5 };
const HAWAII_CHAIN: Box = { minLat: 20.6, maxLat: 30, minLon: -180, maxLon: -157 };
const HIMALAYA: Box = { minLat: 26, maxLat: 38, minLon: 75, maxLon: 98 };
const ATLANTIC: Box = { minLat: -55, maxLat: 62, minLon: -50, maxLon: 0 };

export const CASES: Case[] = [
  {
    id: "andes",
    title: "The western edge of South America",
    question: "Why do earthquakes crowd along the western edge of South America, and why are some of them so deep?",
    steps: [
      {
        title: "Where are they?",
        prompt: "Look at the whole catalogue along South America. Where do the earthquakes sit, and how strong do they get?",
        action: "Fly to South America",
        view: { lat: -20, lon: -68, distance: 2.6, colorMode: "magnitude" },
        evidence: (c) => {
          const idx = eventsIn(c, ANDES);
          const top = strongest(c, idx);
          return {
            facts: [
              { label: "M4.5+ events, 45°S to 5°N, west of 60°W", value: fmt(idx.length) },
              { label: "Share of the whole catalogue", value: pct(idx.length, countAll(c)) },
              { label: "Strongest", value: top >= 0 ? `M${c.mag[top].toFixed(1)} in ${yearOf(c, top)}` : "none" },
            ],
          };
        },
      },
      {
        title: "How deep are they?",
        prompt: "Colour by depth. Do the earthquakes stay at the same depth as you move inland from the coast?",
        action: "Colour by depth",
        view: { lat: -22, lon: -68, distance: 2.3, colorMode: "depth" },
        evidence: (c) => {
          const idx = eventsIn(c, ANDES_BAND);
          return {
            facts: [{ label: "Events between 30°S and 15°S with a measured depth", value: fmt(idx.filter((i) => (c.flags[i] & FLAG_FIXED_DEPTH) === 0).length) }],
            bars: { title: "Median depth, moving east from the coast (30°S to 15°S)", unit: "km", items: depthByLon(c, idx, [-76, -73, -70, -67, -64, -61]) },
          };
        },
      },
      {
        title: "Slice through it",
        prompt: "Open a cross-section across the Andes. What shape do the earthquakes make underground?",
        action: "Open the Andes cross-section",
        view: { lat: -22, lon: -68, distance: 2.4, colorMode: "depth", section: "andes" },
        evidence: (c) => {
          const idx = eventsIn(c, ANDES_BAND).filter((i) => (c.flags[i] & FLAG_FIXED_DEPTH) === 0);
          const deep = idx.reduce((b, i) => (b < 0 || c.depth[i] > c.depth[b] ? i : b), -1);
          return {
            facts: [
              { label: "Deepest in the band", value: deep >= 0 ? `${fmt(c.depth[deep])} km, at ${lonLabel(c.lon[deep])}` : "none" },
              { label: "Deeper than 300 km", value: fmt(idx.filter((i) => c.depth[i] >= 300).length) },
            ],
          };
        },
      },
      {
        title: "Check the plates",
        prompt: "Turn on plate boundaries and plate motion. Which way are the two plates moving relative to each other?",
        action: "Show plates and motion",
        view: { lat: -20, lon: -75, distance: 2.6, plates: true, motion: true },
        evidence: (_c, p) => {
          const v = boundaryVelocity(p, (pair, kind) => kind === "subduction" && has(pair, "NZ", "SA"));
          return {
            facts: [
              { label: "Boundary type (PB2002)", value: "Subduction zone: Nazca and South America plates" },
              { label: "Length of that boundary", value: `${fmt(v.km)} km` },
              { label: "Mean convergence rate", value: `${Math.round(v.mean)} mm a year` },
            ],
          };
        },
      },
    ],
    conclusion: {
      question: "What best explains the evidence?",
      choices: [
        { text: "The Nazca plate is sinking eastward beneath South America", correct: true, why: "The earthquakes deepen inland, trace a sloping band in cross-section, and sit on a converging subduction boundary." },
        { text: "South America is splitting apart along its coast", why: "Splitting would show diverging plate motion and shallow earthquakes; here the plates converge and the earthquakes go hundreds of kilometres deep." },
        { text: "The plates are sliding sideways past each other", why: "Sideways (transform) motion gives shallow earthquakes along a line, not a band that deepens inland." },
        { text: "They are mostly volcanic earthquakes under the Andes", why: "Volcanic earthquakes are shallow and small; these include great earthquakes and events far deeper than any magma chamber." },
      ],
      explanation:
        "The Nazca plate dives under South America. Earthquakes follow the top of the sinking slab, so they get deeper the farther inland you go: a sloping band called a Wadati–Benioff zone. Where the plates lock together near the coast, strain builds until it is released in great megathrust earthquakes.",
    },
  },
  {
    id: "tonga",
    title: "The deepest earthquakes on Earth",
    question: "Why do so many of the world's deepest earthquakes happen beneath Tonga and Fiji?",
    steps: [
      {
        title: "Find the deep ones",
        prompt: "Hide every earthquake shallower than 300 km. Where in the world are the deep ones?",
        action: "Show only events deeper than 300 km",
        view: { lat: -18, lon: -178, distance: 3.2, colorMode: "depth", minDepth: 300 },
        evidence: (c) => {
          const deep = (i: number) => c.depth[i] >= 300;
          const world = countAll(c, deep);
          const here = eventsIn(c, TONGA).filter(deep).length;
          return {
            facts: [
              { label: "Events deeper than 300 km, worldwide", value: fmt(world) },
              { label: "Of those, under Tonga and Fiji (32°S–12°S, 172°E–170°W)", value: `${fmt(here)} (${pct(here, world)})` },
            ],
          };
        },
      },
      {
        title: "Follow them west",
        prompt: "Open the Tonga cross-section. How does depth change as you move west from the Tonga Trench toward Fiji?",
        action: "Open the Tonga cross-section",
        view: { lat: -20, lon: -177, distance: 2.4, colorMode: "depth", section: "tonga", minDepth: -10 },
        evidence: (c) => {
          const idx = eventsIn(c, TONGA_BAND);
          const norm = (lon: number) => (lon < 0 ? lon : lon - 360);
          const deepest = idx.reduce((b, i) => (b < 0 || c.depth[i] > c.depth[b] ? i : b), -1);
          return {
            facts: [{ label: "Deepest in 24°S–16°S", value: deepest >= 0 ? `${fmt(c.depth[deepest])} km` : "none" }],
            bars: { title: "Median depth, moving west from the Tonga Trench to 180° (24°S to 16°S)", unit: "km", items: depthByLon(c, idx, [-172, -174, -176, -178, -180], norm) },
          };
        },
      },
      {
        title: "How fast is it going down?",
        prompt: "Turn on plate motion. Compare how fast the plates converge here with other subduction zones.",
        action: "Show plates and motion",
        view: { lat: -19, lon: -174, distance: 2.6, plates: true, motion: true, minDepth: -10 },
        evidence: (_c, p) => {
          const tonga = boundaryVelocity(p, (pair, kind) => kind === "subduction" && has(pair, "PA", "TO"));
          const all = p.boundaries.filter((b) => b.kind === "subduction").map((b) => b.vel);
          return {
            facts: [
              { label: "Pacific–Tonga convergence, fastest stretch (PB2002)", value: `${Math.round(tonga.max)} mm a year` },
              { label: "Median across all subduction boundaries", value: `${Math.round(median(all))} mm a year` },
            ],
          };
        },
      },
    ],
    conclusion: {
      question: "What best explains the evidence?",
      choices: [
        { text: "Old, cold Pacific plate sinks so fast that it stays cold and brittle at great depth", correct: true, why: "The deep earthquakes deepen westward away from the trench, and convergence here is among the fastest on Earth." },
        { text: "Earth's crust is thickest under Tonga", why: "Ocean crust there is thin. These earthquakes are hundreds of kilometres below any crust, inside the mantle." },
        { text: "The plates are pulling apart, letting earthquakes go deeper", why: "The motion arrows converge at the Tonga Trench. Pulling apart produces shallow earthquakes." },
        { text: "The Earth's core is closer to the surface there", why: "The core's depth (about 2,900 km) is nearly the same everywhere; these earthquakes stop by about 700 km." },
      ],
      explanation:
        "At the Tonga Trench the old, cold Pacific plate plunges into the mantle very fast. It does not have time to warm up, so its core stays cold enough to produce earthquakes down to nearly 700 km. How rock breaks at such pressures is still researched; leading explanations involve minerals in the cold slab changing structure suddenly.",
    },
  },
  {
    id: "hawaii",
    title: "Earthquakes in the middle of a plate",
    question: "Hawaii is thousands of kilometres from a plate boundary. Why does it have earthquakes?",
    steps: [
      {
        title: "How far is the nearest boundary?",
        prompt: "Turn on plate boundaries and look around Hawaii.",
        action: "Fly to Hawaii with plate boundaries",
        view: { lat: 19.6, lon: -156, distance: 2.6, plates: true, colorMode: "magnitude" },
        evidence: (c, p) => {
          const near = nearestBoundaryExact(p, 19.4, -155.3);
          const idx = eventsIn(c, HAWAII);
          const top = strongest(c, idx);
          return {
            facts: [
              { label: "Nearest plate boundary to Kīlauea", value: near ? `${fmt(near.km)} km` : "unknown" },
              { label: "M4.5+ events on and around the Big Island", value: fmt(idx.length) },
              { label: "Strongest", value: top >= 0 ? `M${c.mag[top].toFixed(1)} in ${yearOf(c, top)}` : "none" },
            ],
          };
        },
      },
      {
        title: "How deep?",
        prompt: "Colour by depth. Are these deep slab earthquakes like those under the Andes?",
        action: "Colour by depth",
        view: { lat: 19.5, lon: -155.5, distance: 1.9, colorMode: "depth" },
        evidence: (c) => {
          const idx = eventsIn(c, HAWAII);
          const z = idx.map((i) => c.depth[i]);
          return {
            facts: [
              { label: "Median depth", value: z.length ? `${fmt(median(z))} km` : "no data" },
              { label: "Shallower than 70 km", value: pct(z.filter((d) => d < 70).length, z.length) },
              { label: "Deepest", value: z.length ? `${fmt(Math.max(...z))} km` : "none" },
            ],
          };
        },
      },
      {
        title: "Follow the island chain",
        prompt: "The Hawaiian islands continue to the northwest as older, extinct volcanoes. Are they as active?",
        action: "Look along the chain",
        view: { lat: 23, lon: -165, distance: 2.8, colorMode: "magnitude" },
        evidence: (c) => {
          const chain = eventsIn(c, HAWAII_CHAIN).length;
          const big = eventsIn(c, HAWAII).length;
          return {
            facts: [
              { label: "M4.5+ events on and around the Big Island", value: fmt(big) },
              { label: "Along the older islands to the northwest (21°N–30°N, 180°–157°W)", value: fmt(chain) },
            ],
          };
        },
      },
    ],
    conclusion: {
      question: "What best explains the evidence?",
      choices: [
        { text: "A hotspot: magma rising through the middle of the Pacific plate", correct: true, why: "Activity is concentrated at the youngest, active volcano and fades along the older islands, far from any boundary." },
        { text: "A hidden plate boundary runs under Hawaii", why: "No boundary appears in PB2002 within thousands of kilometres, and there is no line of earthquakes extending away from Hawaii." },
        { text: "A subduction zone under the islands", why: "There is no trench, and the earthquakes are not deep slab events." },
        { text: "Aftershocks of earthquakes far away", why: "Aftershocks cluster around their main shock; Hawaii's earthquakes sit under its own active volcanoes." },
      ],
      explanation:
        "Hawaii sits over a hotspot, where hot mantle rises beneath the Pacific plate. Magma moving through the volcanoes, and the weight of the growing islands, cause earthquakes. As the plate drifts northwest, older islands move off the hotspot and go quiet: that is why activity fades along the chain.",
    },
  },
  {
    id: "atlantic",
    title: "The quiet line down the Atlantic",
    question: "A line of earthquakes runs down the middle of the Atlantic. Why are they never as big as those around the Pacific?",
    steps: [
      {
        title: "Find the line",
        prompt: "Turn on plate boundaries. Where do the Atlantic earthquakes sit?",
        action: "Fly to the Mid-Atlantic Ridge",
        view: { lat: 5, lon: -28, distance: 3.0, plates: true, colorMode: "magnitude" },
        evidence: (c, p) => {
          const ridge = atlanticRidgeEvents(c, p);
          return {
            facts: [
              { label: "M4.5+ events within 100 km of the Atlantic ridges", value: fmt(ridge.length) },
              { label: "Share with a depth fixed by the analyst (too shallow to resolve)", value: pct(ridge.filter((i) => c.flags[i] & FLAG_FIXED_DEPTH).length, ridge.length) },
            ],
          };
        },
      },
      {
        title: "How big do they get?",
        prompt: "Compare the strongest earthquake on the ridge with the strongest at a subduction zone.",
        action: "Show the strongest",
        view: { lat: 5, lon: -28, distance: 3.0, colorMode: "magnitude" },
        evidence: (c, p) => {
          const ridge = atlanticRidgeEvents(c, p);
          const top = strongest(c, ridge);
          const sub = subductionMax(c, p);
          return {
            facts: [
              { label: "Strongest within 100 km of the Atlantic ridges", value: top >= 0 ? `M${c.mag[top].toFixed(1)} in ${yearOf(c, top)}` : "none" },
              { label: "Strongest within 150 km of any subduction boundary", value: sub >= 0 ? `M${c.mag[sub].toFixed(1)} in ${yearOf(c, sub)}` : "none" },
              { label: "Ridge events of M6 or more", value: fmt(ridge.filter((i) => c.mag[i] >= 6).length) },
            ],
          };
        },
      },
      {
        title: "Which way do the plates move?",
        prompt: "Turn on plate motion along the ridge.",
        action: "Show plate motion",
        view: { lat: 0, lon: -20, distance: 2.6, plates: true, motion: true },
        evidence: (_c, p) => {
          const runs = p.boundaries.filter((b) => b.kind === "divergent" && atlanticRun(b.coords));
          const v = runs.map((b) => b.vel);
          return {
            facts: [
              { label: "Boundary type (PB2002)", value: "Spreading ridge" },
              { label: "Spreading rate along the Atlantic ridges", value: v.length ? `${Math.round(Math.min(...v))} to ${Math.round(Math.max(...v))} mm a year` : "unknown" },
            ],
          };
        },
      },
    ],
    conclusion: {
      question: "What best explains the evidence?",
      choices: [
        { text: "The plates pull apart there, and thin, hot new crust breaks in small, shallow earthquakes", correct: true, why: "The arrows diverge, depths are too shallow to resolve, and magnitudes stay far below subduction-zone giants." },
        { text: "Seawater dampens the earthquakes", why: "Magnitude is measured from seismic waves travelling through the Earth; the ocean above does not shrink it." },
        { text: "There are too few seismometers to measure them properly", why: "A large ridge earthquake would be recorded by seismometers worldwide; the global catalogue has caught every M6 and above throughout these fifty years." },
        { text: "The earthquakes are deep below the sea floor", why: "They are so shallow that analysts often cannot resolve their depth at all." },
      ],
      explanation:
        "At the Mid-Atlantic Ridge the plates move apart and new crust forms from rising magma. That crust is thin and hot, so only a thin layer is brittle enough to break, and faults there cannot slip over huge areas. Great earthquakes need the large, locked faults of subduction zones.",
    },
  },
  {
    id: "himalaya",
    title: "A belt across Asia",
    question: "Why are Himalayan earthquakes spread across a wide belt instead of a narrow line, and why do they stay shallow?",
    steps: [
      {
        title: "Map the belt",
        prompt: "Look at the earthquakes from the Himalaya north into Tibet. How wide is the zone?",
        action: "Fly to the Himalaya",
        view: { lat: 31, lon: 86, distance: 2.6, colorMode: "magnitude" },
        evidence: (c) => {
          const idx = eventsIn(c, HIMALAYA);
          const lat = idx.map((i) => c.lat[i]);
          const width = (quantile(lat, 0.95) - quantile(lat, 0.05)) * 111.19;
          return {
            facts: [
              { label: "M4.5+ events, 26°N–38°N, 75°E–98°E", value: fmt(idx.length) },
              { label: "North–south spread of the middle 90%", value: idx.length ? `about ${fmt(Math.round(width / 50) * 50)} km` : "no data" },
            ],
          };
        },
      },
      {
        title: "How deep?",
        prompt: "Colour by depth and compare with the Andes.",
        action: "Colour by depth",
        view: { lat: 31, lon: 86, distance: 2.6, colorMode: "depth" },
        evidence: (c) => {
          const him = eventsIn(c, HIMALAYA).filter((i) => (c.flags[i] & FLAG_FIXED_DEPTH) === 0);
          const and = eventsIn(c, ANDES_BAND).filter((i) => (c.flags[i] & FLAG_FIXED_DEPTH) === 0);
          return {
            facts: [
              { label: "Himalaya and Tibet: shallower than 70 km", value: pct(him.filter((i) => c.depth[i] < 70).length, him.length) },
              { label: "Central Andes: shallower than 70 km", value: pct(and.filter((i) => c.depth[i] < 70).length, and.length) },
            ],
          };
        },
      },
      {
        title: "Which way do the plates move?",
        prompt: "Turn on plate boundaries and motion.",
        action: "Show plates and motion",
        view: { lat: 29, lon: 84, distance: 2.6, plates: true, motion: true },
        evidence: (_c, p) => {
          const v = boundaryVelocity(p, (pair, kind) => kind === "convergent" && has(pair, "IN", "EU"));
          return {
            facts: [
              { label: "Boundary type (PB2002)", value: "Continental collision: India and Eurasia plates" },
              { label: "Mean convergence rate", value: `${Math.round(v.mean)} mm a year` },
            ],
          };
        },
      },
    ],
    conclusion: {
      question: "What best explains the evidence?",
      choices: [
        { text: "Two continents are colliding; neither sinks, so the crust crumples over a wide area", correct: true, why: "The plates converge, yet the earthquakes stay shallow and spread across a belt hundreds of kilometres wide." },
        { text: "India is sinking steeply into the mantle, like the Nazca plate", why: "Then the earthquakes would deepen to hundreds of kilometres, as in the Andes. Here nearly all are shallow." },
        { text: "A spreading ridge runs beneath Tibet", why: "The motion arrows converge; a ridge would show plates moving apart." },
        { text: "The weight of the mountains causes the earthquakes", why: "The mountains are a result of the collision, not its cause; the plates are still converging." },
      ],
      explanation:
        "India is pushing into Eurasia. Continental crust is too thick and buoyant to sink far, so instead it thickens, folds and faults across a broad region, raising the Himalaya and the Tibetan Plateau. The strain is shared by many faults, which spreads earthquakes over a wide, shallow belt.",
    },
  },
];

// ---- Atlantic helpers -------------------------------------------------------------------------

function atlanticRun(coords: number[]) {
  let lon = 0;
  let lat = 0;
  for (let i = 0; i < coords.length; i += 2) {
    lon += coords[i];
    lat += coords[i + 1];
  }
  const n = coords.length / 2;
  return inBox(ATLANTIC, lat / n, lon / n);
}

const ridgeCache = new WeakMap<CatalogLike, number[]>();
export function atlanticRidgeEvents(c: CatalogLike, p: PlatesData): number[] {
  const hit = ridgeCache.get(c);
  if (hit) return hit;
  const idx = buildBoundaryIndex({ ...p, boundaries: p.boundaries.filter((b) => b.kind === "divergent" && atlanticRun(b.coords)) });
  const out = eventsIn(c, ATLANTIC).filter((i) => {
    const near = nearestBoundaryFast(idx, c.lat[i], c.lon[i]);
    return !!near && near.km <= 100;
  });
  ridgeCache.set(c, out);
  return out;
}

function subductionMax(c: CatalogLike, p: PlatesData) {
  const idx = buildBoundaryIndex({ ...p, boundaries: p.boundaries.filter((b) => b.kind === "subduction") });
  let best = -1;
  for (const y of c.years) {
    if (!y.loaded) continue;
    for (let i = y.start; i < y.start + y.count; i++) {
      if (!usable(c, i) || c.mag[i] < 7.5 || (best >= 0 && c.mag[i] <= c.mag[best])) continue;
      const near = nearestBoundaryFast(idx, c.lat[i], c.lon[i]);
      if (near && near.km <= 150) best = i;
    }
  }
  return best;
}
