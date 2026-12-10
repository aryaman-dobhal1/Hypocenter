// Discovery mode: picks scientifically notable earthquakes from the catalogue at random. Every
// reason shown is computed here from the catalogue or PB2002; nothing is hand-written per event.
import { FLAG_ISC, FLAG_NOT_EARTHQUAKE } from "./catalog/format";
import { distanceKm } from "./geo";
import { energyRatio } from "./seismo";
import { buildBoundaryIndex, nearestBoundaryExact, nearestBoundaryFast } from "./boundary-index";
import type { PlatesData } from "./plates";

export type DiscoveryKind = "deep" | "intraplate" | "great" | "sequence" | "polar";

/** The arrays Discovery reads; Catalog satisfies this. */
export type CatalogLike = {
  years: { start: number; count: number; loaded: boolean }[];
  day: Float32Array;
  lat: Float32Array;
  lon: Float32Array;
  depth: Float32Array;
  mag: Float32Array;
  flags: Uint8Array;
};

export const DEEP_KM = 550;
export const INTRAPLATE_KM = 800;
export const POLAR_LAT = 66.56;
export const SEQUENCE = { minMag: 7, radiusKm: 150, days: 30, minFollowers: 25 };

export type Pool = {
  usgs: number;
  deep: number[];
  intraplate: { index: number; km: number }[];
  great: number[];
  sequence: { index: number; followers: number; largest: number }[];
  polar: number[];
  /** Counts used in the reasons. */
  deeperThan: (km: number) => number;
};

const usable = (c: CatalogLike, i: number) => (c.flags[i] & (FLAG_ISC | FLAG_NOT_EARTHQUAKE)) === 0;

function* indices(c: CatalogLike) {
  for (const y of c.years) if (y.loaded) for (let i = y.start; i < y.start + y.count; i++) yield i;
}

export function buildPool(c: CatalogLike, plates: PlatesData): Pool {
  const idx = buildBoundaryIndex(plates);
  const depths: number[] = [];
  const pool: Pool = { usgs: 0, deep: [], intraplate: [], great: [], sequence: [], polar: [], deeperThan: () => 0 };
  for (const i of indices(c)) {
    if (!usable(c, i)) continue;
    pool.usgs++;
    const m = c.mag[i];
    const z = c.depth[i];
    depths.push(z);
    if (z >= DEEP_KM && m >= 5) pool.deep.push(i);
    if (m >= 8) pool.great.push(i);
    if (Math.abs(c.lat[i]) >= POLAR_LAT && m >= 5) pool.polar.push(i);
    if (m >= 5.5) {
      const near = nearestBoundaryFast(idx, c.lat[i], c.lon[i]);
      if (near && near.km >= INTRAPLATE_KM) pool.intraplate.push({ index: i, km: near.km });
    }
    if (m >= SEQUENCE.minMag) {
      let followers = 0;
      let largest = 0;
      const end = c.day[i] + SEQUENCE.days;
      for (let j = i + 1; j < c.day.length && c.day[j] < end && c.day[j] > 0; j++) {
        if (!usable(c, j)) continue;
        if (distanceKm(c.lat[i], c.lon[i], c.lat[j], c.lon[j]) > SEQUENCE.radiusKm) continue;
        followers++;
        largest = Math.max(largest, c.mag[j]);
      }
      if (followers >= SEQUENCE.minFollowers) pool.sequence.push({ index: i, followers, largest });
    }
  }
  depths.sort((a, b) => a - b);
  pool.deeperThan = (km) => {
    let lo = 0;
    let hi = depths.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (depths[mid] < km) lo = mid + 1;
      else hi = mid;
    }
    return depths.length - lo;
  };
  // Replace screened distances with exact ones for the events that will be shown.
  pool.intraplate = pool.intraplate.map((e) => ({ index: e.index, km: nearestBoundaryExact(plates, c.lat[e.index], c.lon[e.index])!.km })).filter((e) => e.km >= INTRAPLATE_KM);
  return pool;
}

export type Discovery = {
  index: number;
  kind: DiscoveryKind;
  title: string;
  /** Why it is notable, with the computed numbers. */
  reason: string;
  /** What to look at on the globe now. */
  look: string;
};

