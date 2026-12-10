"use client";

import { useEffect, useState } from "react";
import type { BoundaryKind } from "./plates";

/** PB2002 relative plate motion sampled along the boundaries (see scripts/data/build-plates.ts). */
export type MotionSample = { lat: number; lon: number; stepAz: number; az: number; mmYr: number; kind: BoundaryKind };

let cache: Promise<MotionSample[]> | null = null;

export function loadPlateMotion() {
  cache ??= fetch("/data/plate-motion.json")
    .then((r) => {
      if (!r.ok) throw new Error(`plate motion: HTTP ${r.status}`);
      return r.json() as Promise<{ kinds: BoundaryKind[]; stride: number; samples: number[] }>;
    })
    .then((d) => {
      const out: MotionSample[] = [];
      for (let i = 0; i < d.samples.length; i += d.stride) {
        const s = d.samples;
        out.push({ lon: s[i], lat: s[i + 1], stepAz: s[i + 2], az: s[i + 3], mmYr: s[i + 4], kind: d.kinds[s[i + 5]] });
      }
      return out;
    })
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

export function usePlateMotion() {
  const [data, setData] = useState<MotionSample[] | null>(null);
  useEffect(() => {
    let live = true;
    loadPlateMotion()
      .then((d) => live && setData(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return data;
}
