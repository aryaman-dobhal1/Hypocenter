import { describe, expect, it } from "vitest";
import { aftershockRadiusKm, joinArchive, ruptureLengthKm } from "./data";
import { ARCHIVE } from "./events";

describe("aftershock search radius", () => {
  it("follows Wells & Coppersmith and stays within bounds", () => {
    expect(ruptureLengthKm(7)).toBeCloseTo(48.98, 1);
    expect(aftershockRadiusKm(6)).toBe(100);
    expect(aftershockRadiusKm(9.1)).toBe(585);
    expect(aftershockRadiusKm(9.5)).toBe(700);
  });
});

describe("joinArchive", () => {
  it("keeps editorial order by date and drops entries without a record", () => {
    const records = ARCHIVE.slice(0, 3).map((e, i) => ({ slug: e.slug, usgs: { time: 1000 - i } }) as never);
    const items = joinArchive(records);
    expect(items).toHaveLength(3);
    expect(items[0].record.usgs.time).toBeLessThan(items[2].record.usgs.time);
  });
});
