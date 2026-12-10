import { describe, expect, it } from "vitest";
import { parseFeature } from "./feeds";

const good = {
  id: "us7000abcd",
  properties: { time: 1_700_000_000_000, updated: 1_700_000_100_000, mag: 5.1, magType: "mww", place: "121 km WNW of Hihifo, Tonga", status: "reviewed", tsunami: 0, sig: 400, type: "earthquake" },
  geometry: { coordinates: [-174.9, -15.5, 10] },
};

describe("parseFeature", () => {
  it("parses a valid USGS feature", () => {
    const e = parseFeature(good, 42)!;
    expect(e.id).toBe("us7000abcd");
    expect([e.lat, e.lon, e.depth]).toEqual([-15.5, -174.9, 10]);
    expect(e.mag).toBe(5.1);
    expect(e.firstSeen).toBe(42);
    expect(e.tsunami).toBe(false);
  });
  it("keeps events whose magnitude isn't computed yet", () => {
    expect(parseFeature({ ...good, properties: { ...good.properties, mag: null } }, 0)!.mag).toBeNull();
  });
  it("rejects malformed records rather than guessing", () => {
    expect(parseFeature(null, 0)).toBeNull();
    expect(parseFeature({ ...good, geometry: { coordinates: [200, 10, 5] } }, 0)).toBeNull();
    expect(parseFeature({ ...good, geometry: { coordinates: [1, 2] } }, 0)).toBeNull();
    expect(parseFeature({ ...good, properties: { ...good.properties, time: "yesterday" } }, 0)).toBeNull();
  });
});