const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");
const pct = (a: number, b: number) => {
  const p = (100 * a) / b;
  return p < 0.1 ? "under 0.1%" : p < 1 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
};

export const KIND_TITLE: Record<DiscoveryKind, string> = {
  deep: "A very deep earthquake",
  intraplate: "Far from any plate boundary",
  great: "A great earthquake",
  sequence: "A busy aftershock sequence",
  polar: "Inside a polar circle",
};

export function kinds(pool: Pool): DiscoveryKind[] {
  return (["deep", "intraplate", "great", "sequence", "polar"] as DiscoveryKind[]).filter((k) => (k === "intraplate" ? pool.intraplate.length : pool[k].length) > 0);
}

/** "AM-EU" → "Amur and Eurasia plates", using PB2002 plate names. */
export function pairName(plates: PlatesData, pair: string) {
  const names = pair.split(/[-\\/]/).map((code) => plates.plates.find((p) => p.code === code)?.name ?? code);
  return names.length === 2 ? `between the ${names[0]} and ${names[1]} plates` : names.join(", ");
}

export function describe(c: CatalogLike, pool: Pool, kind: DiscoveryKind, pick: number, plates: PlatesData | null): Discovery {
  const list = kind === "intraplate" ? pool.intraplate.map((e) => e.index) : kind === "sequence" ? pool.sequence.map((e) => e.index) : pool[kind];
  const i = list[pick % list.length];
  const m = c.mag[i];
  const z = c.depth[i];
  let reason = "";
  let look = "";
  switch (kind) {
    case "deep": {
      const n = pool.deeperThan(z);
      reason = `${fmt(z)} km down. Only ${fmt(n)} of the ${fmt(pool.usgs)} USGS events since 1975 (${pct(n, pool.usgs)}) are this deep or deeper. At such depths rock is hot and under enormous pressure; earthquakes happen there only inside cold slabs of sinking ocean plate.`;
      look = "Colour is set to depth. Violet points are deep events: follow them to trace the sinking slab.";
      break;
    }
    case "intraplate": {
      const e = pool.intraplate.find((x) => x.index === i)!;
      const near = plates ? nearestBoundaryExact(plates, c.lat[i], c.lon[i]) : null;
      reason = `${fmt(e.km)} km from the nearest plate boundary in the PB2002 model${near && plates ? ` (${pairName(plates, near.boundary.pair)})` : ""}. Most earthquakes happen at boundaries; ${fmt(pool.intraplate.length)} M5.5+ events in the catalogue are at least ${fmt(INTRAPLATE_KM)} km from one.`;
      look = "Plate boundaries are on. This one struck well inside a plate.";
      break;
    }
    case "great": {
      reason = `M${m.toFixed(1)}: one of ${fmt(pool.great.length)} earthquakes of M8 or more since 1975. It released roughly ${fmt(energyRatio(m, 7))} times the energy of an M7 (log E = 1.5·M + 4.8).`;
      look = "The window covers the month after it, so the points around it are the earthquakes that followed.";
      break;
    }
    case "sequence": {
      const e = pool.sequence.find((x) => x.index === i)!;
      reason = `${fmt(e.followers)} M4.5+ earthquakes followed within ${SEQUENCE.radiusKm} km and ${SEQUENCE.days} days; the largest was M${e.largest.toFixed(1)}. Counts are catalogue events near the main shock, not a formal aftershock declustering.`;
      look = `The window covers the ${SEQUENCE.days} days after the main shock.`;
      break;
    }
    case "polar": {
      reason = `At ${Math.abs(c.lat[i]).toFixed(1)}°${c.lat[i] > 0 ? "N" : "S"}. Only ${fmt(pool.polar.length)} M5+ USGS events since 1975 lie inside the Arctic or Antarctic circles, where plates mostly spread apart slowly along mid-ocean ridges.`;
      look = "Plate boundaries are on, to show what lies nearby.";
      break;
    }
  }
  return { index: i, kind, title: KIND_TITLE[kind], reason, look };
}
