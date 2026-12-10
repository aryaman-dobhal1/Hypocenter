// Aggregates for the analytics page, computed in one pass over the loaded catalogue. USGS events only: the
// ISC small events cover one region down to ~M2.5 and would distort any global count.

import type { Catalog } from "@/lib/catalog/catalog";
import { FLAG_ISC } from "@/lib/catalog/format";
import { energyFromMagnitude } from "@/lib/seismo";

export const DEPTH_BIN_KM = 10;
export const DEPTH_MAX_KM = 700;

export type YearAgg = {
  year: number;
  loaded: boolean;
  count: number; // M4.5+
  m6: number;
  m7: number;
  energy: number; // J, estimated
  depthSum: number;
  /** Catalogue index of the largest event, or -1. */
  largest: number;
  largestMag: number;
  /** Event count per region index. */
  regions: Uint32Array;
};

export type Aggregates = {
  years: YearAgg[];
  /** Counts per DEPTH_BIN_KM bin from 0 to DEPTH_MAX_KM (last bin is DEPTH_MAX_KM and deeper). */
  depth: Uint32Array;
  complete: boolean;
};

export function aggregate(c: Catalog): Aggregates {
  const nRegions = c.index.regions.length;
  const depth = new Uint32Array(DEPTH_MAX_KM / DEPTH_BIN_KM + 1);
  const years: YearAgg[] = c.years.map((y) => {
    const a: YearAgg = { year: y.year, loaded: y.loaded, count: 0, m6: 0, m7: 0, energy: 0, depthSum: 0, largest: -1, largestMag: -1, regions: new Uint32Array(nRegions) };
    if (!y.loaded) return a;
    for (let i = y.start; i < y.start + y.count; i++) {
      if (c.flags[i] & FLAG_ISC) continue;
      const m = c.mag[i];
      if (m < 4.5) continue;
      a.count++;
      if (m >= 6) a.m6++;
      if (m >= 7) a.m7++;
      a.energy += energyFromMagnitude(m);
      const d = Math.max(0, c.depth[i]);
      a.depthSum += d;
      depth[Math.min(depth.length - 1, Math.floor(d / DEPTH_BIN_KM))]++;
      if (m > a.largestMag) [a.largest, a.largestMag] = [i, m];
      a.regions[c.region[i]]++;
    }
    return a;
  });
  return { years, depth, complete: c.ready };
}

export type PeriodStats = {
  from: number;
  to: number;
  years: number;
  count: number;
  perYear: number;
  m6PerYear: number;
  m7PerYear: number;
  energy: number;
  meanDepth: number;
  largest: number;
  topRegions: { region: number; count: number; share: number }[];
};

/** Statistics for whole calendar years from..to inclusive. The current year counts as the fraction elapsed. */
export function periodStats(agg: Aggregates, from: number, to: number, now: Date = new Date()): PeriodStats {
  const ys = agg.years.filter((y) => y.year >= from && y.year <= to);
  const thisYear = now.getUTCFullYear();
  const span = ys.reduce((t, y) => t + (y.year === thisYear ? (now.getTime() - Date.UTC(thisYear, 0, 1)) / (365.25 * 86_400_000) : 1), 0) || 1;
  const count = ys.reduce((t, y) => t + y.count, 0);
  const regions = new Map<number, number>();
  let largest = -1;
  let largestMag = -1;
  for (const y of ys) {
    y.regions.forEach((n, r) => n && regions.set(r, (regions.get(r) ?? 0) + n));
    if (y.largest >= 0 && y.largestMag > largestMag) [largest, largestMag] = [y.largest, y.largestMag];
  }
  const topRegions = [...regions.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([region, n]) => ({ region, count: n, share: count ? n / count : 0 }));
  return {
    from,
    to,
    years: span,
    count,
    perYear: count / span,
    m6PerYear: ys.reduce((t, y) => t + y.m6, 0) / span,
    m7PerYear: ys.reduce((t, y) => t + y.m7, 0) / span,
    energy: ys.reduce((t, y) => t + y.energy, 0),
    meanDepth: count ? ys.reduce((t, y) => t + y.depthSum, 0) / count : 0,
    largest,
    topRegions,
  };
}
