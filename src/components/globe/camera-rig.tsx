"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import * as THREE from "three";
import type CameraControlsImpl from "camera-controls";
import { useStore } from "@/state/store";
import { sectionPlaneNormal, toVec } from "@/lib/geo";
import { cinematic } from "./cinematic";

/** The live CameraControls instance, for the intro and tours. */
export const cameraRef: { current: CameraControlsImpl | null } = { current: null };
/** Timestamp of the last user input on the canvas; tours stop when this changes. */
export const userInput = { at: 0 };

export const HOME = { distance: 4.3, lat: 16, lon: 125 };

export function CameraRig({ reduced }: { reduced: boolean }) {
  const ref = useRef<CameraControlsImpl>(null);
  const flight = useStore((s) => s.flight);
  const section = useStore((s) => s.section);
  const idleSince = useRef(0);
  // Starts empty: a section already set when the rig mounts (a shared link) still gets framed.
  const lastSection = useRef<typeof section>(null);
  const flightAt = useRef(0);

  useEffect(() => {
    cameraRef.current = ref.current;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __cam: unknown }).__cam = ref.current;
    const c = ref.current;
    if (!c) return;
    const onStart = () => {
      userInput.at = performance.now();
      idleSince.current = performance.now();
    };
    c.addEventListener("controlstart", onStart);
    return () => c.removeEventListener("controlstart", onStart);
  }, []);

  // Flights requested through the store. The camera orbits to the new point (an arc around the planet,
  // never a straight line through it), pulling back first on long journeys so the move reads as travel.
  useEffect(() => {
    const c = ref.current;
    if (!c || !flight || cinematic.cameraLocked) return;
    const [x, y, z] = toVec(flight.lat, flight.lon, flight.distance);
    if (reduced) {
      c.smoothTime = 0;
      void c.setLookAt(x, y, z, 0, 0, 0, false);
      return;
    }
    const dur = flight.duration ?? 0.9;
    // Target angles, with azimuth chosen on the short way round from where the camera is now.
    const cur = c.azimuthAngle;
    let az = Math.atan2(x, z);
    az = cur + ((((az - cur + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const polar = Math.acos(Math.max(-1, Math.min(1, y / flight.distance)));
    const turn = Math.hypot(az - cur, polar - c.polarAngle);
    const far = turn > 0.9 ? Math.max(flight.distance, c.distance) + Math.min(1.6, turn * 0.6) : 0;
    let cancelled = false;
    flightAt.current = performance.now();
    c.smoothTime = dur;
    void c.setTarget(0, 0, 0, true);
    void Promise.all([c.rotateTo(az, polar, true), c.dollyTo(far || flight.distance, true)]).then(() => {
      if (cancelled) return;
      if (far) {
        c.smoothTime = dur * 0.8;
        return c.dollyTo(flight.distance, true);
      }
    }).then(() => {
      if (!cancelled) c.smoothTime = 0.35;
    });
    idleSince.current = performance.now();
    return () => {
      cancelled = true;
    };
  }, [flight, reduced]);

  // Frame the cut face when a section opens; pull back out when it closes.
  useEffect(() => {
    const c = ref.current;
    // Only react to the section actually changing; on mount this would undo any pending flight.
    if (lastSection.current === section) return;
    lastSection.current = section;
    if (!c || cinematic.cameraLocked) return;
    c.smoothTime = reduced ? 0 : 1.1;
    if (section) {
      // Look straight at the cut face with local vertical as "up": the surface runs across the top of the
      // screen and the profile direction (where the slab descends) points left, like a textbook cross-section.
      const n = sectionPlaneNormal(section.lat, section.lon, section.azimuth);
      const p = toVec(section.lat, section.lon, 0.925);
      c.camera.up.set(...toVec(section.lat, section.lon));
      c.updateCameraUp();
      void c.setLookAt(p[0] + n[0] * 0.85, p[1] + n[1] * 0.85, p[2] + n[2] * 0.85, p[0], p[1], p[2], !reduced);
    } else {
      c.camera.up.set(0, 1, 0);
      c.updateCameraUp();
      // A flight requested in the same update (a step that closes the section and moves on) wins:
      // go straight to its end point instead of pulling back where we are.
      const f = useStore.getState().flight;
      const pos =
        f && performance.now() - flightAt.current < 100
          ? new THREE.Vector3(...toVec(f.lat, f.lon, f.distance))
          : c.camera.position.clone().normalize().multiplyScalar(Math.max(2.4, c.camera.position.length()));
      void c.setLookAt(pos.x, pos.y, pos.z, 0, 0, 0, !reduced);
    }
    const t = setTimeout(() => (c.smoothTime = 0.35), 1600);
    return () => clearTimeout(t);
  }, [section, reduced]);

  useFrame((_, dt) => {
    const c = ref.current;
    if (!c) return;
    const d = c.distance;
    // Slower rotation when close to the surface.
    const k = Math.min(1, Math.max(0.12, (d - 1) / 2.2));
    c.azimuthRotateSpeed = 0.55 * k;
    c.polarRotateSpeed = 0.55 * k;
    // Zoom by a share of the altitude, not of the distance to the centre: near the ground a wheel notch
    // takes off about a sixth of the height instead of most of it.
    c.dollySpeed = Math.min(0.4, 0.85 * ((d - 1) / d));
    // Gentle idle drift when nobody is interacting.
    const s = useStore.getState();
    const idle = performance.now() - idleSince.current > 9000;
    if (!reduced && idle && !cinematic.cameraLocked && !s.section && !s.selected && s.introDone) c.rotate(dt * 0.018, 0, false);
  });

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={1.04}
      maxDistance={9}
      smoothTime={0.35}
      draggingSmoothTime={0.12}
      dollyToCursor={false}
    />
  );
}
