// Distance to the nearest PB2002 plate boundary vertex. The fast search bins vertices into 2° cells
// and searches growing rings: exact within about 1,500 km, and never below the true distance beyond
// that (within a few per cent), so it is used to screen many events; the exact scan gives the number shown.
import { distanceKm } from "./geo";
import type { Boundary, PlatesData } from "./plates";

const CELL = 2;
const COLS = 360 / CELL;
const ROWS = 180 / CELL;

export type BoundaryIndex = { cells: Map<number, { b: Boundary; lat: number; lon: number }[]> };

export function buildBoundaryIndex(data: PlatesData): BoundaryIndex {
  const cells = new Map<number, { b: Boundary; lat: number; lon: number }[]>();
  for (const b of data.boundaries) {
    for (let i = 0; i < b.coords.length; i += 2) {
      const lon = b.coords[i];
      const lat = b.coords[i + 1];
      const r = Math.min(ROWS - 1, Math.max(0, Math.floor((lat + 90) / CELL)));
      const c = (((Math.floor((lon + 180) / CELL)) % COLS) + COLS) % COLS;
      const key = r * COLS + c;
      let list = cells.get(key);
      if (!list) cells.set(key, (list = []));
      list.push({ b, lat, lon });
    }
  }
  return { cells };
}

/** Nearest boundary vertex found by the ring search, and its distance in km. See the note at the top. */
export function nearestBoundaryFast(idx: BoundaryIndex, lat: number, lon: number): { boundary: Boundary; km: number } | null {
  const r0 = Math.floor((lat + 90) / CELL);
  const c0 = Math.floor((lon + 180) / CELL);
  const seen = new Set<number>();
  let best: Boundary | null = null;
  let bestKm = Infinity;
  for (let ring = 0; ring <= ROWS; ring++) {
    for (let r = r0 - ring; r <= r0 + ring; r++) {
      if (r < 0 || r >= ROWS) continue;
      // Columns narrow toward the poles: widen the span so it covers `ring` cells of distance.
      const cos = Math.max(0.03, Math.cos(((r * CELL - 90 + CELL / 2) * Math.PI) / 180));
      const span = Math.min(COLS / 2, Math.ceil((ring + 1) / cos));
      for (let dc = -span; dc <= span; dc++) {
        const key = r * COLS + ((((c0 + dc) % COLS) + COLS) % COLS);
        if (seen.has(key)) continue;
        seen.add(key);
        const list = idx.cells.get(key);
        if (!list) continue;
        for (const v of list) {
          const km = distanceKm(lat, lon, v.lat, v.lon);
          if (km < bestKm) [best, bestKm] = [v.b, km];
        }
      }
    }
    // Every cell not yet visited is at least `ring` cells (2° each, about 222 km) away.
    if (best && bestKm <= ring * CELL * 111.19) break;
  }
  return best ? { boundary: best, km: bestKm } : null;
}

/** Exact nearest boundary vertex by a full scan. Slow (tens of thousands of vertices): use for a handful of points. */
export function nearestBoundaryExact(data: PlatesData, lat: number, lon: number): { boundary: Boundary; km: number } | null {
  let best: Boundary | null = null;
  let bestKm = Infinity;
  for (const b of data.boundaries) {
    for (let i = 0; i < b.coords.length; i += 2) {
      const km = distanceKm(lat, lon, b.coords[i + 1], b.coords[i]);
      if (km < bestKm) [best, bestKm] = [b, km];
    }
  }
  return best ? { boundary: best, km: bestKm } : null;
}
