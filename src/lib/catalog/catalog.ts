// Browser-side catalogue: the USGS M4.5+ events since 1975, streamed year by year from
// /data/catalog/ into dense typed arrays in time order. GPU buffers are built straight from
// these arrays (see components/globe/quake-points.tsx), so loading a year is one copy.
import { decodeColumns, FLAG_FIXED_DEPTH, FLAG_ISC, FLAG_NOT_EARTHQUAKE, FLAG_REVIEWED, MAG_FAMILIES, type Columns } from "./format";
import { toVec } from "../geo";

export type CatalogIndex = {
  version: number;
  source: string;
  sourceUrl: string;
  licence: string;
  fetchedAt: string;
  minMagnitude: number;
  majorMagnitude: number;
  firstYear: number;
  lastYear: number;
  total: number;
  majorCount: number;
  years: { year: number; count: number; usgs: number; isc: number; bytes: number; query: string; iscQuery: string }[];
  regions: string[];
  india: {
    source: string;
    citation: string;
    box: { minlatitude: number; maxlatitude: number; minlongitude: number; maxlongitude: number };
    events: number;
    droppedAsDuplicates: number;
    droppedWithoutMagnitude: number;
    fetchedAt: string;
  };
};

export type Strings = { ids: string[]; places: string[]; magTypes: string[]; authors: string[] };

export type Filter = { minMag: number; maxMag: number; minDepth: number; maxDepth: number; region: number | null; isc: boolean };
export const NO_FILTER: Filter = { minMag: 0, maxMag: 10, minDepth: -10, maxDepth: 1000, region: null, isc: true };

export type EventDetail = {
  index: number;
  id: string;
  url: string;
  time: number; // ms
  lat: number;
  lon: number;
  depth: number;
  depthLikelyFixed: boolean;
  mag: number;
  magType: string;
  magFamily: string;
  place: string;
  region: string;
  reviewed: boolean | null;
  earthquake: boolean;
  source: "USGS ComCat" | "ISC Bulletin";
  author: string | null;
};

export type WindowStats = {
  count: number;
  isc: number;
  strong: number; // M6+
  strongest: number; // index, -1 if none
  meanMag: number;
  topRegion: string | null;
  topRegionCount: number;
  perDay: number;
  /** Counts by magnitude: under 4.5, 4.5–5, 5–6, 6–7, 7 and above. */
  magBins: [number, number, number, number, number];
  /** Counts by USGS depth class: shallow (0–70 km), intermediate (70–300), deep (300+). */
  depthBins: [number, number, number];
};

type Listener = (e: { year: number; start: number; count: number }) => void;

export class Catalog {
  index!: CatalogIndex;
  total = 0;
  day!: Float32Array;
  lat!: Float32Array;
  lon!: Float32Array;
  depth!: Float32Array;
  mag!: Float32Array;
  region!: Uint16Array;
  flags!: Uint8Array;
  dir!: Float32Array;
  secs!: Uint32Array;
  /** Per year: offset into the arrays, count, loaded. */
  years: { year: number; start: number; count: number; loaded: boolean }[] = [];
  loadedCount = 0;
  private listeners = new Set<Listener>();
  private strings = new Map<number, Promise<Strings>>();
  /** Monthly event counts from 1975, filled in as years load (for the timeline histogram). */
  monthly!: Uint32Array;
  /** Same, USGS M4.5+ events only (the intro counter). */
  monthlyUsgs!: Uint32Array;
  monthlyMax!: Float32Array;

  constructor(index: CatalogIndex) {
    this.index = index;
    this.total = index.total;
    const n = index.total;
    this.day = new Float32Array(n);
    this.lat = new Float32Array(n);
    this.lon = new Float32Array(n);
    this.depth = new Float32Array(n);
    this.mag = new Float32Array(n);
    this.region = new Uint16Array(n);
    this.flags = new Uint8Array(n);
    this.dir = new Float32Array(n * 3);
    this.secs = new Uint32Array(n);
    let start = 0;
    for (const y of index.years) {
      this.years.push({ year: y.year, start, count: y.count, loaded: false });
      start += y.count;
    }
    const months = (index.lastYear - index.firstYear + 1) * 12;
    this.monthly = new Uint32Array(months);
    this.monthlyUsgs = new Uint32Array(months);
    this.monthlyMax = new Float32Array(months);
  }

  on(fn: Listener) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  get ready() {
    return this.loadedCount === this.years.length;
  }

