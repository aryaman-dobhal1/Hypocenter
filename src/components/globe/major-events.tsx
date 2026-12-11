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

const EMBERS_PER_EVENT = 14;

// Embers: a few sparks drifting up each great (M7.5+) event's column, fading as they rise. One draw call.
const emberVertex = /* glsl */ `
attribute vec3 aDir;
attribute float aDay;
attribute float aMag;
attribute float aSeed;
uniform vec2 uWindow;
uniform float uHead;
uniform vec4 uMag;
uniform vec4 uFocus;
uniform float uTime;
uniform float uReveal;
uniform float uScale;
uniform float uFar;
varying float vA;
varying float vHot;
void main() {
  bool vis = aDay >= uWindow.x && aDay <= uWindow.y && aDay <= uHead && aMag >= uMag.x && aMag <= uMag.y;
  if (uFocus.w > -1.5 && dot(aDir, uFocus.xyz) < uFocus.w) vis = false;
  if (!vis) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float t = fract(uTime * (0.05 + 0.04 * fract(aSeed * 7.3)) + aSeed);
  float mx = max(aMag - 6.0, 0.0);
  float h = 0.003 + t * (0.016 * mx * mx + 0.02);
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), aDir) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(aDir, east);
  float ang = aSeed * 40.0 + t * 3.0;
  float rr = 0.004 * (0.4 + fract(aSeed * 13.1)) * (1.0 + t);
  vec3 p = aDir * (1.0 + h) + (east * cos(ang) + north * sin(ang)) * rr;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.6 + 1.4 * fract(aSeed * 3.7)) * uScale * uReveal;
  vA = sin(t * 3.14159) * 0.75 * uReveal * uFar;
  vHot = aMag >= 8.0 ? 1.0 : 0.0;
}`;
const emberFragment = /* glsl */ `
varying float vA;
varying float vHot;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  vec3 c = mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.35, 0.4), vHot);
  gl_FragColor = vec4(c, smoothstep(1.0, 0.0, d) * vA);
}`;

function embers(c: Columns) {
  const idx: number[] = [];
  for (let i = 0; i < c.count; i++) if (c.mag[i] / 100 >= 7.5) idx.push(i);
  const n = idx.length * EMBERS_PER_EVENT;
  const dir = new Float32Array(n * 3);
  const day = new Float32Array(n);
  const mag = new Float32Array(n);
  const seed = new Float32Array(n);
  idx.forEach((i, k) => {
    const v = toVec(c.lat[i], c.lon[i]);
    for (let j = 0; j < EMBERS_PER_EVENT; j++) {
      const o = k * EMBERS_PER_EVENT + j;
      dir.set(v, o * 3);
      day[o] = c.time[i] / 86400;
      mag[o] = c.mag[i] / 100;
      seed[o] = (j + 0.5) / EMBERS_PER_EVENT + ((i * 0.618) % 1) * 0.1;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("aDay", new THREE.BufferAttribute(day, 1));
  g.setAttribute("aMag", new THREE.BufferAttribute(mag, 1));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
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

  const sparks = useMemo(() => (cols ? embers(cols) : null), [cols]);
  const emberMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: emberVertex,
        fragmentShader: emberFragment,
        uniforms: dataUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => sparks?.dispose(), [sparks]);
  useEffect(() => () => pillars?.dispose(), [pillars]);
  useEffect(() => () => rings?.dispose(), [rings]);

  if (!pillars || !rings) return null;
  return (
    <>
      {show && <mesh geometry={pillars} material={pillarMat} frustumCulled={false} renderOrder={6} />}
      {show && sparks && <points geometry={sparks} material={emberMat} frustumCulled={false} renderOrder={7} />}
      <mesh geometry={rings} material={ringMat} frustumCulled={false} renderOrder={7} />
    </>
  );
}
