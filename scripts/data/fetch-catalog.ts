// Downloads the USGS ComCat catalogue, M4.5 and above, one CSV per year.
// Files land in data/raw/ (gitignored). Re-running skips finished years,
// except the current year, which is always refreshed.
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";

export const FIRST_YEAR = 1975;
export const MIN_MAGNITUDE = 4.5;
const RAW = join(import.meta.dirname, "../../data/raw");
const now = new Date();
const thisYear = now.getUTCFullYear();

export function queryUrl(year: number) {
  const q = new URLSearchParams({
    format: "csv",
    starttime: `${year}-01-01T00:00:00`,
    endtime: `${year + 1}-01-01T00:00:00`,
    minmagnitude: String(MIN_MAGNITUDE),
    orderby: "time-asc",
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`;
}

async function exists(p: string) {
  try {
    return (await stat(p)).size > 0;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(RAW, { recursive: true });
  for (let year = FIRST_YEAR; year <= thisYear; year++) {
    const file = join(RAW, `${year}.csv`);
    if (year < thisYear && (await exists(file))) continue;
    const url = queryUrl(year);
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(url, { headers: { "User-Agent": "hypocenter-catalog-builder" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        await writeFile(file, text);
        console.log(`${year}: ${text.split("\n").length - 2} events`);
        break;
      } catch (err) {
        if (attempt >= 4) throw err;
        console.warn(`${year}: ${(err as Error).message}, retrying`);
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  await writeFile(join(RAW, "fetched-at.txt"), now.toISOString());
}

if (import.meta.main ?? process.argv[1]?.endsWith("fetch-catalog.ts")) await main();
