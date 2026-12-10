"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Catalog } from "@/lib/catalog/catalog";
import { useStore, type Selection } from "@/state/store";
import { EARTH_RADIUS_KM, sectionPlaneNormal, toLatLon, toVec } from "@/lib/geo";
import { loadPlates, plateAt } from "@/lib/plates";
import { sound } from "@/lib/sound";

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
const hit = new THREE.Vector3();
const plane = new THREE.Plane();

/** Pointer interaction with the globe: hover tooltips, selection, plate picking and section placement. */
export function Picker({ catalog }: { catalog: Catalog | null }) {
  const { camera, gl, size } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    const active = () => useStore.getState().mode !== "archive";
    let frame = 0;
    let last: PointerEvent | null = null;
    let down: { x: number; y: number } | null = null;

    const pick = (e: PointerEvent): { sel: Selection | null; latlon: { lat: number; lon: number } | null } => {
      const rect = el.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const s = useStore.getState();
      const [d0, d1] = s.window();
      const dist = camera.position.length();
      const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
      // Angle on the unit sphere covered by ~11 screen pixels at the current zoom.
      const perPx = (2 * Math.max(dist - 1, 0.05) * Math.tan(fov / 2)) / rect.height;
      const tol = perPx * 11;

      if (s.section) {
        const n = sectionPlaneNormal(s.section.lat, s.section.lon, s.section.azimuth);
        plane.set(new THREE.Vector3(...n), 0);
        if (!ray.ray.intersectPlane(plane, hit) || hit.length() > 1) return { sel: null, latlon: null };
        const idx = catalog?.ready || catalog?.loadedCount ? catalog.nearestInSection([hit.x, hit.y, hit.z], n, s.section.halfWidthKm / EARTH_RADIUS_KM, d0, d1, s.filter, tol * 1.2) : -1;
        return { sel: idx >= 0 ? { kind: "catalog", index: idx } : null, latlon: null };
      }

      if (!ray.ray.intersectSphere(sphere, hit)) return { sel: null, latlon: null };
      const v: [number, number, number] = [hit.x, hit.y, hit.z];
      const latlon = toLatLon(hit.x, hit.y, hit.z);
      let best: Selection | null = null;
      let bestDot = Math.cos(tol);
      if (s.mode === "live") {
        for (const ev of s.live) {
          const p = toVec(ev.lat, ev.lon);
          const d = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
          if (d > bestDot) [best, bestDot] = [{ kind: "live", id: ev.id }, d];
        }
      }
      if (!best && catalog && s.layers.catalog && s.mode === "history") {
        const idx = catalog.nearest(v, d0, d1, s.filter, tol);
        if (idx >= 0) best = { kind: "catalog", index: idx };
      }
      return { sel: best, latlon };
    };

    const onMove = (e: PointerEvent) => {
      last = e;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!last || down || !active()) return;
        const { sel } = pick(last);
        const s = useStore.getState();
        const prev = s.hovered;
        if (!sel) {
          if (prev) s.set({ hovered: null });
          el.style.cursor = s.placingSection ? "crosshair" : "";
          return;
        }
        const same = prev && prev.sel.kind === sel.kind && (sel.kind === "catalog" ? prev.sel.kind === "catalog" && prev.sel.index === sel.index : prev.sel.kind === "live" && prev.sel.id === sel.id);
        if (!same) sound.tick();
        s.set({ hovered: { sel, x: last.clientX, y: last.clientY } });
        el.style.cursor = "pointer";
      });
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = async (e: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5 || e.button !== 0 || !active()) return;
      const s = useStore.getState();
      const { sel, latlon } = pick(e);
      if (s.placingSection && latlon) {
        s.set({ placingSection: false, section: { lat: latlon.lat, lon: latlon.lon, azimuth: s.section?.azimuth ?? 90, halfWidthKm: s.section?.halfWidthKm ?? 150, label: "Custom section" } });
        sound.select();
        return;
      }
      if (sel) {
        s.select(sel);
        sound.select();
        return;
      }
      if (s.layers.plates && latlon) {
        const plates = await loadPlates();
        const p = plateAt(plates, latlon.lat, latlon.lon);
        s.set({ plate: p?.code ?? null });
        if (p) sound.select();
        return;
      }
      if (s.selected) s.select(null);
    };
    const onLeave = () => useStore.getState().set({ hovered: null });

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [camera, gl, catalog, size]);

  return null;
}
