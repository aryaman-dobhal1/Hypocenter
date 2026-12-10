// Builds public/data/plates.json from Peter Bird's PB2002 model (GeoJSON conversion by Hugo Ahlenius,
// Open Data Commons Attribution License). Boundary class and relative velocity come from the
// PB2002 "steps" file; nothing here is estimated by us except plate area, which is computed from
// the polygon and labelled as such in the app.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const RAW = join(import.meta.dirname, "../../data/raw/plates");
const OUT = join(import.meta.dirname, "../../public/data/plates.json");

type Step = { properties: Record<string, string | number>; geometry: { coordinates: number[][] } };
const steps: Step[] = JSON.parse(await readFile(join(RAW, "PB2002_steps.json"), "utf8")).features;
const plates = JSON.parse(await readFile(join(RAW, "PB2002_plates.json"), "utf8")).features;

const KIND: Record<string, "divergent" | "convergent" | "transform" | "subduction"> = {
  OSR: "divergent",
  CRB: "divergent",
  OTF: "transform",
  CTF: "transform",
  OCB: "convergent",
  CCB: "convergent",
  SUB: "subduction",
};
const CLASS_NAME: Record<string, string> = {
  OSR: "Oceanic spreading ridge",
  CRB: "Continental rift",
  OTF: "Oceanic transform fault",
  CTF: "Continental transform fault",
  OCB: "Oceanic convergent boundary",
  CCB: "Continental convergent boundary",
  SUB: "Subduction zone",
};

const r2 = (x: number) => Math.round(x * 100) / 100;

// Merge consecutive steps of the same boundary and class into polylines.
type Run = { pair: string; cls: string; coords: number[]; vel: number[]; len: number };
const runs: Run[] = [];
let cur: Run | null = null;
let lastEnd: number[] | null = null;
for (const s of steps) {
  const p = s.properties;
  const pair = String(p.PLATEBOUND);
  const cls = String(p.STEPCLASS);
  const a = [Number(p.STARTLONG), Number(p.STARTLAT)];
  const b = [Number(p.FINALLONG), Number(p.FINALLAT)];
  const contiguous = cur && cur.pair === pair && cur.cls === cls && lastEnd && Math.abs(lastEnd[0] - a[0]) < 1e-3 && Math.abs(lastEnd[1] - a[1]) < 1e-3;
  if (!contiguous) {
    cur = { pair, cls, coords: [r2(a[0]), r2(a[1])], vel: [], len: 0 };
    runs.push(cur);
  }
  cur!.coords.push(r2(b[0]), r2(b[1]));
  cur!.vel.push(Number(p.VELOCITYLE));
  cur!.len += Number(p.STEPLENGTH);
  lastEnd = b;
}

const boundaries = runs.map((r) => ({
  pair: r.pair,
  cls: r.cls,
  kind: KIND[r.cls] ?? "convergent",
  coords: r.coords,
  // Mean relative plate velocity along this run, mm/yr (PB2002).
  vel: Math.round((r.vel.reduce((a, b) => a + b, 0) / r.vel.length) * 10) / 10,
  lengthKm: Math.round(r.len),
}));

// Spherical polygon area (km²) of a lon/lat ring.
function ringArea(ring: number[][]) {
  const R = 6371;
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [l1, p1] = ring[i];
    const [l2, p2] = ring[i + 1];
    let dl = l2 - l1;
    if (dl > 180) dl -= 360;
    if (dl < -180) dl += 360;
    sum += ((dl * Math.PI) / 180) * (2 + Math.sin((p1 * Math.PI) / 180) + Math.sin((p2 * Math.PI) / 180));
  }
  return Math.abs((sum * R * R) / 2);
}

// Neighbours, boundary composition and velocity range per plate, from the steps.
type Agg = { neighbours: Set<string>; km: Record<string, number>; vmin: number; vmax: number };
const agg = new Map<string, Agg>();
const get = (code: string) => {
  let a = agg.get(code);
  if (!a) agg.set(code, (a = { neighbours: new Set(), km: {}, vmin: Infinity, vmax: -Infinity }));
  return a;
};
for (const s of steps) {
  const p = s.properties;
  const pair = String(p.PLATEBOUND);
  const [a, b] = pair.split(/[-\\/]/);
  const kind = KIND[String(p.STEPCLASS)] ?? "convergent";
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    if (!x) continue;
    const g = get(x);
    if (y) g.neighbours.add(y);
    g.km[kind] = (g.km[kind] ?? 0) + Number(p.STEPLENGTH);
    g.vmin = Math.min(g.vmin, Number(p.VELOCITYLE));
    g.vmax = Math.max(g.vmax, Number(p.VELOCITYLE));
  }
}

