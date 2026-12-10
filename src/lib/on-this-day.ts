// "On this day": the largest catalogue earthquakes that fell on a given UTC calendar day in
// earlier years, plus archive anniversaries. USGS events only, so the list is global and even.

import type { Catalog } from "@/lib/catalog/catalog";
import { FLAG_ISC, FLAG_NOT_EARTHQUAKE } from "@/lib/catalog/format";
import { ARCHIVE, type ArchiveEntry } from "@/lib/archive/events";

/** UTC month (0–11) and date (1–31) of a timestamp. */
export function monthDay(ms: number) {
  const d = new Date(ms);
  return { month: d.getUTCMonth(), date: d.getUTCDate() };
}

/** True when `ms` falls on the given UTC month and date. */
export function sameMonthDay(ms: number, month: number, date: number) {
  const d = new Date(ms);
  return d.getUTCMonth() === month && d.getUTCDate() === date;
}

/**
 * Indices of the largest events on this calendar day in years before `beforeYear`, largest first,
 * at most one per year so one great sequence does not fill the list.
 */
export function largestOnDay(c: Catalog, month: number, date: number, beforeYear: number, limit = 6): number[] {
  const best: number[] = [];
  for (const y of c.years) {
    if (!y.loaded || y.year >= beforeYear) continue;
    const t0 = Date.UTC(y.year, month, date);
    // 29 February in a non-leap year rolls over to 1 March: skip that year.
    if (new Date(t0).getUTCDate() !== date) continue;
    const d0 = t0 / 86_400_000;
    let top = -1;
    for (let i = y.start; i < y.start + y.count; i++) {
      const day = c.day[i];
      if (day < d0 || day >= d0 + 1) continue;
      if (c.flags[i] & (FLAG_ISC | FLAG_NOT_EARTHQUAKE)) continue;
      if (top < 0 || c.mag[i] > c.mag[top]) top = i;
    }
    if (top >= 0) best.push(top);
  }
  return best.sort((a, b) => c.mag[b] - c.mag[a]).slice(0, limit);
}

/** Archive events whose anniversary is this calendar day. */
export function archiveAnniversaries(month: number, date: number, entries: ArchiveEntry[] = ARCHIVE): ArchiveEntry[] {
  return entries.filter((e) => sameMonthDay(Date.parse(`${e.search.start}T00:00:00Z`), month, date));
}
