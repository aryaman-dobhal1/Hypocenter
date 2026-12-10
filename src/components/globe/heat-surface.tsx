"use client";

// Seismic energy heat surface for the visible window (see lib/heat-grid.ts for what a colour means).
// Recomputed on the CPU when the window, filter or loaded data change, at most five times a second.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Catalog } from "@/lib/catalog/catalog";
import { addEvent, blur, HEAT_H, HEAT_W, paint } from "@/lib/heat-grid";
import { useStore } from "@/state/store";
import { clipPlanes } from "./cinematic";

export function HeatSurface({ catalog }: { catalog: Catalog }) {
  const buf = useMemo(() => {
    const n = HEAT_W * HEAT_H;
    return { raw: new Float32Array(n), tmp: new Float32Array(n), halo: new Float32Array(n), halo2: new Float32Array(n), rgba: new Uint8Array(n * 4) };
  }, []);
  const texture = useMemo(() => {
    const t = new THREE.DataTexture(buf.rgba, HEAT_W, HEAT_H, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [buf]);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, clippingPlanes: clipPlanes, toneMapped: false }),
    [texture],
  );
  const geometry = useMemo(() => new THREE.SphereGeometry(1.0025, 192, 96), []);
  const state = useRef({ key: "", at: 0 });

  useFrame(() => {
    const s = useStore.getState();
    const [d0, d1] = s.window();
    const key = `${d0.toFixed(2)}|${d1.toFixed(2)}|${JSON.stringify(s.filter)}|${catalog.loadedCount}`;
    const now = performance.now();
    if (key === state.current.key || now - state.current.at < 200) return;
    state.current = { key, at: now };
    buf.raw.fill(0);
    for (const [a, b] of catalog.ranges(d0, d1)) {
      for (let i = a; i < b; i++) if (catalog.passes(i, s.filter)) addEvent(buf.raw, catalog.lat[i], catalog.lon[i], catalog.mag[i]);
    }
    // Three box passes approximate a Gaussian, so halos are round rather than square.
    blur(buf.raw, 2, buf.tmp, buf.halo);
    blur(buf.halo, 2, buf.tmp, buf.halo2);
    blur(buf.halo2, 2, buf.tmp, buf.halo);
    paint(buf.raw, buf.halo, buf.rgba);
    texture.needsUpdate = true;
  });

  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
      geometry.dispose();
    },
    [texture, material, geometry],
  );

  return <mesh geometry={geometry} material={material} renderOrder={3} />;
}
