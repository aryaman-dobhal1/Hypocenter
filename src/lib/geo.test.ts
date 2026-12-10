import { describe, expect, it } from "vitest";
import { destination, distanceKm, parseCoordinates, sectionPlaneNormal, toLatLon, toVec } from "./geo";

describe("toVec / toLatLon", () => {
  it("round-trips coordinates", () => {
    for (const [lat, lon] of [
      [0, 0],
      [38.3, 142.4],
      [-33.5, -70.6],
      [89, 179],
      [-60, -179.5],
    ]) {
      const p = toLatLon(...toVec(lat, lon));
      expect(p.lat).toBeCloseTo(lat, 6);
      expect(p.lon).toBeCloseTo(lon, 6);
    }
  });
  it("puts the north pole on +y and keeps unit length", () => {
    expect(toVec(90, 0)[1]).toBeCloseTo(1);
    expect(Math.hypot(...toVec(12, 34))).toBeCloseTo(1);
  });
});

describe("distanceKm", () => {
  it("matches known great-circle distances", () => {
    expect(distanceKm(0, 0, 0, 1)).toBeCloseTo(111.19, 1);
    // Tokyo to Delhi ≈ 5,840 km
    expect(distanceKm(35.68, 139.69, 28.61, 77.21)).toBeGreaterThan(5800);
    expect(distanceKm(35.68, 139.69, 28.61, 77.21)).toBeLessThan(5900);
  });
});

describe("sectionPlaneNormal", () => {
  it("is perpendicular to the profile point", () => {
    const n = sectionPlaneNormal(38.5, 141.5, 285);
    const p = toVec(38.5, 141.5);
    expect(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]).toBeCloseTo(0, 9);
    expect(Math.hypot(...n)).toBeCloseTo(1);
  });
});

describe("parseCoordinates", () => {
  it("accepts signed and hemisphere forms", () => {
    expect(parseCoordinates("38.3, 142.4")).toEqual({ lat: 38.3, lon: 142.4 });
    expect(parseCoordinates("33.5S 70.6W")).toEqual({ lat: -33.5, lon: -70.6 });
    expect(parseCoordinates("-33.5 -70.6")).toEqual({ lat: -33.5, lon: -70.6 });
  });
  it("rejects text and out-of-range values", () => {
    expect(parseCoordinates("Japan")).toBeNull();
    expect(parseCoordinates("95, 10")).toBeNull();
  });
});

describe("destination", () => {
  it("travels the requested distance on the requested bearing", () => {
    const north = destination(0, 0, 0, 111.195);
    expect(north.lat).toBeCloseTo(1, 3);
    expect(north.lon).toBeCloseTo(0, 6);
    const east = destination(0, 179.5, 90, 111.195);
    expect(east.lon).toBeCloseTo(-179.5, 3);
    const p = destination(28.6, 77.2, 37, 900);
    expect(distanceKm(28.6, 77.2, p.lat, p.lon)).toBeCloseTo(900, 3);
  });
});
