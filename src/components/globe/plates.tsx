"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { toVec } from "@/lib/geo";
import { usePlates, type BoundaryKind } from "@/lib/plates";
import { useStore } from "@/state/store";
import { clipPlanes } from "./cinematic";

/** Line style per boundary kind. Pattern (solid / dashed / dotted) carries the kind as well as colour. */
export const BOUNDARY_STYLE: Record<BoundaryKind, { color: string; width: number; dash?: [number, number]; label: string; pattern: string }> = {
  subduction: { color: "#ff6b35", width: 2.4, label: "Subduction zone", pattern: "solid, heavy" },
  convergent: { color: "#ffb36b", width: 1.6, label: "Convergent (collision)", pattern: "solid" },
  divergent: { color: "#00d9ff", width: 1.6, dash: [0.012, 0.008], label: "Divergent (ridge or rift)", pattern: "dashed" },
  transform: { color: "#c9d3e0", width: 1.4, dash: [0.003, 0.006], label: "Transform", pattern: "dotted" },
};

const R = 1.0025;

export function Plates() {
  const data = usePlates();
  const size = useThree((s) => s.size);
  const selected = useStore((s) => s.plate);

  const lines = useMemo(() => {
    if (!data) return [];
    return (Object.keys(BOUNDARY_STYLE) as BoundaryKind[]).map((kind) => {
      const style = BOUNDARY_STYLE[kind];
      const pts: number[] = [];
      for (const b of data.boundaries) {
        if (b.kind !== kind) continue;
        for (let i = 0; i + 3 < b.coords.length; i += 2) {
          pts.push(...toVec(b.coords[i + 1], b.coords[i], R), ...toVec(b.coords[i + 3], b.coords[i + 2], R));
        }
      }
      const g = new LineSegmentsGeometry().setPositions(pts);
      const m = new LineMaterial({
        color: new THREE.Color(style.color).getHex(),
        linewidth: style.width,
        transparent: true,
        opacity: 0.9,
        dashed: !!style.dash,
        dashSize: style.dash?.[0] ?? 1,
        gapSize: style.dash?.[1] ?? 0,
        depthWrite: false,
        clippingPlanes: clipPlanes,
      });
      const l = new LineSegments2(g, m);
      if (style.dash) l.computeLineDistances();
      l.renderOrder = 4;
      return l;
    });
  }, [data]);

  const outline = useMemo(() => {
    const p = data?.plates.find((q) => q.code === selected);
    if (!p) return null;
    const pts: number[] = [];
    for (const ring of p.rings) for (let i = 0; i + 1 < ring.length; i++) pts.push(...toVec(ring[i][1], ring[i][0], R + 0.0005), ...toVec(ring[i + 1][1], ring[i + 1][0], R + 0.0005));
    const l = new LineSegments2(new LineSegmentsGeometry().setPositions(pts), new LineMaterial({ color: 0xffffff, linewidth: 2.2, transparent: true, opacity: 0.95, depthWrite: false }));
    l.renderOrder = 4;
    return l;
  }, [data, selected]);

  useEffect(() => {
    for (const l of [...lines, outline]) l?.material.resolution.set(size.width, size.height);
  }, [lines, outline, size]);
  useEffect(
    () => () => {
      for (const l of lines) {
        l.geometry.dispose();
        l.material.dispose();
      }
    },
    [lines],
  );
  useEffect(
    () => () => {
      outline?.geometry.dispose();
      outline?.material.dispose();
    },
    [outline],
  );

  return (
    <>
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {outline && <primitive object={outline} />}
    </>
  );
}
