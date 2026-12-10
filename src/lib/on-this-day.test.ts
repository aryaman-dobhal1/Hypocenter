import { describe, expect, it } from "vitest";
import { archiveAnniversaries, monthDay, sameMonthDay } from "./on-this-day";

describe("on this day", () => {
  it("reads UTC month and date", () => {
    expect(monthDay(Date.UTC(2011, 2, 11, 23, 59))).toEqual({ month: 2, date: 11 });
    expect(sameMonthDay(Date.UTC(2004, 11, 26, 0, 58), 11, 26)).toBe(true);
  });
  it("finds archive anniversaries", () => {
    expect(archiveAnniversaries(2, 11).map((a) => a.slug)).toContain("tohoku-2011");
    expect(archiveAnniversaries(0, 1)).toEqual([]);
  });
});
