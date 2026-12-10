// Builds the static catalogue served to the browser from data/raw/{year}.csv.
//
//   public/data/catalog/index.json        manifest, provenance, region names
//   public/data/catalog/{year}.bin        packed numeric columns (see src/lib/catalog/format.ts)
//   public/data/catalog/{year}.json       ids, places, magnitude types (loaded on demand)
//   public/data/catalog/major.bin/.json   every M6+ event, loaded first
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { parseCsv } from "./csv.ts";
import { fixPlace as restorePlace } from "./place-fix.ts";
import { encodeColumns, magTypeClass, regionOf, likelyFixedDepth, MAJOR_MAGNITUDE, type Row } from "../../src/lib/catalog/format.ts";
import { FIRST_YEAR, MIN_MAGNITUDE, queryUrl } from "./fetch-catalog.ts";
import { INDIA_BOX, iscUrl } from "./fetch-india.ts";

const RAW = join(import.meta.dirname, "../../data/raw");
const OUT = join(import.meta.dirname, "../../public/data/catalog");

// "?" letters lost by ComCat, restored from GeoNames (see build-place-fixes.ts).
let placesFixed = 0;
function fixPlace(place: string) {
  const fixed = restorePlace(place);
  if (fixed !== place) placesFixed++;
  return fixed;
}

const regions = new Map<string, number>();
const regionId = (name: string) => {
  let id = regions.get(name);
  if (id === undefined) regions.set(name, (id = regions.size));
  return id;
};

function toRow(r: Record<string, string>): Row | null {
  const t = Date.parse(r.time);
  const lat = Number(r.latitude);
  const lon = Number(r.longitude);
  const depth = Number(r.depth);
  const mag = Number(r.mag);
  if (!Number.isFinite(t) || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(mag)) return null;
  const depthError = r.depthError === "" ? null : Number(r.depthError);
  const place = fixPlace(r.place);
  return {
    time: t,
    lat,
    lon,
    depth: Number.isFinite(depth) ? depth : 0,
    mag,
    region: regionId(regionOf(place)),
    magClass: magTypeClass(r.magType),
    reviewed: r.status === "reviewed",
    earthquake: r.type === "earthquake",
    fixedDepth: !Number.isFinite(depth) || likelyFixedDepth(depth, depthError),
    id: r.id,
    place,
    magType: r.magType,
  };
}

async function writeSet(name: string, rows: Row[]) {
  rows.sort((a, b) => a.time - b.time);
  const bin = encodeColumns(rows);
  await writeFile(join(OUT, `${name}.bin`), bin);
  await writeFile(
    join(OUT, `${name}.json`),
    JSON.stringify({ ids: rows.map((r) => r.id), places: rows.map((r) => r.place), magTypes: rows.map((r) => r.magType), authors: rows.map((r) => r.author ?? "") }),
  );
  return bin.byteLength;
}

// ISC Bulletin rows for the Indian region (pipe-separated FDSN text).
const INDIA = join(import.meta.dirname, "../../data/raw/india");
function iscRows(text: string): Row[] {
  const out: Row[] = [];
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const f = line.split("|");
    const [id, time, lat, lon, depth, author, , , , magType, mag, , place, type] = f;
    const t = Date.parse(/Z$/.test(time) ? time : `${time}Z`);
    const m = Number(mag);
    if (!Number.isFinite(t) || !Number.isFinite(m) || mag === "") continue;
    if (type && !/earthquake/i.test(type)) continue;
    const z = depth === "" ? 0 : Number(depth);
    out.push({
      time: t,
      lat: Number(lat),
      lon: Number(lon),
      depth: Number.isFinite(z) ? z : 0,
      mag: m,
      region: regionId(regionOf(place || "Indian region")),
      magClass: magTypeClass(magType),
      reviewed: false,
      earthquake: true,
      fixedDepth: depth === "" || likelyFixedDepth(z, null),
      isc: true,
      author,
      id,
      place: place || "Indian region",
      magType: magType || "M",
    });
  }
  return out;
}

const R = Math.PI / 180;
const near = (a: Row, b: Row) => {
  const h = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) < 100;
};

/**
 * ISC (regional) events, filtered against USGS:
 * - duplicates of a USGS M4.5+ event (within 60 s and 100 km) are dropped;
 * - mirror images of a USGS event (same moment, latitude and/or longitude sign flipped) are dropped. Some
 *   preliminary contributor solutions carry hemisphere sign errors: in 2026 a Peru M6.7 and a Mexico M6.8
 *   arrived as "Southern India" and "Bay of Bengal";
 * - ISC-only events of M5.5 or more are dropped as unconfirmed. ComCat is effectively complete at that size,
 *   so a large event it doesn't have is almost certainly a bad solution, not a missed earthquake.
 */
