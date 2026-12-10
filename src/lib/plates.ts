"use client";

import { useEffect, useState } from "react";

export type BoundaryKind = "subduction" | "convergent" | "divergent" | "transform";
export type Boundary = { pair: string; cls: string; kind: BoundaryKind; coords: number[]; vel: number; lengthKm: number };
export type Plate = {
  code: string;
  name: string;
  areaKm2: number;
  neighbours: string[];
  boundaryKm: Partial<Record<BoundaryKind, number>>;
  relVelocity: [number, number] | null;
  rings: number[][][];
};
export type PlatesData = { source: string; conversion: string; licence: string; classNames: Record<string, string>; boundaries: Boundary[]; plates: Plate[] };

let cache: Promise<PlatesData> | null = null;
export function loadPlates() {
  cache ??= fetch("/data/plates.json").then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<PlatesData>;
  });
  cache.catch(() => (cache = null));
  return cache;
}

export function usePlates() {
  const [data, setData] = useState<PlatesData | null>(null);
  useEffect(() => {
    let live = true;
    loadPlates().then((d) => live && setData(d), () => {});
    return () => {
      live = false;
    };
  }, []);
  return data;
}

/** Ray-casting point-in-polygon on lon/lat rings (plates are split at the antimeridian in PB2002). */
export function plateAt(data: PlatesData, lat: number, lon: number): Plate | null {
  for (const p of data.plates) {
    for (const ring of p.rings) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) return p;
    }
  }
  return null;
}
