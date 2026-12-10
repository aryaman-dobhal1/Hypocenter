"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "@/state/store";
import { toVec } from "@/lib/geo";

const ringVertex = /* glsl */ `
varying vec2 vL;
void main() {
  vL = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const ringFragment = /* glsl */ `
uniform float uTime;
varying vec2 vL;
void main() {
  float d = length(vL);
  float a = 0.0;
  // Two rings expanding out of phase, and a steady inner circle.
  for (int k = 0; k < 2; k++) {
    float t = fract(uTime / 2.6 + float(k) * 0.5);
    a += smoothstep(0.035, 0.0, abs(d - t)) * (1.0 - t);
  }
  a += smoothstep(0.03, 0.0, abs(d - 0.16)) * 0.9;
  gl_FragColor = vec4(1.0, 0.42, 0.21, a);
}`;
const beamVertex = /* glsl */ `
varying float vY;
void main() {
  vY = position.y + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const beamFragment = /* glsl */ `
varying float vY;
void main() {
  gl_FragColor = vec4(1.0, 0.55, 0.3, (1.0 - vY) * 0.85);
}`;

/** A beacon at the archive earthquake being viewed: expanding rings on the surface and a light beam whose height follows magnitude. */
export function ArchiveMarker() {
  const marker = useStore((s) => s.marker);
  const ringMat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: ringVertex, fragmentShader: ringFragment, uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    [],
  );
  const beamMat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: beamVertex, fragmentShader: beamFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    [],
  );
  useFrame((s) => {
    ringMat.uniforms.uTime.value = s.clock.elapsedTime;
  });
  useEffect(
    () => () => {
      ringMat.dispose();
      beamMat.dispose();
    },
    [ringMat, beamMat],
  );

  const pose = useMemo(() => {
    if (!marker) return null;
    const up = new THREE.Vector3(...toVec(marker.lat, marker.lon));
    const ringQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
    const beamQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    const height = 0.08 + 0.05 * Math.max(0, marker.mag - 6);
    const radius = 0.05 + 0.025 * Math.max(0, marker.mag - 6);
    return { up, ringQ, beamQ, height, radius };
  }, [marker]);

  if (!pose) return null;
  return (
    <group>
      <mesh material={ringMat} quaternion={pose.ringQ} position={pose.up.clone().multiplyScalar(1.003)} scale={pose.radius} renderOrder={10}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <mesh material={beamMat} quaternion={pose.beamQ} position={pose.up.clone().multiplyScalar(1 + pose.height / 2)} renderOrder={10}>
        <cylinderGeometry args={[0.0022, 0.0022, pose.height, 8, 1, true]} />
      </mesh>
    </group>
  );
}
