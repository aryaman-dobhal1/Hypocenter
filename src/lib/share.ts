"use client";

import { useStore, type ColorMode } from "@/state/store";
import { dayFromIso, isoDate } from "./time";
import { storyById } from "./stories";

/** Builds a link that reopens the time machine at the current date, window, colour mode and selection. */
export function shareUrl(extra: { event?: string } = {}) {
  const s = useStore.getState();
  const q = new URLSearchParams();
  q.set("t", isoDate(s.head));
  if (s.span !== null) q.set("span", String(Math.round(s.span)));
  if (s.colorMode !== "magnitude") q.set("color", s.colorMode);
  if (s.markerStyle !== "points") q.set("style", s.markerStyle);
  if (extra.event) q.set("event", extra.event);
  if (s.section) q.set("section", `${s.section.lat.toFixed(2)},${s.section.lon.toFixed(2)},${Math.round(s.section.azimuth)}`);
  return `${location.origin}/?${q}`;
}

/** Applies share parameters from the current URL. Returns the event id to select, if any. */
export function readShareParams(): { event: string | null; any: boolean } {
  const q = new URLSearchParams(location.search);
  const patch: Partial<ReturnType<typeof useStore.getState>> = {};
  const t = q.get("t");
  const d = t ? dayFromIso(t) : null;
  if (d !== null) patch.head = Math.min(useStore.getState().now, d + 1);
  const span = Number(q.get("span"));
  if (q.has("span") && Number.isFinite(span) && span > 0) patch.span = span;
  const color = q.get("color");
  if (color === "depth" || color === "age" || color === "magnitude") patch.colorMode = color as ColorMode;
  const style = q.get("style");
  if (style === "energy" || style === "density" || style === "points" || style === "heat") patch.markerStyle = style;
  const sec = q.get("section")?.split(",").map(Number);
  if (sec && sec.length === 3 && sec.every(Number.isFinite)) patch.section = { lat: sec[0], lon: sec[1], azimuth: sec[2], halfWidthKm: 150, label: "Shared section" };
  const tour = q.get("tour");
  if (tour && storyById(tour)) patch.story = tour;
  if (Object.keys(patch).length) useStore.setState(patch);
  return { event: q.get("event"), any: q.size > 0 };
}
