"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useStore } from "@/state/store";
import * as THREE from "three";
import type { Catalog } from "@/lib/catalog/catalog";
import { dataUniforms } from "./data-uniforms";
import { pointsFragment, pointsVertex } from "./shaders";

/**
 * Every catalogue event as one GL point. Buffers alias the catalogue's typed arrays, so a newly
 * loaded year is uploaded as a sub-range; filtering by time, magnitude and depth happens in the
 * vertex shader, which keeps scrubbing the timeline free of buffer updates.
 */
export function QuakePoints({ catalog }: { catalog: Catalog }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = catalog.total;
    // `position` is required by three.js for bounds; we position in the shader from aDir.
    g.setAttribute("position", new THREE.BufferAttribute(catalog.dir, 3));
    g.setAttribute("aDir", new THREE.BufferAttribute(catalog.dir, 3));
    g.setAttribute("aDay", new THREE.BufferAttribute(catalog.day, 1));
    g.setAttribute("aMag", new THREE.BufferAttribute(catalog.mag, 1));
    g.setAttribute("aDepth", new THREE.BufferAttribute(catalog.depth, 1));
    g.setAttribute("aFlags", new THREE.BufferAttribute(catalog.flags, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
    g.setDrawRange(0, n);
    return g;
  }, [catalog]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: pointsVertex,
        fragmentShader: pointsFragment,
        uniforms: dataUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    [],
  );

  useEffect(() => {
    const upload = (start: number, count: number) => {
      for (const [name, size] of [
        ["aDir", 3],
        ["aDay", 1],
        ["aMag", 1],
        ["aDepth", 1],
        ["aFlags", 1],
      ] as const) {
        const a = geometry.getAttribute(name) as THREE.BufferAttribute;
        a.addUpdateRange(start * size, count * size);
        a.needsUpdate = true;
      }
    };
    // Years that loaded before this component mounted.
    for (const y of catalog.years) if (y.loaded) upload(y.start, y.count);
    return catalog.on(({ start, count }) => upload(start, count));
  }, [catalog, geometry]);

  // The density heatmap accumulates light; the other styles draw over each other.
  const pointsRef = useRef<THREE.Points>(null);
  useFrame(() => {
    const style = useStore.getState().markerStyle;
    // The heat surface replaces the points.
    if (pointsRef.current) pointsRef.current.visible = style !== "heat";
    const want = style === "density" ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (material.blending !== want) {
      material.blending = want;
      material.needsUpdate = true;
    }
  });

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
