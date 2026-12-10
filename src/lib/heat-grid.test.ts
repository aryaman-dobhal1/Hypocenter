import { describe, expect, it } from "vitest";
import { addEvent, blur, equivalentMagnitude, heatColour, HEAT_H, HEAT_W } from "./heat-grid";

describe("heat grid", () => {
  it("sums energy so two M6 equal one M6.2", () => {
    const g = new Float32Array(HEAT_W * HEAT_H);
    addEvent(g, 10.1, 20.1, 6);
    addEvent(g, 10.2, 20.2, 6);
    const cell = Math.floor(((10.1 + 90) / 180) * HEAT_H) * HEAT_W + Math.floor(((20.1 + 180) / 360) * HEAT_W);
    expect(equivalentMagnitude(g[cell])).toBeCloseTo(6 + Math.log10(2) / 1.5, 4);
  });

  it("blur keeps the total and wraps across the antimeridian", () => {
    const g = new Float32Array(HEAT_W * HEAT_H);
    addEvent(g, 0, 179.9, 5);
    const b = blur(g, 2);
    const total = (a: Float32Array) => a.reduce((s, v) => s + v, 0);
    expect(total(b) / total(g)).toBeCloseTo(1, 4);
    const row = Math.floor((90 / 180) * HEAT_H) * HEAT_W;
    expect(b[row + 1]).toBeGreaterThan(0);
  });

  it("leaves empty cells transparent", () => {
    expect(heatColour(equivalentMagnitude(0))[3]).toBe(0);
    expect(heatColour(9)[3]).toBe(255);
  });
});
