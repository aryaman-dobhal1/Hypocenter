"use client";

// Relative plate motion from PB2002. Each sample along a boundary gets a pair of arrows, one on
// each side, each drawn at half the relative speed: the frame in which the boundary holds still.
// Pairs point at each other at subduction zones and collisions, apart at ridges, and past each
// other at transforms. Dashes flow along the shafts; they hold still under reduced motion.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { destination, toVec } from "@/lib/geo";
import { usePlateMotion } from "@/lib/plate-motion";
import { BOUNDARY_STYLE } from "./plates";
import { clipPlanes } from "./cinematic";
import { reducedMotion } from "./data-uniforms";

const R = 1.0035;
const OFFSET_KM = 60;
/** Arrow length: 10 km of arrow per mm/yr of relative speed, kept between 120 and 700 km. */
export const KM_PER_MM_YR = 10;
export const arrowKm = (mmYr: number) => Math.min(700, Math.max(120, mmYr * KM_PER_MM_YR));

export function MotionArrows() {
  const data = usePlateMotion();
  const size = useThree((s) => s.size);

  const lines = useMemo(() => {
    if (!data) return null;
    const shaft: number[] = [];
    const shaftCol: number[] = [];
    const head: number[] = [];
    const headCol: number[] = [];
    const c = new THREE.Color();
    for (const s of data) {
      c.set(BOUNDARY_STYLE[s.kind].color).lerp(new THREE.Color("#ffffff"), 0.25);
      const len = arrowKm(s.mmYr);
      // First-named plate lies left of the step direction and moves on bearing az; the other moves opposite.
      for (const [side, dir] of [
        [s.stepAz - 90, s.az],
        [s.stepAz + 90, s.az + 180],
      ]) {
        // Push the arrow out from the boundary until its nearer end sits OFFSET_KM away, so it never crosses.
        const across = Math.abs(Math.cos(((dir - side) * Math.PI) / 180));
        const centre = destination(s.lat, s.lon, side, OFFSET_KM + (len / 2) * across);
        const start = destination(centre.lat, centre.lon, dir + 180, len / 2);
        const tip = destination(centre.lat, centre.lon, dir, len / 2);
        shaft.push(...toVec(start.lat, start.lon, R), ...toVec(tip.lat, tip.lon, R));
        shaftCol.push(c.r * 0.35, c.g * 0.35, c.b * 0.35, c.r, c.g, c.b);
        const h = Math.min(110, len * 0.32);
        for (const turn of [150, -150]) {
          const back = destination(tip.lat, tip.lon, dir + turn, h);
          head.push(...toVec(tip.lat, tip.lon, R), ...toVec(back.lat, back.lon, R));
          headCol.push(c.r, c.g, c.b, c.r, c.g, c.b);
        }
      }
    }
    const make = (pos: number[], col: number[], dashed: boolean, width: number) => {
      const g = new LineSegmentsGeometry().setPositions(pos).setColors(col);
      const m = new LineMaterial({
        vertexColors: true,
        linewidth: width,
        transparent: true,
        opacity: 0.95,
        dashed,
        dashSize: 0.012,
        gapSize: 0.006,
        depthWrite: false,
        clippingPlanes: clipPlanes,
      });
      const l = new LineSegments2(g, m);
      if (dashed) l.computeLineDistances();
      l.renderOrder = 5;
      return l;
    };
    return [make(shaft, shaftCol, true, 2.4), make(head, headCol, false, 2.4)];
  }, [data]);

  useEffect(() => {
    for (const l of lines ?? []) l.material.resolution.set(size.width, size.height);
  }, [lines, size]);
  useEffect(
    () => () => {
      for (const l of lines ?? []) {
        l.geometry.dispose();
        l.material.dispose();
      }
    },
    [lines],
  );

  useFrame((_, dt) => {
    if (!lines || reducedMotion()) return;
    lines[0].material.dashOffset -= dt * 0.006;
  });

  if (!lines) return null;
  return (
    <>
      <primitive object={lines[0]} />
      <primitive object={lines[1]} />
    </>
  );
}
