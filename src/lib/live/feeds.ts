// USGS real-time GeoJSON summary feeds: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
// USGS regenerates these about once a minute. We poll no faster than that, and slower for the
// longer feeds, so the app never claims more immediacy than the source provides.

export type FeedPeriod = "hour" | "day" | "week" | "month";
export type FeedLevel = "significant" | "4.5" | "2.5" | "all";

export const PERIODS: { id: FeedPeriod; label: string; short: string; pollMs: number }[] = [
  { id: "hour", label: "Past hour", short: "Hour", pollMs: 60_000 },
  { id: "day", label: "Past day", short: "Day", pollMs: 60_000 },
  { id: "week", label: "Past 7 days", short: "Week", pollMs: 5 * 60_000 },
  { id: "month", label: "Past 30 days", short: "Month", pollMs: 15 * 60_000 },
];
export const LEVELS: { id: FeedLevel; label: string }[] = [
  { id: "significant", label: "Significant" },
  { id: "4.5", label: "M4.5+" },
  { id: "2.5", label: "M2.5+" },
  { id: "all", label: "All" },
];

export const feedUrl = (period: FeedPeriod, level: FeedLevel) => `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${level}_${period}.geojson`;

export type LiveEvent = {
  id: string;
  time: number; // origin time, ms
  updated: number; // last USGS update, ms
  firstSeen: number; // when this page first received it, ms
  lat: number;
  lon: number;
  depth: number;
  mag: number | null;
  magType: string;
  place: string;
  url: string;
  status: string; // automatic | reviewed | deleted
  tsunami: boolean;
  alert: string | null; // PAGER alert level
  sig: number;
  type: string;
  felt: number | null;
};

export type FeedResult = { generated: number; title: string; events: LiveEvent[]; rejected: number };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Validates one GeoJSON feature. Returns null for malformed records instead of guessing. */
export function parseFeature(f: unknown, now: number): LiveEvent | null {
  if (!f || typeof f !== "object") return null;
  const o = f as { id?: unknown; properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } };
  const p = o.properties;
  const c = o.geometry?.coordinates;
  if (typeof o.id !== "string" || !p || !Array.isArray(c) || c.length < 3) return null;
  const [lon, lat, depth] = c as unknown[];
  if (!isNum(lon) || !isNum(lat) || !isNum(depth) || !isNum(p.time)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return {
    id: o.id,
    time: p.time,
    updated: isNum(p.updated) ? p.updated : p.time,
    firstSeen: now,
    lat,
    lon,
    depth,
    mag: isNum(p.mag) ? p.mag : null,
    magType: typeof p.magType === "string" ? p.magType : "",
    place: typeof p.place === "string" && p.place ? p.place : "Location not named",
    url: typeof p.url === "string" ? p.url : `https://earthquake.usgs.gov/earthquakes/eventpage/${o.id}`,
    status: typeof p.status === "string" ? p.status : "",
    tsunami: p.tsunami === 1,
    alert: typeof p.alert === "string" ? p.alert : null,
    sig: isNum(p.sig) ? p.sig : 0,
    type: typeof p.type === "string" ? p.type : "earthquake",
    felt: isNum(p.felt) ? p.felt : null,
  };
}

export async function fetchFeed(period: FeedPeriod, level: FeedLevel, signal?: AbortSignal): Promise<FeedResult> {
  const res = await fetch(feedUrl(period, level), { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`USGS feed returned HTTP ${res.status}`);
  const j = (await res.json()) as { metadata?: { generated?: unknown; title?: unknown }; features?: unknown[] };
  if (!Array.isArray(j.features)) throw new Error("USGS feed was not in the expected format");
  const now = Date.now();
  const events: LiveEvent[] = [];
  let rejected = 0;
  for (const f of j.features) {
    const e = parseFeature(f, now);
    if (e) events.push(e);
    else rejected++;
  }
  events.sort((a, b) => b.time - a.time);
  return {
    generated: isNum(j.metadata?.generated) ? j.metadata.generated : now,
    title: typeof j.metadata?.title === "string" ? j.metadata.title : "",
    events,
    rejected,
  };
}