  /** Streams every year, newest first, a few at a time. */
  async loadAll(concurrency = 4, signal?: AbortSignal) {
    const queue = [...this.years].filter((y) => !y.loaded).reverse();
    const worker = async () => {
      for (let y = queue.shift(); y; y = queue.shift()) {
        if (signal?.aborted) return;
        await this.loadYear(y.year, signal);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
  }

  async loadYear(year: number, signal?: AbortSignal) {
    const y = this.years.find((v) => v.year === year);
    if (!y || y.loaded) return;
    const res = await fetch(`/data/catalog/${year}.bin`, { signal });
    if (!res.ok) throw new Error(`Could not load the ${year} catalogue (HTTP ${res.status})`);
    const c = decodeColumns(await res.arrayBuffer());
    if (c.count !== y.count) throw new Error(`The ${year} catalogue file does not match the index`);
    this.ingest(y.start, c);
    y.loaded = true;
    this.loadedCount++;
    for (const fn of this.listeners) fn({ year, start: y.start, count: y.count });
  }

  private ingest(start: number, c: Columns) {
    const first = this.index.firstYear;
    for (let i = 0; i < c.count; i++) {
      const g = start + i;
      const s = c.time[i];
      this.secs[g] = s;
      this.day[g] = s / 86400;
      this.lat[g] = c.lat[i];
      this.lon[g] = c.lon[i];
      this.depth[g] = c.depth[i];
      this.mag[g] = c.mag[i] / 100;
      this.region[g] = c.region[i];
      this.flags[g] = c.flags[i];
      const v = toVec(c.lat[i], c.lon[i]);
      this.dir[g * 3] = v[0];
      this.dir[g * 3 + 1] = v[1];
      this.dir[g * 3 + 2] = v[2];
      const d = new Date(s * 1000);
      const m = (d.getUTCFullYear() - first) * 12 + d.getUTCMonth();
      if (m >= 0 && m < this.monthly.length) {
        this.monthly[m]++;
        if ((c.flags[i] & FLAG_ISC) === 0) this.monthlyUsgs[m]++;
        if (this.mag[g] > this.monthlyMax[m]) this.monthlyMax[m] = this.mag[g];
      }
    }
  }

  /** Loaded index ranges [start, end) whose events fall in [d0, d1). */
  *ranges(d0: number, d1: number): Generator<[number, number]> {
    for (const y of this.years) {
      if (!y.loaded || y.count === 0) continue;
      const a = y.start;
      const b = y.start + y.count;
      if (this.day[b - 1] < d0 || this.day[a] >= d1) continue;
      yield [this.lowerBound(a, b, d0), this.lowerBound(a, b, d1)];
    }
  }

  private lowerBound(a: number, b: number, d: number) {
    let lo = a;
    let hi = b;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.day[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  passes(i: number, f: Filter) {
    const m = this.mag[i];
    const z = this.depth[i];
    return m >= f.minMag && m <= f.maxMag && z >= f.minDepth && z <= f.maxDepth && (f.region === null || this.region[i] === f.region) && (f.isc || (this.flags[i] & FLAG_ISC) === 0);
  }

  stats(d0: number, d1: number, f: Filter): WindowStats {
    let count = 0;
    let isc = 0;
    let strong = 0;
    let strongest = -1;
    let sum = 0;
    const magBins: WindowStats["magBins"] = [0, 0, 0, 0, 0];
    const depthBins: WindowStats["depthBins"] = [0, 0, 0];
    const byRegion = new Map<number, number>();
    for (const [a, b] of this.ranges(d0, d1)) {
      for (let i = a; i < b; i++) {
        if (!this.passes(i, f)) continue;
        count++;
        if (this.flags[i] & FLAG_ISC) isc++;
        const m = this.mag[i];
        sum += m;
        if (m >= 6) strong++;
        magBins[m < 4.5 ? 0 : m < 5 ? 1 : m < 6 ? 2 : m < 7 ? 3 : 4]++;
        const z = this.depth[i];
        depthBins[z < 70 ? 0 : z < 300 ? 1 : 2]++;
        if (strongest < 0 || m > this.mag[strongest]) strongest = i;
        const r = this.region[i];
        byRegion.set(r, (byRegion.get(r) ?? 0) + 1);
      }
    }
    let top: number | null = null;
    let topCount = 0;
    for (const [r, n] of byRegion) if (n > topCount) [top, topCount] = [r, n];
    const days = Math.max(1, d1 - d0);
    return {
      count,
      isc,
      strong,
      strongest,
      meanMag: count ? sum / count : 0,
      topRegion: top === null ? null : this.index.regions[top],
      topRegionCount: topCount,
      perDay: count / days,
      magBins,
      depthBins,
    };
  }

  /** Visible events (by window and filter) ranked by magnitude, for lists. */
  top(d0: number, d1: number, f: Filter, limit: number): number[] {
    const out: number[] = [];
    for (const [a, b] of this.ranges(d0, d1)) for (let i = a; i < b; i++) if (this.passes(i, f)) out.push(i);
    out.sort((x, y) => this.mag[y] - this.mag[x] || this.day[y] - this.day[x]);
    return out.slice(0, limit);
  }

  /** Nearest visible event to a unit direction within `maxAngle` radians. */
  nearest(v: [number, number, number], d0: number, d1: number, f: Filter, maxAngle: number): number {
    const minDot = Math.cos(maxAngle);
    let best = -1;
    let bestScore = -Infinity;
    for (const [a, b] of this.ranges(d0, d1)) {
      for (let i = a; i < b; i++) {
        const dt = this.dir[i * 3] * v[0] + this.dir[i * 3 + 1] * v[1] + this.dir[i * 3 + 2] * v[2];
        if (dt < minDot || !this.passes(i, f)) continue;
        // Prefer closer, then larger.
        const score = dt * 1000 + this.mag[i] * 0.002;
        if (score > bestScore) [best, bestScore] = [i, score];
      }
    }
    return best;
  }

  /** Nearest visible hypocentre to point `x` (inside the Earth) within the section band around plane normal `n`. */
  nearestInSection(x: [number, number, number], n: [number, number, number], halfWidth: number, d0: number, d1: number, f: Filter, maxDist: number): number {
    let best = -1;
    let bestD = maxDist * maxDist;
    for (const [a, b] of this.ranges(d0, d1)) {
      for (let i = a; i < b; i++) {
        const r = 1 - Math.max(this.depth[i], 0) / 6371;
        const px = this.dir[i * 3] * r;
        const py = this.dir[i * 3 + 1] * r;
        const pz = this.dir[i * 3 + 2] * r;
        const off = px * n[0] + py * n[1] + pz * n[2];
        if (Math.abs(off) > halfWidth) continue;
        // Distance measured in the section plane.
        const dx = px - off * n[0] - x[0];
        const dy = py - off * n[1] - x[1];
        const dz = pz - off * n[2] - x[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD && this.passes(i, f)) [best, bestD] = [i, d2];
      }
    }
    return best;
  }

  yearOf(i: number) {
    for (const y of this.years) if (i >= y.start && i < y.start + y.count) return y;
    return null;
  }

  stringsFor(year: number): Promise<Strings> {
    let p = this.strings.get(year);
    if (!p) {
      p = fetch(`/data/catalog/${year}.json`).then((r) => {
        if (!r.ok) throw new Error(`Could not load event names for ${year}`);
        return r.json() as Promise<Strings>;
      });
      p.catch(() => this.strings.delete(year));
      this.strings.set(year, p);
    }
    return p;
  }

  async describe(i: number): Promise<EventDetail> {
    const y = this.yearOf(i);
    if (!y) throw new Error("Unknown event");
    const s = await this.stringsFor(y.year);
    const k = i - y.start;
    const flags = this.flags[i];
    const id = s.ids[k];
    const isc = (flags & FLAG_ISC) !== 0;
    return {
      index: i,
      id,
      url: isc ? `https://www.isc.ac.uk/cgi-bin/web-db-run?event_id=${id}&out_format=ISF2&request=COMPREHENSIVE` : `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
      time: this.secs[i] * 1000,
      lat: this.lat[i],
      lon: this.lon[i],
      depth: this.depth[i],
      depthLikelyFixed: (flags & FLAG_FIXED_DEPTH) !== 0,
      mag: this.mag[i],
      magType: s.magTypes[k],
      magFamily: MAG_FAMILIES[flags & 7],
      place: s.places[k],
      region: this.index.regions[this.region[i]],
      reviewed: isc ? null : (flags & FLAG_REVIEWED) !== 0,
      earthquake: (flags & FLAG_NOT_EARTHQUAKE) === 0,
      source: isc ? "ISC Bulletin" : "USGS ComCat",
      author: isc ? s.authors?.[k] || null : null,
    };
  }

  /** Index of the event with this USGS id among loaded strings, scanning years near `hintDay` first. */
  async findById(id: string): Promise<number> {
    for (const y of [...this.years].reverse()) {
      if (!y.loaded) continue;
      const s = await this.stringsFor(y.year);
      const k = s.ids.indexOf(id);
      if (k >= 0) return y.start + k;
    }
    return -1;
  }
}

let shared: Promise<Catalog> | null = null;

/** The one catalogue instance for the page. Starts streaming years as soon as the index arrives. */
export function getCatalog(): Promise<Catalog> {
  if (!shared) {
    shared = fetch("/data/catalog/index.json")
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load the catalogue index (HTTP ${r.status})`);
        return r.json() as Promise<CatalogIndex>;
      })
      .then((index) => new Catalog(index));
    shared.catch(() => (shared = null));
  }
  return shared;
}
