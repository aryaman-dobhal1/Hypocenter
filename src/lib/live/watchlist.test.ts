import { describe, expect, it } from "vitest";
import { eventsNear, parseWatchlist, watchHits, type WatchPlace } from "./watchlist";
import type { LiveEvent } from "./feeds";

const tokyo: WatchPlace = { id: "a", name: "Tokyo", lat: 35.68, lon: 139.69, radiusKm: 250 };
const ev = (id: string, lat: number, lon: number, time = 0): LiveEvent =>
  ({ id, time, updated: time, firstSeen: time, lat, lon, depth: 10, mag: 4, magType: "mb", place: id, url: "", status: "reviewed", tsunami: false, alert: null }) as LiveEvent;

describe("watchlist", () => {
  it("drops malformed stored entries", () => {
    expect(parseWatchlist("not json")).toEqual([]);
    expect(parseWatchlist(JSON.stringify([tokyo, { ...tokyo, lat: 200 }, { name: "x" }, null]))).toEqual([tokyo]);
  });
  it("finds events inside the radius, newest first", () => {
    const near = eventsNear(tokyo, [ev("sendai", 38.27, 140.87, 1), ev("chiba", 35.6, 140.1, 2), ev("osaka", 34.69, 135.5, 3)]);
    expect(near.map((e) => e.id)).toEqual(["chiba"]);
    expect(watchHits([tokyo], [ev("chiba", 35.6, 140.1)])[0].km).toBeLessThan(50);
  });
});
