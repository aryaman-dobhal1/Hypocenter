// Types for public/data/archive.json (built by scripts/data/build-archive.ts) and helpers shared by the
// archive pages. Everything factual here comes from USGS or NOAA NCEI; the editorial layer is in events.ts.

import { ARCHIVE, type ArchiveEntry } from "./events";
import type { Catalog } from "@/lib/catalog/catalog";
import { FLAG_ISC } from "@/lib/catalog/format";
import { distanceKm } from "@/lib/geo";
import { DAY_MS } from "@/lib/time";

export type Mechanism = { strike1: number; dip1: number; rake1: number; strike2: number; dip2: number; rake2: number; scalarMoment: number | null };

export type ArchiveRecord = {
  slug: string;
  usgs: {
    id: string;
    url: string;
    title: string;
    time: number;
    lat: number;
    lon: number;
    depth: number;
    mag: number;
    magType: string;
    tsunamiFlag: boolean;
    alert: string | null;
    mmi: number | null;
    felt: number | null;
    tectonicSummary: string[];
    impactSummary: string[];
    mechanism: Mechanism | null;
    links: { title: string; url: string }[];
  };
  ncei: {
    id: number;
    url: string;
    location: string;
    deaths: number | null;
    injuries: number | null;
    damageMillions: number | null;
    housesDestroyed: number | null;
    includesSecondaryEffects: boolean;
  } | null;
  tsunami: { id: number; maxWaterHeight: number | null; numRunups: number | null; deaths: number | null; url: string } | null;
};

export type ArchiveItem = ArchiveEntry & { record: ArchiveRecord };

export function joinArchive(records: ArchiveRecord[]): ArchiveItem[] {
  const by = new Map(records.map((r) => [r.slug, r]));
  return ARCHIVE.flatMap((e) => {
    const record = by.get(e.slug);
    return record ? [{ ...e, record }] : [];
  }).sort((a, b) => a.record.usgs.time - b.record.usgs.time);
}

/**
 * Approximate rupture length from magnitude, using the all-fault-types regression for subsurface rupture
 * length in Wells & Coppersmith (1994): log10(L) = 0.59 M − 2.44. Used only to size the area searched
 * for aftershocks, never presented as a measurement.
 */
export function ruptureLengthKm(mag: number) {
  return 10 ** (0.59 * mag - 2.44);
}
/**
 * Aftershock search radius: the epicentre usually lies inside the rupture, not at one end, so a bit over half
 * the rupture length plus a margin for location error, between 100 and 700 km.
 */
export const aftershockRadiusKm = (mag: number) => Math.round(Math.max(100, Math.min(700, ruptureLengthKm(mag) * 0.6 + 75)));

export type Aftershock = { time: number; lat: number; lon: number; depth: number; mag: number; id?: string; index?: number };
export const AFTERSHOCK_DAYS = 365;
export const AFTERSHOCK_MIN_MAG = 4.5;

/** USGS M4.5+ events within `radiusKm` of the mainshock in the following year, from the local catalogue. */
export async function aftershocksFromCatalog(catalog: Catalog, main: { time: number; lat: number; lon: number; mag: number }, radiusKm: number) {
  const d0 = main.time / DAY_MS;
  const d1 = d0 + AFTERSHOCK_DAYS;
  const y0 = new Date(main.time).getUTCFullYear();
  await Promise.all([catalog.loadYear(y0), catalog.loadYear(y0 + 1)]);
  const out: Aftershock[] = [];
  for (const [a, b] of catalog.ranges(d0, d1)) {
    for (let i = a; i < b; i++) {
      if (catalog.flags[i] & FLAG_ISC || catalog.mag[i] < AFTERSHOCK_MIN_MAG) continue;
      const t = catalog.secs[i] * 1000;
      if (t <= main.time + 1000) continue;
      if (distanceKm(main.lat, main.lon, catalog.lat[i], catalog.lon[i]) > radiusKm) continue;
      out.push({ time: t, lat: catalog.lat[i], lon: catalog.lon[i], depth: catalog.depth[i], mag: catalog.mag[i], index: i });
    }
  }
  return out;
}

/** Same query against the USGS FDSN event service, for mainshocks before the local catalogue starts. */
export async function aftershocksFromUsgs(main: { time: number; lat: number; lon: number }, radiusKm: number, signal?: AbortSignal) {
  const q = new URLSearchParams({
    format: "geojson",
    starttime: new Date(main.time + 1000).toISOString(),
    endtime: new Date(main.time + AFTERSHOCK_DAYS * DAY_MS).toISOString(),
    latitude: String(main.lat),
    longitude: String(main.lon),
    maxradiuskm: String(radiusKm),
    minmagnitude: String(AFTERSHOCK_MIN_MAG),
    eventtype: "earthquake",
    orderby: "time-asc",
  });
  const res = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`, { signal });
  if (!res.ok) throw new Error(`USGS returned HTTP ${res.status}`);
  const j = (await res.json()) as { features?: { id: string; properties: { time: number; mag: number | null }; geometry: { coordinates: number[] } }[] };
  return (j.features ?? [])
    .filter((f) => typeof f.properties.mag === "number")
    .map((f) => ({ id: f.id, time: f.properties.time, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2], mag: f.properties.mag as number }));
}
