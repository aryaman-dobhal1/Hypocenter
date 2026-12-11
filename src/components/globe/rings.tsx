"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { toVec } from "@/lib/geo";
import { reducedMotion } from "./data-uniforms";

// Looping rings: a slow double ring on stronger events so they read at a glance, and a brighter one on the
// event hovered in the feed or selected.
const ringVertex = /* glsl */ `
attribute vec3 aDir;
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
uniform float uNow;
uniform float uPeriod;
varying vec2 vL;
varying float vT;
varying vec3 vColor;
void main() {
  vT = fract(uNow / uPeriod + aPhase);
  vL = position.xy;
  vColor = aColor;
  vec3 up = aDir;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(up, east);
  vec3 p = up * 1.0025 + (east * position.x + north * position.y) * aSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const ringFragment = /* glsl */ `
uniform float uStrength;
varying vec2 vL;
varying float vT;
varying vec3 vColor;
void main() {
  float d = length(vL);
  float r = 0.18 + 0.82 * sqrt(vT);
  float r2 = 0.18 + 0.82 * sqrt(fract(vT + 0.5));
  float a = smoothstep(0.045, 0.0, abs(d - r)) * (1.0 - vT) + smoothstep(0.045, 0.0, abs(d - r2)) * (1.0 - fract(vT + 0.5)) * 0.6;
  gl_FragColor = vec4(vColor, a * uStrength);
}`;


export type Ring = { lat: number; lon: number; size: number; color: [number, number, number]; phase: number };

export function Rings({ rings, period, strength }: { rings: Ring[]; period: number; strength: number }) {
  const geo = useMemo(() => {
    const base = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    const n = Math.max(rings.length, 1);
    const dir = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const color = new Float32Array(n * 3);
    rings.forEach((r, i) => {
      dir.set(toVec(r.lat, r.lon), i * 3);
      size[i] = r.size;
      phase[i] = r.phase;
      color.set(r.color, i * 3);
    });
    g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
    g.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    g.setAttribute("aColor", new THREE.InstancedBufferAttribute(color, 3));
    g.instanceCount = rings.length;
    return g;
  }, [rings]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: { uNow: { value: 0 }, uPeriod: { value: period }, uStrength: { value: strength } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [period, strength],
  );
  useFrame(({ camera }) => {
    // Rings are sized in kilometres; near the ground they would sweep the whole screen, so they dim.
    const far = Math.min(1, Math.max(0, (camera.position.length() - 1.12) / 0.6));
    mat.uniforms.uStrength.value = strength * (0.2 + 0.8 * far);
    // With reduced motion the rings hold still, part-way out.
    mat.uniforms.uNow.value = reducedMotion() ? 0.35 * period : performance.now() / 1000;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (!rings.length) return null;
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={9} />;
}