const ISC_CONFIRM_MAGNITUDE = 5.5;
const flips = (r: Row): Row[] => [
  { ...r, lat: -r.lat },
  { ...r, lon: -r.lon },
  { ...r, lat: -r.lat, lon: -r.lon },
];
async function indiaFor(year: number, usgs: Row[]): Promise<{ rows: Row[]; dropped: number; mirrored: number; unconfirmed: Row[]; noMag: number }> {
  const text = await readFile(join(INDIA, `${year}.txt`), "utf8").catch(() => "");
  const all = iscRows(text);
  const total = text.split("\n").filter((l) => l && !l.startsWith("#")).length;
  const sorted = [...usgs].sort((a, b) => a.time - b.time);
  const around = (r: Row) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].time < r.time - 60_000) lo = mid + 1;
      else hi = mid;
    }
    const out: Row[] = [];
    for (let i = lo; i < sorted.length && sorted[i].time <= r.time + 60_000; i++) out.push(sorted[i]);
    return out;
  };
  let dropped = 0;
  let mirrored = 0;
  const unconfirmed: Row[] = [];
  const rows = all.filter((r) => {
    const cands = around(r);
    if (cands.some((u) => near(r, u))) return dropped++, false;
    if (flips(r).some((f) => cands.some((u) => near(f, u)))) return mirrored++, false;
    if (r.mag >= ISC_CONFIRM_MAGNITUDE) return unconfirmed.push(r), false;
    return true;
  });
  return { rows, dropped, mirrored, unconfirmed, noMag: total - all.length };
}

await mkdir(OUT, { recursive: true });
const files = (await readdir(RAW)).filter((f) => /^\d{4}\.csv$/.test(f)).sort();
const fetchedAt = (await readFile(join(RAW, "fetched-at.txt"), "utf8").catch(() => "")).trim();
const years = [];
const major: Row[] = [];
let total = 0;
let indiaTotal = 0;
let indiaDropped = 0;
let indiaNoMag = 0;
let indiaMirrored = 0;
const indiaUnconfirmed: Row[] = [];
for (const f of files) {
  const year = Number(f.slice(0, 4));
  const rows = parseCsv(await readFile(join(RAW, f), "utf8")).map(toRow).filter((r): r is Row => r !== null);
  const india = await indiaFor(year, rows);
  indiaTotal += india.rows.length;
  indiaDropped += india.dropped;
  indiaNoMag += india.noMag;
  indiaMirrored += india.mirrored;
  indiaUnconfirmed.push(...india.unconfirmed);
  const bytes = await writeSet(String(year), [...rows, ...india.rows]);
  major.push(...rows.filter((r) => r.mag >= MAJOR_MAGNITUDE));
  years.push({ year, count: rows.length + india.rows.length, usgs: rows.length, isc: india.rows.length, bytes, query: queryUrl(year), iscQuery: iscUrl(year) });
  total += rows.length + india.rows.length;
  console.log(`${year}: ${rows.length} USGS + ${india.rows.length} ISC`);
}
await writeSet("major", major);

const index = {
  version: 1,
  source: "USGS ANSS Comprehensive Earthquake Catalog (ComCat)",
  sourceUrl: "https://earthquake.usgs.gov/fdsnws/event/1/",
  licence: "Public domain (U.S. Government work). Credit: U.S. Geological Survey.",
  fetchedAt,
  minMagnitude: MIN_MAGNITUDE,
  majorMagnitude: MAJOR_MAGNITUDE,
  firstYear: FIRST_YEAR,
  lastYear: years.at(-1)?.year,
  total,
  majorCount: major.length,
  years,
  regions: [...regions.keys()],
  placesRestored: { count: placesFixed, source: "GeoNames cities500 (CC BY 4.0), https://www.geonames.org/" },
  india: {
    source: "International Seismological Centre (ISC) On-line Bulletin",
    citation: "International Seismological Centre, On-line Bulletin, https://doi.org/10.31905/D808B830",
    box: INDIA_BOX,
    events: indiaTotal,
    droppedAsDuplicates: indiaDropped,
    droppedWithoutMagnitude: indiaNoMag,
    droppedAsMirrored: indiaMirrored,
    droppedAsUnconfirmed: indiaUnconfirmed.length,
    confirmMagnitude: ISC_CONFIRM_MAGNITUDE,
    fetchedAt: (await readFile(join(INDIA, "fetched-at.txt"), "utf8").catch(() => "")).trim(),
  },
};
await writeFile(join(OUT, "index.json"), JSON.stringify(index));
console.log(`total ${total} (ISC India ${indiaTotal}, duplicates dropped ${indiaDropped}, mirrored ${indiaMirrored}, unconfirmed ${indiaUnconfirmed.length}, no magnitude ${indiaNoMag}), major ${major.length}, regions ${regions.size}, place names restored ${placesFixed}`);
for (const r of indiaUnconfirmed) console.log(`  unconfirmed ISC: ${new Date(r.time).toISOString()} M${r.mag} ${r.lat},${r.lon} ${r.place}`);
