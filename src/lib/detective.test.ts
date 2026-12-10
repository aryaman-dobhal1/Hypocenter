import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CASES, depthByLon, inBox, lonLabel, median } from "./detective";
import type { CatalogLike } from "./discovery";
import type { PlatesData } from "./plates";

const plates: PlatesData = JSON.parse(readFileSync(join(__dirname, "../../public/data/plates.json"), "utf8"));

function catalog(rows: [lat: number, lon: number, depth: number, mag: number][]): CatalogLike {
  const n = rows.length;
  const c = { years: [{ start: 0, count: n, loaded: true }], day: new Float32Array(n), lat: new Float32Array(n), lon: new Float32Array(n), depth: new Float32Array(n), mag: new Float32Array(n), flags: new Uint8Array(n) };
  rows.forEach(([la, lo, z, m], i) => {
    c.day[i] = 10000 + i;
    c.lat[i] = la;
    c.lon[i] = lo;
    c.depth[i] = z;
    c.mag[i] = m;
  });
  return c;
}

describe("detective helpers", () => {
  it("handles boxes across the antimeridian", () => {
    const b = { minLat: -30, maxLat: -10, minLon: 172, maxLon: -170 };
    expect(inBox(b, -20, 179)).toBe(true);
    expect(inBox(b, -20, -175)).toBe(true);
    expect(inBox(b, -20, 0)).toBe(false);
  });

  it("labels longitudes and takes medians", () => {
    expect(lonLabel(-181)).toBe("179°E");
    expect(lonLabel(-73)).toBe("73°W");
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("finds depth growing inland", () => {
    const c = catalog([
      [-20, -72, 30, 5],
      [-20, -69, 120, 5],
      [-20, -66, 220, 5],
    ]);
    expect(depthByLon(c, [0, 1, 2], [-73, -70, -67, -64]).map((b) => b.value)).toEqual([30, 120, 220]);
  });
});

describe("cases", () => {
  const c = catalog([
    [-22, -70, 40, 8.1],
    [-20, -178, 600, 6],
    [19.4, -155.3, 8, 6.9],
    [0, -25, 10, 6.2],
    [30, 85, 15, 7.8],
  ]);

  it("every step produces evidence from the data and PB2002", () => {
    for (const k of CASES) {
      expect(k.conclusion.choices.filter((ch) => ch.correct)).toHaveLength(1);
      for (const s of k.steps) {
        const e = s.evidence(c, plates);
        expect(e.facts.length + (e.bars?.items.length ?? 0)).toBeGreaterThan(0);
        for (const f of e.facts) expect(f.value).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });

  it("finds the plate boundaries the cases rely on", () => {
    const facts = CASES.flatMap((k) => k.steps.map((s) => s.evidence(c, plates))).flatMap((e) => e.facts);
    const rate = (label: string) => facts.find((f) => f.label.startsWith(label))!.value;
    expect(rate("Mean convergence rate")).toMatch(/^[1-9]\d* mm a year$/);
    expect(rate("Pacific–Tonga convergence")).toMatch(/^[1-9]\d* mm a year$/);
    expect(rate("Spreading rate")).toMatch(/^\d+ to \d+ mm a year$/);
  });
});
