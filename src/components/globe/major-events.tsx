"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { decodeColumns, type Columns } from "@/lib/catalog/format";
import { toVec } from "@/lib/geo";
import { dataUniforms } from "./data-uniforms";
import { pillarFragment, pillarVertex, ringFragment, ringVertex } from "./shaders";
import { useStore } from "@/state/store";

let majorPromise: Promise<Columns> | null = null;
/** Every M6+ event since 1975 (about 7,300), small enough to load before the full catalogue. */
export function loadMajor() {
  majorPromise ??= fetch("/data/catalog/major.bin")
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then(decodeColumns);
  majorPromise.catch(() => (majorPromise = null));
  return majorPromise;
}

function instanced(base: THREE.BufferGeometry, c: Columns) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute("position", base.getAttribute("position"));
  const n = c.count;
  const dir = new Float32Array(n * 3);
  const day = new Float32Array(n);
  const mag = new Float32Array(n);
  const depth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = toVec(c.lat[i], c.lon[i]);
    dir.set(v, i * 3);
    day[i] = c.time[i] / 86400;
    mag[i] = c.mag[i] / 100;
    depth[i] = c.depth[i];
  }
  g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
  g.setAttribute("aDay", new THREE.InstancedBufferAttribute(day, 1));
  g.setAttribute("aMag", new THREE.InstancedBufferAttribute(mag, 1));
  g.setAttribute("aDepth", new THREE.InstancedBufferAttribute(depth, 1));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.3);
  return g;
}

export function MajorEvents() {
  const [cols, setCols] = useState<Columns | null>(null);
  const show = useStore((s) => s.layers.pillars && s.section === null);
  useEffect(() => {
    loadMajor().then(setCols, () => {});
  }, []);

  const pillars = useMemo(() => {
    if (!cols) return null;
    const base = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    base.translate(0, 0.5, 0);
    return instanced(base, cols);
  }, [cols]);
  const rings = useMemo(() => (cols ? instanced(new THREE.PlaneGeometry(2, 2), cols) : null), [cols]);

  const pillarMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: pillarVertex,
        fragmentShader: pillarFragment,
        uniforms: dataUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const ringMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: dataUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useEffect(() => () => pillars?.dispose(), [pillars]);
  useEffect(() => () => rings?.dispose(), [rings]);

  if (!pillars || !rings) return null;
  return (
    <>
      {show && <mesh geometry={pillars} material={pillarMat} frustumCulled={false} renderOrder={6} />}
      <mesh geometry={rings} material={ringMat} frustumCulled={false} renderOrder={7} />
    </>
  );
}
