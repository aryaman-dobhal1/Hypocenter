"use client";

import { Suspense, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "@/state/store";
import { msOf } from "@/lib/time";
import { toVec } from "@/lib/geo";
import type { Catalog } from "@/lib/catalog/catalog";
import { Earth } from "./earth";
import { Starfield } from "./starfield";
import { QuakePoints } from "./quake-points";
import { MajorEvents } from "./major-events";
import { Plates } from "./plates";
import { MotionArrows } from "./motion-arrows";
import { HeatSurface } from "./heat-surface";
import { SectionView } from "./section";
import { LiveLayer } from "./live-layer";
import { ArchiveMarker } from "./archive-marker";
import { WatchRings } from "./watch-rings";
import { CatalogHighlight } from "./catalog-highlight";
import { CameraRig, HOME } from "./camera-rig";
import { Picker } from "./picker";
import { DataUniformDriver } from "./data-uniforms";
import { sunDirection } from "./cinematic";

/** Approximate subsolar point (declination and hour angle; ignores the equation of time, error under ~4°). */
export function subsolarPoint(ms: number) {
  const d = new Date(ms);
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const n = (ms - start) / 86_400_000;
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (n + 10));
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  let lon = -(hours - 12) * 15;
  if (lon < -180) lon += 360;
  return { lat: decl, lon };
}

const right = new THREE.Vector3();
const up = new THREE.Vector3();
const back = new THREE.Vector3();

function SunDriver() {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const s = useStore.getState();
    back.copy(camera.position).normalize();
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    if (s.lighting === "real") {
      const p = subsolarPoint(msOf(s.head));
      sunDirection.set(...toVec(p.lat, p.lon)).normalize();
    } else if (s.lighting === "night") {
      // Sun behind the planet, a thin crescent of daylight on one limb.
      sunDirection.copy(back).multiplyScalar(-0.93).addScaledVector(right, 0.36).normalize();
    } else {
      // Key light from over the viewer's left shoulder: the whole face is evenly lit so terrain reads
      // like a map, with relief catching the light from the upper left and night only at the far limb.
      sunDirection.copy(back).multiplyScalar(0.78).addScaledVector(right, -0.5).addScaledVector(up, 0.42).normalize();
    }
  });
  return null;
}

function Scene({ catalog, reduced, dpr }: { catalog: Catalog | null; reduced: boolean; dpr: number }) {
  const plates = useStore((s) => s.layers.plates);
  const motion = useStore((s) => s.layers.motion);
  const heat = useStore((s) => s.markerStyle === "heat");
  const live = useStore((s) => s.mode === "live");
  const showCatalog = useStore((s) => s.layers.catalog) && !live;
  return (
    <>
      <color attach="background" args={["#05070b"]} />
      <DataUniformDriver />
      <SunDriver />
      <Starfield dpr={dpr} />
      <Suspense fallback={null}>
        <Earth />
      </Suspense>
      <SectionView />
      {catalog && showCatalog && <QuakePoints catalog={catalog} />}
      {catalog && showCatalog && heat && <HeatSurface catalog={catalog} />}
      {catalog && showCatalog && <CatalogHighlight catalog={catalog} />}
      {showCatalog && <MajorEvents />}
      {live && <LiveLayer />}
      {live && <WatchRings />}
      <ArchiveMarker />
      {plates && <Plates />}
      {motion && <MotionArrows />}
      <CameraRig reduced={reduced} />
      <Picker catalog={catalog} />
    </>
  );
}

export function GlobeCanvas({ catalog, reduced }: { catalog: Catalog | null; reduced: boolean }) {
  // Client-only component (loaded with ssr: false), so window is available here.
  const [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1));
  const [x, y, z] = toVec(HOME.lat, HOME.lon, 8);
  return (
    <Canvas
      className="!fixed inset-0"
      dpr={dpr}
      camera={{ fov: 34, near: 0.005, far: 400, position: [x, y, z] }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        gl.toneMapping = THREE.NoToneMapping;
      }}
      aria-label="Interactive 3D globe of earthquakes"
      role="img"
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(Math.min(2, window.devicePixelRatio || 1))} flipflops={3} />
      <Scene catalog={catalog} reduced={reduced} dpr={dpr} />
    </Canvas>
  );
}
