// Watched places for the live feed. Stored only in this browser (localStorage); nothing is sent anywhere.

import { distanceKm } from "@/lib/geo";
import type { LiveEvent } from "./feeds";

export type WatchPlace = { id: string; name: string; lat: number; lon: number; radiusKm: number };

export const WATCH_KEY = "hypocenter:watchlist";
export const WATCH_RADII = [100, 250, 500, 1000] as const;
export const WATCH_LIMIT = 8;

/** Validates stored JSON; anything malformed is dropped rather than trusted. */
export function parseWatchlist(raw: string | null): WatchPlace[] {
  if (!raw) return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const out: WatchPlace[] = [];
  for (const p of v) {
    if (!p || typeof p !== "object") continue;
    const { id, name, lat, lon, radiusKm } = p as Record<string, unknown>;
    if (typeof id !== "string" || typeof name !== "string") continue;
    if (typeof lat !== "number" || typeof lon !== "number" || typeof radiusKm !== "number") continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || !(radiusKm > 0 && radiusKm <= 2000)) continue;
    out.push({ id, name: name.slice(0, 80), lat, lon, radiusKm });
  }
  return out.slice(0, WATCH_LIMIT);
}

export function loadWatchlist(): WatchPlace[] {
  try {
    return parseWatchlist(localStorage.getItem(WATCH_KEY));
  } catch {
    return [];
  }
}

export function saveWatchlist(list: WatchPlace[]) {
  try {
    localStorage.setItem(WATCH_KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: the list still works for this visit.
  }
}

/** Feed events within the place's radius, newest first. */
export function eventsNear(place: WatchPlace, events: LiveEvent[]): LiveEvent[] {
  return events.filter((e) => distanceKm(place.lat, place.lon, e.lat, e.lon) <= place.radiusKm).sort((a, b) => b.time - a.time);
}

/** Pairs of (place, event) for events that fall inside any watched place. */
export function watchHits(places: WatchPlace[], events: LiveEvent[]) {
  const hits: { place: WatchPlace; event: LiveEvent; km: number }[] = [];
  for (const e of events)
    for (const p of places) {
      const km = distanceKm(p.lat, p.lon, e.lat, e.lon);
      if (km <= p.radiusKm) hits.push({ place: p, event: e, km });
    }
  return hits;
}
