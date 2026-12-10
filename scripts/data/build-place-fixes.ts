// Repairs place names that USGS ComCat stores with "?" in place of non-ASCII letters
// ("13 km E of P?hala, Hawaii" for Pāhala). The realtime feeds are fine; the historical
// query service is not, in CSV and GeoJSON alike.
//
// USGS takes these "nearby place" names from GeoNames, so each broken name is matched against
// the GeoNames cities500 gazetteer: same country (or US state), same spelling with each "?"
// standing for one non-ASCII letter, and, among those, the town whose distance from the
// epicentre best agrees with the "N km" in the description. Unmatched names are left as they are.
//
// Input:  data/raw/{year}.csv, data/geonames/{cities500.txt, countryInfo.txt, admin1CodesASCII.txt}
//         (https://download.geonames.org/export/dump/, CC BY 4.0)
// Output: scripts/data/place-fixes.json  { "P?hala, Hawaii": "Pāhala, Hawaii", ... }
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseCsv } from "./csv.ts";

const RAW = join(import.meta.dirname, "../../data/raw");
const GEO = join(import.meta.dirname, "../../data/geonames");
const OUT = join(import.meta.dirname, "place-fixes.json");

const R = 6371;
const rad = Math.PI / 180;
const km = (a: number, b: number, c: number, d: number) => {
  const h = Math.sin(((c - a) * rad) / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((d - b) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Region (the text after the last comma) -> GeoNames country code, and US state -> admin1 code.
const countries = new Map<string, string>();
for (const line of (await readFile(join(GEO, "countryInfo.txt"), "utf8")).split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const f = line.split("\t");
  countries.set(f[4], f[0]);
}
// Names USGS spells differently from GeoNames.
for (const [k, v] of Object.entries({ "Burma (Myanmar)": "MM", Burma: "MM", "Congo": "CG", "Macedonia": "MK", "Czech Republic": "CZ", "Ivory Coast": "CI", "East Timor": "TL", Swaziland: "SZ" })) countries.set(k, v);
const states = new Map<string, string>();
for (const line of (await readFile(join(GEO, "admin1CodesASCII.txt"), "utf8")).split("\n")) {
  const f = line.split("\t");
  if (f[0]?.startsWith("US.")) states.set(f[1], f[0].slice(3));
}

type Town = { name: string; ascii: string; alt: string[]; lat: number; lon: number; pop: number };
const byCountry = new Map<string, Town[]>();
const byState = new Map<string, Town[]>();
for (const line of (await readFile(join(GEO, "cities500.txt"), "utf8")).split("\n")) {
  const f = line.split("\t");
  if (f.length < 15) continue;
  const t: Town = { name: f[1], ascii: f[2], alt: f[3] ? f[3].split(",") : [], lat: Number(f[4]), lon: Number(f[5]), pop: Number(f[14]) || 0 };
  (byCountry.get(f[8]) ?? byCountry.set(f[8], []).get(f[8])!).push(t);
  if (f[8] === "US") (byState.get(f[10]) ?? byState.set(f[10], []).get(f[10])!).push(t);
}

// Every broken "name, region" with one sample event: its coordinates and stated distance.
type Sample = { lat: number; lon: number; dist: number };
const broken = new Map<string, Sample[]>();
for (const f of (await readdir(RAW)).filter((f) => /^\d{4}\.csv$/.test(f))) {
  for (const r of parseCsv(await readFile(join(RAW, f), "utf8"))) {
    if (!r.place?.includes("?")) continue;
    const m = /^(\d+) km [NSEW]{1,3} of (.+)$/.exec(r.place);
    const key = m ? m[2] : r.place;
    const list = broken.get(key) ?? broken.set(key, []).get(key)!;
    if (list.length < 5) list.push({ lat: Number(r.latitude), lon: Number(r.longitude), dist: m ? Number(m[1]) : NaN });
  }
}

const esc = (s: string) => s.replace(/[.*+^${}()|[\]\\]/g, "\\$&");
const fixes: Record<string, string> = {};
let unmatched = 0;
for (const [key, samples] of broken) {
  const cut = key.lastIndexOf(", ");
  const name = cut >= 0 ? key.slice(0, cut) : key;
  const region = cut >= 0 ? key.slice(cut + 2) : "";
  if (!name.includes("?")) {
    unmatched++;
    continue;
  }
  const code = countries.get(region);
  const state = states.get(region);
  const pool = state ? byState.get(state) : code ? byCountry.get(code) : [...byCountry.values()].flat();
  // Current GeoNames name first; then its alternate names (GeoNames sometimes drops diacritics it once
  // had); last, the plain ASCII spelling, which at least reads better than "?".
  const re = new RegExp(`^${esc(name).replace(/\?/g, "[^\\x00-\\x7f]")}$`, "u");
  const reAscii = new RegExp(`^${esc(name).replace(/\?/g, "[A-Za-z']{0,2}")}$`, "u");
  const passes: [(t: Town) => boolean, (t: Town) => string][] = [
    [(t) => re.test(t.name), (t) => t.name],
    [(t) => t.alt.some((a) => re.test(a)), (t) => t.alt.find((a) => re.test(a))!],
    [(t) => reAscii.test(t.ascii), (t) => t.ascii],
  ];
  let hits: Town[] = [];
  let spell: (t: Town) => string = (t) => t.name;
  for (const [test, pick] of passes) {
    hits = (pool ?? []).filter(test);
    spell = pick;
    if (hits.length) break;
  }
  if (!hits.length) {
    unmatched++;
    continue;
  }
  // Mean error between each sample's stated distance and the candidate's actual distance.
  const score = (t: Town) => {
    const errs = samples.filter((s) => Number.isFinite(s.dist)).map((s) => Math.abs(km(s.lat, s.lon, t.lat, t.lon) - s.dist));
    return errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : -Math.log10(t.pop + 1);
  };
  const best = hits.map((t) => ({ t, s: score(t) })).sort((a, b) => a.s - b.s)[0];
  // A stated distance that doesn't agree within 30 km means this probably isn't the town USGS meant.
  if (samples.some((s) => Number.isFinite(s.dist)) && best.s > 30) {
    unmatched++;
    continue;
  }
  fixes[key] = region ? `${spell(best.t)}, ${region}` : spell(best.t);
}

const sorted = Object.fromEntries(Object.entries(fixes).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(OUT, JSON.stringify(sorted, null, 1) + "\n");
console.log(`${broken.size} broken names, ${Object.keys(fixes).length} repaired, ${unmatched} left as they are`);
