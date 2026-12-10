import { describe, expect, it } from "vitest";
import { amplitudeRatio, depthClass, energyRatio, faultingStyle, momentFromMw, mwFromMoment } from "./seismo";

describe("magnitude relations", () => {
  it("moment and Mw are inverses", () => {
    expect(mwFromMoment(momentFromMw(9.1))).toBeCloseTo(9.1, 10);
  });
  it("Tōhoku's USGS scalar moment gives Mw ≈ 9.1", () => {
    expect(mwFromMoment(5.592e22)).toBeCloseTo(9.1, 1);
  });
  it("one magnitude unit is ~31.6× energy and 10× amplitude", () => {
    expect(energyRatio(7, 6)).toBeCloseTo(31.62, 1);
    expect(energyRatio(8, 6)).toBeCloseTo(1000, 5);
    expect(amplitudeRatio(7, 6)).toBeCloseTo(10);
  });
});

describe("depthClass", () => {
  it("uses the USGS boundaries", () => {
    expect(depthClass(10)).toBe("shallow");
    expect(depthClass(69.9)).toBe("shallow");
    expect(depthClass(70)).toBe("intermediate");
    expect(depthClass(300)).toBe("deep");
  });
});

describe("faultingStyle", () => {
  it("classifies rake", () => {
    expect(faultingStyle(90, 30)).toBe("Thrust");
    expect(faultingStyle(90, 60)).toBe("Reverse");
    expect(faultingStyle(-90)).toBe("Normal");
    expect(faultingStyle(0)).toMatch(/Strike-slip/);
    expect(faultingStyle(180)).toMatch(/Strike-slip/);
    expect(faultingStyle(45)).toBe("Oblique reverse");
  });
});
