import { useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useStore } from "@/state/store";
import { cinematic } from "./cinematic";
import { sectionPlaneNormal, toVec, EARTH_RADIUS_KM } from "@/lib/geo";
import { CATALOG_START_DAY } from "@/lib/time";

const MODE = { magnitude: 0, depth: 1, age: 2 } as const;
const reduceQuery = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
/** True when the OS or the in-app setting asks for reduced motion: looping effects hold still. */
export const reducedMotion = () => !!reduceQuery?.matches || document.documentElement.dataset.motion === "reduce";
const STYLE = { points: 0, energy: 1, density: 2, heat: 0 } as const;

/** Uniform objects shared by every event layer, so one update per frame reaches all of them. */
export const dataUniforms = {
  uWindow: { value: new THREE.Vector2(CATALOG_START_DAY - 1, 1e9) },
  uHead: { value: 0 },
  uFresh: { value: 0 },
  uMag: { value: new THREE.Vector4(0, 10, -10, 1000) },
  uMode: { value: 0 },
  uPalette: { value: 0 },
  uScale: { value: 1 },
  /** 1 from orbit, 0 near the ground: tall columns and wide rings fade out as the camera descends. */
  uFar: { value: 1 },
  uReveal: { value: 1 },
  uSection: { value: new THREE.Vector4(0, 0, 1, 0.03) },
  uSectionMix: { value: 0 },
  uFocus: { value: new THREE.Vector4(0, 0, 1, -2) },
  uSelected: { value: -1 },
  uHovered: { value: -1 },
  uTime: { value: 0 },
  uStyle: { value: 0 },
  uRingDays: { value: 1 },
  uRingMin: { value: 6.5 },
  uIsc: { value: 1 },
};

/** Drives dataUniforms from the store and the camera. Mount once inside the Canvas. */
export function DataUniformDriver() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const lastHead = useRef<number | null>(null);

  useFrame((state, dt) => {
    const s = useStore.getState();
    const u = dataUniforms;
    const [d0, d1] = s.window();
    u.uWindow.value.set(d0, d1);
    u.uHead.value = s.head;

    // Playhead speed in days/s (smoothed): new events flash for about half a second of real time.
    const v = dt > 0 && lastHead.current !== null ? Math.abs(s.head - lastHead.current) / dt : 0;
    lastHead.current = s.head;
    cinematic.headVelocity += (v - cinematic.headVelocity) * Math.min(1, dt * 6);
    const hv = cinematic.headVelocity;
    u.uFresh.value = hv > 0.05 ? hv * 0.5 : 0;
    u.uRingDays.value = Math.max(hv * 1.4, 0.5);
    u.uRingMin.value = hv > 1500 ? 7.6 : hv > 200 ? 7.0 : hv > 0.05 ? 6.3 : 99;

    const f = s.filter;
    u.uMag.value.set(f.minMag, f.maxMag, f.minDepth, f.maxDepth);
    u.uIsc.value = f.isc ? 1 : 0;
    u.uMode.value = MODE[s.colorMode];
    u.uStyle.value = s.mode === "history" || s.mode === "archive" ? STYLE[s.markerStyle] : 0;
    u.uPalette.value = s.palette === "colorblind" ? 1 : 0;
    u.uReveal.value = cinematic.reveal;
    // Reduced motion freezes the looping effects (great-event pulses, embers) where they stand.
    if (!reducedMotion()) u.uTime.value = state.clock.elapsedTime;

    // Point size follows zoom: larger as the camera closes in, but capped, since close up the points
    // already spread apart on screen and bigger sprites only bury the terrain.
    const dist = camera.position.length();
    u.uScale.value = Math.min(1.6, Math.max(0.55, 2.4 / Math.max(dist - 0.55, 0.3))) * dpr * Math.min(1.25, Math.max(0.8, size.height / 900));
    const far = Math.min(1, Math.max(0, (dist - 1.12) / (1.75 - 1.12)));
    u.uFar.value = far * far * (3 - 2 * far);

    // Cross-section.
    const target = s.section ? 1 : 0;
    u.uSectionMix.value += (target - u.uSectionMix.value) * Math.min(1, dt * 3);
    if (Math.abs(u.uSectionMix.value - target) < 0.002) u.uSectionMix.value = target;
    if (s.section) {
      const n = sectionPlaneNormal(s.section.lat, s.section.lon, s.section.azimuth);
      u.uSection.value.set(n[0], n[1], n[2], s.section.halfWidthKm / EARTH_RADIUS_KM);
    }

    if (s.focus) {
      const p = toVec(s.focus.lat, s.focus.lon);
      u.uFocus.value.set(p[0], p[1], p[2], Math.cos(s.focus.radiusKm / EARTH_RADIUS_KM));
    } else u.uFocus.value.w = -2;

    u.uSelected.value = s.selected?.kind === "catalog" ? s.selected.index : -1;
    u.uHovered.value = s.hovered?.sel.kind === "catalog" ? s.hovered.sel.index : -1;
  });
  return null;
}
