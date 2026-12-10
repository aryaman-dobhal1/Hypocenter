import { describe as group, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildPool, describe, kinds, type CatalogLike } from "./discovery";
import { FLAG_ISC } from "./catalog/format";
import type { PlatesData } from "./plates";

const plates: PlatesData = JSON.parse(readFileSync(join(__dirname, "../../public/data/plates.json"), "utf8"));

function catalog(rows: [day: number, lat: number, lon: number, depth: number, mag: number, flags?: number][]): CatalogLike {
  const n = rows.length;
  const c = { years: [{ start: 0, count: n, loaded: true }], day: new Float32Array(n), lat: new Float32Array(n), lon: new Float32Array(n), depth: new Float32Array(n), mag: new Float32Array(n), flags: new Uint8Array(n) };
  rows.forEach(([d, la, lo, z, m, f = 0], i) => {
    c.day[i] = d;
    c.lat[i] = la;
    c.lon[i] = lo;
    c.depth[i] = z;
    c.mag[i] = m;
    c.flags[i] = f;
  });
  return c;
}

group("discovery", () => {
  const rows: [number, number, number, number, number, number?][] = [
    [100, -20, -178, 620, 6.1], // deep, Tonga
    [200, 19.4, -155.3, 10, 6.9], // Hawaii: intraplate
    [300, 38.3, 142.4, 29, 9.1], // great
    [400, 85, 90, 10, 5.2], // polar
    [500, 30, 80, 600, 5, FLAG_ISC], // ISC events are ignored
  ];
  // Thirty events right after the M9.1, close by: a sequence.
  for (let k = 0; k < 30; k++) rows.splice(3 + k, 0, [300.1 + k * 0.1, 38.3 + k * 0.01, 142.4, 20, 5]);
  const c = catalog(rows.sort((a, b) => a[0] - b[0]));
  const pool = buildPool(c, plates);

  it("finds each kind from the data", () => {
    expect(pool.deep).toHaveLength(1);
    expect(pool.great).toHaveLength(1);
    expect(pool.polar).toHaveLength(1);
    expect(pool.intraplate.map((e) => c.lat[e.index])).toContain(Float32Array.of(19.4)[0]);
    expect(pool.sequence[0].followers).toBe(30);
    expect(kinds(pool)).toEqual(["deep", "intraplate", "great", "sequence", "polar"]);
  });

  it("states computed numbers in the reason", () => {
    expect(describe(c, pool, "deep", 0, plates).reason).toContain("620 km down");
    expect(describe(c, pool, "sequence", 0, plates).reason).toContain("30 M4.5+ earthquakes followed");
    expect(describe(c, pool, "great", 0, plates).reason).toContain("1,413 times");
  });
});
