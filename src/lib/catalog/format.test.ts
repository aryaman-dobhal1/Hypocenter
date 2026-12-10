import { describe, expect, it } from "vitest";
import { decodeColumns, encodeColumns, FLAG_FIXED_DEPTH, FLAG_ISC, FLAG_REVIEWED, likelyFixedDepth, regionOf, type Row } from "./format";

const row = (p: Partial<Row>): Row => ({
  time: Date.UTC(2011, 2, 11, 5, 46, 24),
  lat: 38.297,
  lon: 142.373,
  depth: 29,
  mag: 9.1,
  region: 3,
  magClass: 0,
  reviewed: true,
  earthquake: true,
  fixedDepth: false,
  id: "x",
  place: "",
  magType: "mww",
  ...p,
});

describe("packed catalogue", () => {
  it("round-trips values and flags", () => {
    const bytes = encodeColumns([row({}), row({ mag: 4.56, isc: true, reviewed: false, fixedDepth: true, depth: 10 })]);
    const c = decodeColumns(bytes.buffer as ArrayBuffer);
    expect(c.count).toBe(2);
    expect(c.time[0]).toBe(Date.UTC(2011, 2, 11, 5, 46, 24) / 1000);
    expect(c.lat[0]).toBeCloseTo(38.297, 4);
    expect(c.mag[0]).toBe(910);
    expect(c.mag[1]).toBe(456);
    expect(c.flags[0] & FLAG_REVIEWED).toBeTruthy();
    expect(c.flags[1] & FLAG_ISC).toBeTruthy();
    expect(c.flags[1] & FLAG_FIXED_DEPTH).toBeTruthy();
    expect(c.flags[1] & FLAG_REVIEWED).toBeFalsy();
  });
  it("rejects truncated or foreign files", () => {
    const bytes = encodeColumns([row({})]);
    expect(() => decodeColumns(bytes.buffer.slice(0, bytes.length - 1) as ArrayBuffer)).toThrow(/truncated/);
    expect(() => decodeColumns(new ArrayBuffer(16))).toThrow();
  });
});

describe("likelyFixedDepth", () => {
  it("flags default depths without an uncertainty", () => {
    expect(likelyFixedDepth(10, null)).toBe(true);
    expect(likelyFixedDepth(33, 0)).toBe(true);
    expect(likelyFixedDepth(10, 1.8)).toBe(false);
    expect(likelyFixedDepth(12.4, null)).toBe(false);
  });
});

describe("regionOf", () => {
  it("strips distance prefixes and normalises US states", () => {
    expect(regionOf("7 km ENE of Carhuamayo, Peru")).toBe("Peru");
    expect(regionOf("16 km E of Coso Junction, CA")).toBe("California");
    expect(regionOf("South Sandwich Islands region")).toBe("South Sandwich Islands");
  });
});
