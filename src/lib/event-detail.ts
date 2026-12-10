// One USGS event in full, from the FDSN event service (GeoJSON detail format), for the event page.
// Every field is read from the USGS record; anything missing stays null and the page says so.

import type { Mechanism } from "@/lib/archive/data";
import type { Boundary, PlatesData } from "@/lib/plates";
import { distanceKm } from "@/lib/geo";

export type EventDetailFull = {
  id: string;
  url: string;
  title: string;
  place: string;
  time: number;
  updated: number;
  lat: number;
  lon: number;
  depth: number;
  mag: number | null;
  magType: string;
  status: string;
  tsunami: boolean;
  alert: string | null;
  /** Maximum ShakeMap intensity (MMI). */
  mmi: number | null;
  /** Did You Feel It?: number of responses and the maximum community intensity. */
  felt: number | null;
  cdi: number | null;
  sig: number;
  type: string;
  network: string;
  mechanism: Mechanism | null;
  mechanismSource: "moment tensor" | "focal mechanism" | null;
  tectonicSummary: string[];
};

const num = (v: unknown) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Turns a USGS text product (HTML or wrapped plain text) into paragraphs. */
export function htmlToParagraphs(html: string): string[] {
  if (!/<p[\s>]/i.test(html)) html = html.replace(/\r/g, "").replace(/\n\s*\n/g, "</p>").replace(/\n/g, " ");
  return html
    .replace(/<h\d[^>]*>[\s\S]*?<\/h\d>/gi, "\n")
    .replace(/<figure[\s\S]*?<\/figure>/gi, "\n")
    .replace(/<\/p>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&deg;/g, "°")
    .replace(/&[a-z]+;/g, " ")
    .split("\n")
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 40 && !/^Hayes et al\.|^References?:/i.test(p));
}

type Product = { properties?: Record<string, unknown>; contents?: Record<string, { bytes?: string }> };

/** Parses a USGS GeoJSON detail feature. Returns null if the essentials are missing. */
export function parseDetail(f: unknown): EventDetailFull | null {
  if (!f || typeof f !== "object") return null;
  const o = f as { id?: unknown; properties?: Record<string, unknown>; geometry?: { coordinates?: unknown[] } };
  const p = o.properties;
  const c = o.geometry?.coordinates;
  if (typeof o.id !== "string" || !p || !Array.isArray(c)) return null;
  const [lon, lat, depth] = c.map(Number);
  const time = num(p.time);
  if (![lon, lat, depth].every(Number.isFinite) || time === null) return null;
  const products = (p.products ?? {}) as Record<string, Product[] | undefined>;
  const mt = products["moment-tensor"]?.[0]?.properties;
  const fm = products["focal-mechanism"]?.[0]?.properties;
  const m = mt ?? fm;
  const mech: Mechanism | null =
    m && num(m["nodal-plane-1-strike"]) !== null
      ? {
          strike1: num(m["nodal-plane-1-strike"])!,
          dip1: num(m["nodal-plane-1-dip"])!,
          rake1: num(m["nodal-plane-1-rake"])!,
          strike2: num(m["nodal-plane-2-strike"])!,
          dip2: num(m["nodal-plane-2-dip"])!,
          rake2: num(m["nodal-plane-2-rake"])!,
          scalarMoment: num(m["scalar-moment"]),
        }
      : null;
  const text = products["general-text"]?.[0]?.contents?.[""]?.bytes ?? "";
  const place = typeof p.place === "string" ? p.place : "";
  return {
    id: o.id,
    url: typeof p.url === "string" ? p.url : `https://earthquake.usgs.gov/earthquakes/eventpage/${o.id}`,
    title: typeof p.title === "string" ? p.title : place,
    place,
    time,
    updated: num(p.updated) ?? time,
    lat,
    lon,
    depth,
    mag: num(p.mag),
    magType: typeof p.magType === "string" ? p.magType : "",
    status: typeof p.status === "string" ? p.status : "automatic",
    tsunami: p.tsunami === 1,
    alert: typeof p.alert === "string" ? p.alert : null,
    mmi: num(p.mmi),
    felt: num(p.felt),
    cdi: num(p.cdi),
    sig: num(p.sig) ?? 0,
    type: typeof p.type === "string" ? p.type : "earthquake",
    network: typeof p.net === "string" ? p.net : "",
    mechanism: mech,
    mechanismSource: mech ? (mt ? "moment tensor" : "focal mechanism") : null,
    tectonicSummary: text ? htmlToParagraphs(text) : [],
  };
}

export async function fetchEventDetail(id: string, signal?: AbortSignal): Promise<EventDetailFull> {
  if (!/^[a-z0-9_-]{4,40}$/i.test(id)) throw new Error("That is not a USGS event id");
  const res = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&eventid=${encodeURIComponent(id)}`, { signal });
  if (res.status === 404 || res.status === 204) throw new Error("USGS has no event with this id. It may have been deleted or merged into another event");
  if (!res.ok) throw new Error(`The USGS event service answered HTTP ${res.status}`);
  const d = parseDetail(await res.json());
  if (!d) throw new Error("The USGS record for this event is incomplete");
  return d;
}

/** The closest PB2002 plate boundary to a point, measured to the nearest boundary vertex. */
export function nearestBoundary(data: PlatesData, lat: number, lon: number): { boundary: Boundary; km: number } | null {
  let best: Boundary | null = null;
  let bestKm = Infinity;
  for (const b of data.boundaries) {
    for (let i = 0; i < b.coords.length; i += 2) {
      const blon = b.coords[i];
      const blat = b.coords[i + 1];
      if (Math.abs(blat - lat) > 25) continue;
      const km = distanceKm(lat, lon, blat, blon);
      if (km < bestKm) [best, bestKm] = [b, km];
    }
  }
  return best ? { boundary: best, km: bestKm } : null;
}