const simplify = (ring: number[][], step: number) => ring.filter((_, i) => i % step === 0 || i === ring.length - 1).map(([x, y]) => [r2(x), r2(y)]);

const plateList = plates.map((f: { properties: { Code: string; PlateName: string }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }) => {
  const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
  const rings = polys.map((poly) => poly[0]);
  const area = rings.reduce((s, r) => s + ringArea(r), 0);
  const a = agg.get(f.properties.Code);
  return {
    code: f.properties.Code,
    name: f.properties.PlateName,
    areaKm2: Math.round(area / 1000) * 1000,
    neighbours: a ? [...a.neighbours].sort() : [],
    boundaryKm: a ? Object.fromEntries(Object.entries(a.km).map(([k, v]) => [k, Math.round(v)])) : {},
    relVelocity: a && Number.isFinite(a.vmin) ? [Math.round(a.vmin * 10) / 10, Math.round(a.vmax * 10) / 10] : null,
    rings: rings.map((r) => simplify(r, r.length > 400 ? 3 : 1)),
  };
});

// Some plates come as several features (split at the antimeridian): merge them by code.
type P = (typeof plateList)[number];
const merged = new Map<string, P>();
for (const pl of plateList as P[]) {
  const m = merged.get(pl.code);
  if (m) {
    m.areaKm2 += pl.areaKm2;
    m.rings.push(...pl.rings);
  } else merged.set(pl.code, pl);
}

await writeFile(
  OUT,
  JSON.stringify({
    source: "Bird, P. (2003), An updated digital model of plate boundaries, Geochem. Geophys. Geosyst., 4(3), 1027, doi:10.1029/2001GC000252",
    conversion: "GeoJSON by Hugo Ahlenius (Nordpil) and csterling, github.com/fraxen/tectonicplates",
    licence: "Open Data Commons Attribution License 1.0",
    classNames: CLASS_NAME,
    boundaries,
    plates: [...merged.values()],
  }),
);
console.log(`boundaries ${boundaries.length} runs, plates ${merged.size}`);

// Relative plate motion, sampled about every 650 km along each boundary for the motion-arrow layer.
// PB2002 steps give the velocity of the first-named plate relative to the second (VELOCITYAZ,
// VELOCITYLE in mm/yr); the first-named plate lies to the left of the step direction (AZIMUTHCEN).
// Checked against known boundaries: EU-IN in the Himalaya gives 189° (Eurasia moving south
// relative to India), IN-EU on the Sagaing fault gives 19°.
const MOTION_OUT = join(import.meta.dirname, "../../public/data/plate-motion.json");
const SPACING_KM = 650;
const motion: number[] = [];
let acc = SPACING_KM / 2;
let lastPair = "";
for (const s of steps) {
  const p = s.properties;
  const pair = String(p.PLATEBOUND);
  if (pair !== lastPair) {
    acc = SPACING_KM / 2;
    lastPair = pair;
  }
  acc += Number(p.STEPLENGTH);
  if (acc < SPACING_KM) continue;
  acc = 0;
  const lon = (Number(p.STARTLONG) + Number(p.FINALLONG)) / 2;
  const lat = (Number(p.STARTLAT) + Number(p.FINALLAT)) / 2;
  const kind = ["divergent", "convergent", "transform", "subduction"].indexOf(KIND[String(p.STEPCLASS)] ?? "convergent");
  // lon, lat, step azimuth, velocity azimuth, mm/yr, kind index
  motion.push(r2(lon), r2(lat), Number(p.AZIMUTHCEN), Number(p.VELOCITYAZ), Number(p.VELOCITYLE), kind);
}
await writeFile(
  MOTION_OUT,
  JSON.stringify({
    source: "Bird (2003) PB2002 steps: relative velocity of the first-named plate with respect to the second",
    kinds: ["divergent", "convergent", "transform", "subduction"],
    stride: 6,
    spacingKm: SPACING_KM,
    samples: motion,
  }),
);
console.log(`motion samples ${motion.length / 6}`);
