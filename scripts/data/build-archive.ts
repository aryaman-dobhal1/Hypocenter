// Builds public/data/archive.json from agency records, so nothing in the archive is typed in by hand
// except the short editorial lines in src/lib/archive/events.ts (each with its source).
//
// For every event: the USGS ComCat record (origin, magnitude, moment tensor, tectonic summary,
// impact summary, reference links) and the NOAA NCEI Significant Earthquake record (deaths,
// injuries, damage, tsunami link), plus the NCEI tsunami record when there is one.
import { fixPlace } from "./place-fix.ts";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ARCHIVE } from "../../src/lib/archive/events.ts";

const OUT = join(import.meta.dirname, "../../public/data");
const UA = { "User-Agent": "hypocenter-archive-builder" };

async function json(url: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

/** Strips tags and entities from USGS HTML text products, keeping paragraphs. */
function htmlToParagraphs(html: string): string[] {
  // Plain-text products wrap lines at a fixed width: only blank lines separate paragraphs.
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
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0)
    // Lines broken mid-sentence (fixed-width text, <br> wrapping) are joined back together.
    .reduce<string[]>((acc, p) => {
      const last = acc.at(-1);
      if (last && !/[.!?:"]$/.test(last)) acc[acc.length - 1] = `${last} ${p}`;
      else acc.push(p);
      return acc;
    }, [])
    .map((p) => p.replace(/^NOAA Informational Page\s+/, ""))
    // Older event pages mix link lists (photo tours, KML files) into the text.
    .filter((p) => p.length > 40 && !/Google Earth|Did You Feel It|Photo Tour|Damage Photos|Seismogram -|a compilation of information/i.test(p));
}

const inline = (product: { contents?: Record<string, { bytes?: string }> } | undefined) => product?.contents?.[""]?.bytes ?? "";
const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));
const kmBetween = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b[1] - a[1]) * r) / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(((b[0] - a[0]) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

const out = [];
for (const e of ARCHIVE) {
  // 1. Find the ComCat event: the largest event in the search window.
  const q = new URLSearchParams({ format: "geojson", starttime: e.search.start, endtime: e.search.end, minmagnitude: String(e.search.minMag), orderby: "magnitude" });
  const found = await json(`https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`);
  const hit = found.features?.[0];
  if (!hit) throw new Error(`No ComCat event for ${e.slug}`);
  const detail = await json(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&eventid=${hit.id}`);
  const p = detail.properties;
  const [lon, lat, depth] = detail.geometry.coordinates as [number, number, number];
  const products = p.products ?? {};
  const mt = products["moment-tensor"]?.[0]?.properties ?? products["focal-mechanism"]?.[0]?.properties;
  const tectonic = htmlToParagraphs(inline(products["general-text"]?.[0]));
  const impact = htmlToParagraphs(inline(products["impact-text"]?.[0]));
  const links = [...(products["general-link"] ?? []), ...(products["scitech-link"] ?? [])]
    .map((l: { properties: { text?: string; url?: string } }) => ({ title: l.properties.text ?? "", url: l.properties.url ?? "" }))
    .filter((l: { title: string; url: string }) => l.title && /^https?:/.test(l.url));

  // 2. NCEI Significant Earthquake Database: same year, closest in time and place.
  const year = new Date(p.time).getUTCFullYear();
  const ncei = await json(`https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/earthquakes?minYear=${year}&maxYear=${year}&minEqMagnitude=${Math.max(0, p.mag - 1)}`);
  type N = { id: number; month: number; day: number; latitude: number; longitude: number; [k: string]: unknown };
  const month = new Date(p.time).getUTCMonth() + 1;
  const day = new Date(p.time).getUTCDate();
  const candidates: N[] = (ncei.items ?? []).filter((n: N) => n.month === month && Math.abs(n.day - day) <= 1 && kmBetween([n.longitude, n.latitude], [lon, lat]) < 300);
  const n = candidates.sort((a, b) => kmBetween([a.longitude, a.latitude], [lon, lat]) - kmBetween([b.longitude, b.latitude], [lon, lat]))[0];

  // 3. NCEI tsunami record, if linked.
  let tsunami = null;
  if (n?.tsunamiEventId) {
    const t = await json(`https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis/events/${n.tsunamiEventId}`).catch(() => null);
    if (t) tsunami = { id: n.tsunamiEventId, maxWaterHeight: num(t.maxWaterHeight), numRunups: num(t.numRunups), deaths: num(t.deaths), url: `https://www.ngdc.noaa.gov/hazel/view/hazards/tsunami/event-more-info/${n.tsunamiEventId}` };
  }

  out.push({
    slug: e.slug,
    usgs: {
      id: hit.id,
      url: p.url,
      title: fixPlace(p.title),
      time: p.time,
      lat,
      lon,
      depth,
      mag: p.mag,
      magType: p.magType,
      tsunamiFlag: p.tsunami === 1,
      alert: p.alert ?? null,
      mmi: num(p.mmi),
      felt: num(p.felt),
      tectonicSummary: tectonic,
      impactSummary: impact,
      mechanism: mt
        ? {
            strike1: num(mt["nodal-plane-1-strike"]),
            dip1: num(mt["nodal-plane-1-dip"]),
            rake1: num(mt["nodal-plane-1-rake"]),
            strike2: num(mt["nodal-plane-2-strike"]),
            dip2: num(mt["nodal-plane-2-dip"]),
            rake2: num(mt["nodal-plane-2-rake"]),
            scalarMoment: num(mt["scalar-moment"]),
          }
        : null,
      links,
    },
    ncei: n
      ? {
          id: n.id,
          url: `https://www.ngdc.noaa.gov/hazel/view/hazards/earthquake/event-more-info/${n.id}`,
          location: n.locationName,
          deaths: num(n.deathsTotal ?? n.deaths),
          deathsOrder: num(n.deathsAmountOrderTotal ?? n.deathsAmountOrder),
          injuries: num(n.injuriesTotal ?? n.injuries),
          injuriesOrder: num(n.injuriesAmountOrderTotal ?? n.injuriesAmountOrder),
          damageMillions: num(n.damageMillionsDollarsTotal ?? n.damageMillionsDollars),
          damageOrder: num(n.damageAmountOrderTotal ?? n.damageAmountOrder),
          housesDestroyed: num(n.housesDestroyedTotal ?? n.housesDestroyed),
          housesDestroyedOrder: num(n.housesDestroyedAmountOrderTotal ?? n.housesDestroyedAmountOrder),
          includesSecondaryEffects: n.deathsTotal !== undefined,
        }
      : null,
    tsunami,
  });
  console.log(`${e.slug}: ${hit.id} M${p.mag} ${p.magType}; tectonic ${tectonic.length} ¶, impact ${impact.length} ¶, mechanism ${mt ? "yes" : "no"}, NCEI ${n ? n.id : "none"}, tsunami ${tsunami ? "yes" : "no"}`);
  await new Promise((r) => setTimeout(r, 400));
}

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "archive.json"), JSON.stringify({ builtAt: new Date().toISOString(), events: out }));
