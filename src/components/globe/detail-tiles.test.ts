import { describe, expect, it } from "vitest";
import { planRect, pxPerDeg } from "./detail-tiles";

const plan = (dist: number, prevZ = 0, wasOn = false) => planRect(30, 90, dist, 34, 16 / 9, 1600, 2240, 1260, prevZ, wasOn);

describe("planRect", () => {
  it("stays off from orbit and turns on close in", () => {
    expect(plan(4.3)).toBeNull();
    expect(plan(1.3)).not.toBeNull();
  });

  it("has a margin between turning on and off, so it does not flicker at the threshold", () => {
    let on = 0;
    for (let d = 3; d > 1.2; d -= 0.01) if (plan(d)) { on = d; break; }
    expect(on).toBeGreaterThan(0);
    // Just beyond the turn-on distance it stays on while already on.
    expect(plan(on + 0.05)).toBeNull();
    expect(plan(on + 0.05, 4, true)).not.toBeNull();
  });

  it("keeps the current level through small zoom changes", () => {
    const a = plan(1.2)!;
    const b = plan(1.2 * 0.995 + 0.005, a.z, true)!;
    expect(b.z).toBe(a.z);
  });

  it("covers the view and never exceeds the finest level", () => {
    const r = plan(1.04)!;
    expect(r.z).toBeLessThanOrEqual(7);
    expect(r.latSpan).toBeCloseTo(1260 / pxPerDeg(r.z));
  });
});
