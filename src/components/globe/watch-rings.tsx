"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStore } from "@/state/store";
import { EARTH_RADIUS_KM, localFrame } from "@/lib/geo";
import type { WatchPlace } from "@/lib/live/watchlist";

const SEGMENTS = 128;
const LIFT = 1.004;

/** Points of the small circle `radiusKm` from the centre, measured along the surface. */
function circle(place: WatchPlace, scale: number) {
  const { p, north, east } = localFrame(place.lat, place.lon);
  const a = place.radiusKm / EARTH_RADIUS_KM;
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  const pts = new Float32Array(SEGMENTS * 3);
  for (let k = 0; k < SEGMENTS; k++) {
    const t = (k / SEGMENTS) * Math.PI * 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    for (let j = 0; j < 3; j++) pts[k * 3 + j] = (p[j] * ca + (north[j] * c + east[j] * s) * sa) * scale;
  }
  return pts;
}

function Ring({ place }: { place: WatchPlace }) {
  const [outer, inner] = useMemo(() => {
    const geo = (pts: Float32Array) => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pts, 3));
    // The second loop sits a hair inside the first, so the outline reads at 1px line widths.
    return [geo(circle(place, LIFT)), geo(circle({ ...place, radiusKm: place.radiusKm * 0.985 }, LIFT))];
  }, [place]);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: "#3fd8ff", transparent: true, opacity: 0.85, depthWrite: false }), []);
  useEffect(
    () => () => {
      outer.dispose();
      inner.dispose();
      mat.dispose();
    },
    [outer, inner, mat],
  );
  return (
    <>
      <lineLoop geometry={outer} material={mat} renderOrder={4} />
      <lineLoop geometry={inner} material={mat} renderOrder={4} />
    </>
  );
}

/** Outlines of the watched places on the live globe. */
export function WatchRings() {
  const watch = useStore((s) => s.watch);
  return (
    <group>
      {watch.map((p) => (
        <Ring key={p.id} place={p} />
      ))}
    </group>
  );
}
