// Downloads the ISC Bulletin for the Indian region at every magnitude, one file per year,
// into data/raw/india/. This adds the small events (down to about M2.5, mostly located by
// India's National Center for Seismology, agency code NDI) that the M4.5+ USGS layer leaves out.
//
// Cite: International Seismological Centre (20XX), On-line Bulletin, https://doi.org/10.31905/D808B830
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";

export const INDIA_BOX = { minlatitude: 6, maxlatitude: 37.5, minlongitude: 68, maxlongitude: 98 };
export const INDIA_FIRST_YEAR = 1975;
const RAW = join(import.meta.dirname, "../../data/raw/india");
const thisYear = new Date().getUTCFullYear();

export function iscUrl(year: number) {
  const q = new URLSearchParams({
    starttime: `${year}-01-01T00:00:00`,
    endtime: `${year + 1}-01-01T00:00:00`,
    ...Object.fromEntries(Object.entries(INDIA_BOX).map(([k, v]) => [k, String(v)])),
    format: "text",
  });
  return `http://www.isc.ac.uk/fdsnws/event/1/query?${q}`;
}

async function done(p: string) {
  try {
    return (await stat(p)).size > 0;
  } catch {
    return false;
  }
}

if (process.argv[1]?.endsWith("fetch-india.ts")) {
  await mkdir(RAW, { recursive: true });
  for (let year = INDIA_FIRST_YEAR; year <= thisYear; year++) {
    const file = join(RAW, `${year}.txt`);
    if (year < thisYear - 1 && (await done(file))) continue;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(iscUrl(year), { headers: { "User-Agent": "hypocenter-catalog-builder" }, signal: AbortSignal.timeout(300_000) });
        // FDSN returns 204 when a period has no events.
        const text = res.status === 204 ? "" : res.ok ? await res.text() : Promise.reject(new Error(`HTTP ${res.status}`));
        await writeFile(file, (await text) || "#empty\n");
        console.log(`${year}: ${String(await text).split("\n").filter((l) => l && !l.startsWith("#")).length} events`);
        break;
      } catch (err) {
        if (attempt >= 4) {
          console.error(`${year}: giving up (${(err as Error).message})`);
          break;
        }
        await new Promise((r) => setTimeout(r, 5000 * attempt));
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  await writeFile(join(RAW, "fetched-at.txt"), new Date().toISOString());
}
