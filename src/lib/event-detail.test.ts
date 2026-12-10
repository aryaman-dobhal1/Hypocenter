import { describe, expect, it } from "vitest";
import { htmlToParagraphs, parseDetail } from "./event-detail";
import { splitPlace } from "@/components/live/feed";

const feature = {
  id: "us6000jllz",
  properties: {
    time: 1675646254000,
    updated: 1700000000000,
    mag: 7.8,
    magType: "mww",
    place: "Pazarcik earthquake, Kahramanmaras earthquake sequence",
    status: "reviewed",
    tsunami: 0,
    alert: "red",
    mmi: 10.2,
    felt: 3182,
    cdi: 9.1,
    sig: 2910,
    net: "us",
    products: {
      "moment-tensor": [{ properties: { "nodal-plane-1-strike": "228", "nodal-plane-1-dip": "89", "nodal-plane-1-rake": "-1", "nodal-plane-2-strike": "318", "nodal-plane-2-dip": "89", "nodal-plane-2-rake": "-179", "scalar-moment": "6.4e20" } }],
    },
  },
  geometry: { coordinates: [37.014, 37.226, 10] },
};

describe("event detail", () => {
  it("parses a USGS detail feature, mechanism included", () => {
    const d = parseDetail(feature)!;
    expect(d.mag).toBe(7.8);
    expect([d.lat, d.lon, d.depth]).toEqual([37.226, 37.014, 10]);
    expect(d.mechanismSource).toBe("moment tensor");
    expect(d.mechanism?.strike1).toBe(228);
    expect(d.mechanism?.scalarMoment).toBe(6.4e20);
    expect(d.alert).toBe("red");
  });
  it("rejects features without coordinates or time", () => {
    expect(parseDetail({ id: "x", properties: { time: 1 }, geometry: { coordinates: ["a", 1, 2] } })).toBeNull();
    expect(parseDetail({ id: "x", properties: {}, geometry: { coordinates: [1, 2, 3] } })).toBeNull();
  });
  it("splits USGS text products into paragraphs", () => {
    const p = htmlToParagraphs("<h2>Tectonic Summary</h2><p>The earthquake occurred as the result of strike-slip faulting at shallow depth.</p><p>Short.</p>");
    expect(p).toEqual(["The earthquake occurred as the result of strike-slip faulting at shallow depth."]);
  });
  it("splits a place into offset and town", () => {
    expect(splitPlace("8 km E of Nikolaevsk, Alaska")).toEqual(["8 km E of", "Nikolaevsk, Alaska"]);
    expect(splitPlace("Banda Sea")).toEqual([null, "Banda Sea"]);
  });
});
