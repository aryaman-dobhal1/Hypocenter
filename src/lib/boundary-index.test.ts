import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildBoundaryIndex, nearestBoundaryExact, nearestBoundaryFast } from "./boundary-index";
import type { PlatesData } from "./plates";

const plates: PlatesData = JSON.parse(readFileSync(join(__dirname, "../../public/data/plates.json"), "utf8"));

describe("nearestBoundaryFast", () => {
  it("matches a full scan nearby and stays within a few per cent far away", () => {
    const idx = buildBoundaryIndex(plates);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 300; k++) {
      const lat = rand() * 170 - 85;
      const lon = rand() * 360 - 180;
      const fast = nearestBoundaryFast(idx, lat, lon)!;
      const exact = nearestBoundaryExact(plates, lat, lon)!;
      expect(fast.km).toBeGreaterThanOrEqual(exact.km - 1e-6);
      if (exact.km < 1500) expect(fast.km).toBeCloseTo(exact.km, 3);
      else expect(fast.km / exact.km).toBeLessThan(1.05);
    }
  });

  it("puts Hawaii far from any boundary", () => {
    const idx = buildBoundaryIndex(plates);
    expect(nearestBoundaryFast(idx, 19.4, -155.3)!.km).toBeGreaterThan(2500);
    expect(nearestBoundaryExact(plates, 19.4, -155.3)!.km).toBeGreaterThan(2500);
  });
});
