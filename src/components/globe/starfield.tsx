"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { cinematic } from "./cinematic";

/** Deterministic PRNG so the sky is identical on every visit. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const starVertex = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uExposure;
uniform float uDpr;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.75 + 0.25 * sin(uTime * (0.6 + aPhase) + aPhase * 30.0);
  gl_PointSize = aSize * uDpr;
  vA = tw * uExposure;
}`;
const starFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  gl_FragColor = vec4(uColor, smoothstep(1.0, 0.0, d) * vA * uAlpha);
}`;

function cloud(count: number, rMin: number, rMax: number, sizeMin: number, sizeMax: number, seed: number) {
  const rnd = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = rMin + (rMax - rMin) * Math.cbrt(rnd());
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(th) * s * r, u * r, Math.sin(th) * s * r], i * 3);
    size[i] = sizeMin + (sizeMax - sizeMin) * rnd() ** 3;
    phase[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  return g;
}

export function Starfield({ dpr }: { dpr: number }) {
  const stars = useMemo(() => cloud(4200, 70, 90, 0.6, 2.6, 7), []);
  const dust = useMemo(() => cloud(700, 1.7, 7, 0.8, 2.2, 11), []);
  const mats = useMemo(
    () =>
      [
        [new THREE.Color(0.85, 0.92, 1.0), 0.9],
        [new THREE.Color(0.45, 0.75, 1.0), 0.18],
      ].map(
        ([color, alpha]) =>
          new THREE.ShaderMaterial({
            vertexShader: starVertex,
            fragmentShader: starFragment,
            uniforms: { uTime: { value: 0 }, uExposure: { value: 1 }, uDpr: { value: dpr }, uColor: { value: color }, uAlpha: { value: alpha } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    [dpr],
  );
  const dustRef = useRef<THREE.Points>(null);
  useFrame((state, dt) => {
    for (const m of mats) {
      m.uniforms.uTime.value = state.clock.elapsedTime;
      // Stars appear first in the intro, before the planet is lit.
      m.uniforms.uExposure.value = Math.min(1, cinematic.exposure * 1.8 + 0.08);
    }
    if (dustRef.current) dustRef.current.rotation.y += dt * 0.004;
  });
  return (
    <>
      <points geometry={stars} material={mats[0]} frustumCulled={false} />
      <points ref={dustRef} geometry={dust} material={mats[1]} frustumCulled={false} />
    </>
  );
}
