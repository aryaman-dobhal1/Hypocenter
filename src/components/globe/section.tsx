"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "@/state/store";
import { EARTH_RADIUS_KM, sectionPlaneNormal, toVec } from "@/lib/geo";
import { clipPlanes, sectionPlane } from "./cinematic";

/** Radii (km) of the main boundaries in the Preliminary Reference Earth Model (Dziewonski & Anderson, 1981). */
export const LAYERS = [
  { name: "Inner core", note: "solid iron–nickel", top: 1221.5 },
  { name: "Outer core", note: "liquid iron–nickel", top: 3480 },
  { name: "Lower mantle", note: "660 km to 2,891 km deep", top: 5711 },
  { name: "Transition zone", note: "410–660 km deep", top: 5961 },
  { name: "Upper mantle", note: "below the crust to 410 km", top: 6336 },
  { name: "Crust", note: "about 5–70 km thick", top: EARTH_RADIUS_KM },
];

const discVertex = /* glsl */ `
varying vec3 vPos;
void main() {
  vPos = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`;

const discFragment = /* glsl */ `
uniform float uTime;
uniform float uMix;
varying vec3 vPos;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
float line(float r, float at, float w) { return smoothstep(w, 0.0, abs(r - at)); }

void main() {
  float rk = length(vPos) * 6371.0;
  vec2 q = vPos.xy * 7.0 + vPos.z * 3.0;
  float n = fbm(q + vec2(uTime * 0.02, -uTime * 0.015));
  vec3 c;
  // Colours are linear; kept dark above the core so hypocentres stay the brightest thing in the mantle.
  if (rk < 1221.5) {
    c = mix(vec3(1.0, 0.82, 0.48), vec3(0.95, 0.55, 0.16), rk / 1221.5) * (0.92 + 0.16 * n);
  } else if (rk < 3480.0) {
    float t = (rk - 1221.5) / (3480.0 - 1221.5);
    float flow = fbm(q * 1.6 + vec2(uTime * 0.05, uTime * 0.03));
    c = mix(vec3(0.8, 0.26, 0.04), vec3(0.32, 0.05, 0.012), t) * (0.7 + 0.5 * flow);
  } else if (rk < 5711.0) {
    float t = (rk - 3480.0) / (5711.0 - 3480.0);
    c = mix(vec3(0.075, 0.016, 0.008), vec3(0.022, 0.009, 0.01), t) * (0.8 + 0.4 * n);
  } else if (rk < 5961.0) {
    c = vec3(0.016, 0.009, 0.012) * (0.85 + 0.3 * n);
  } else if (rk < 6336.0) {
    c = vec3(0.011, 0.01, 0.016) * (0.85 + 0.3 * n);
  } else {
    c = vec3(0.09, 0.1, 0.12);
  }
  // Layer boundaries.
  float w = 5.0;
  float b = line(rk, 1221.5, w) + line(rk, 3480.0, w) + line(rk, 5711.0, w) * 0.5 + line(rk, 5961.0, w) * 0.4;
  c += vec3(1.0, 0.55, 0.25) * b * 0.12;
  // Depth-class guides at 70 and 300 km (shallow / intermediate / deep).
  float g = line(rk, 6371.0 - 70.0, 1.6) + line(rk, 6371.0 - 300.0, 1.6);
  c += vec3(0.0, 0.5, 0.7) * g * 0.25;
  gl_FragColor = vec4(c, uMix);
  #include <colorspace_fragment>
}`;

/** A text label drawn to a canvas texture: no extra React roots, and it scales with the diagram like a printed figure. */
function TextSprite({ text, position, color, height = 0.0072, spacing = 0 }: { text: string; position: THREE.Vector3; color: string; height?: number; spacing?: number }) {
  const { material, aspect } = useMemo(() => {
    const px = 48;
    const font = `500 ${px}px ${getComputedStyle(document.body).fontFamily}`;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    ctx.font = font;
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing * px}px`;
    const w = Math.ceil(ctx.measureText(text).width + px * 0.5);
    c.width = w;
    c.height = Math.ceil(px * 1.4);
    ctx.font = font;
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing * px}px`;
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.fillText(text, px * 0.25, c.height / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { material: new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }), aspect: c.width / c.height };
  }, [text, color, spacing]);
  useEffect(
    () => () => {
      material.map?.dispose();
      material.dispose();
    },
    [material],
  );
  return <sprite material={material} position={position} scale={[height * aspect, height, 1]} renderOrder={12} />;
}

function Labels({ lat, lon, n }: { lat: number; lon: number; n: [number, number, number] }) {
  // Labels run down the radius under the profile centre, pushed to the ocean side (screen right) away from the slab.
  const p = toVec(lat, lon);
  const side = new THREE.Vector3(...p).cross(new THREE.Vector3(...n)).normalize();
  const at = (rKm: number, off: number) => {
    const r = rKm / EARTH_RADIUS_KM;
    return new THREE.Vector3(...p).multiplyScalar(r).addScaledVector(side, off).addScaledVector(new THREE.Vector3(...n), 0.002);
  };
  const mids = [610, 2350, 4600, 5836, 6150];
  const names = ["INNER CORE", "OUTER CORE", "LOWER MANTLE", "TRANSITION ZONE", "UPPER MANTLE"];
  return (
    <>
      {names.map((name, i) => (
        <TextSprite key={name} text={name} position={at(mids[i], 0.165)} color="rgba(255,255,255,0.62)" spacing={0.18} height={i < 3 ? 0.013 : 0.0095} />
      ))}
      {[0, 70, 300, 410, 660].map((d) => (
        <TextSprite key={d} text={`${d} km`} position={at(EARTH_RADIUS_KM - d, 0.108)} color="rgba(0,217,255,0.9)" height={0.0092} />
      ))}
    </>
  );
}

export function SectionView() {
  const section = useStore((s) => s.section);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: discVertex,
        fragmentShader: discFragment,
        uniforms: { uTime: { value: 0 }, uMix: { value: 1 } },
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  const n = useMemo(() => (section ? sectionPlaneNormal(section.lat, section.lon, section.azimuth) : null), [section]);

  // The clipping plane removes the half of the Earth facing the camera (dot(n, x) > 0).
  useEffect(() => {
    if (n) {
      sectionPlane.normal.set(-n[0], -n[1], -n[2]);
      sectionPlane.constant = 0;
      if (!clipPlanes.includes(sectionPlane)) clipPlanes.push(sectionPlane);
    } else clipPlanes.length = 0;
    return () => {
      clipPlanes.length = 0;
    };
  }, [n]);

  const quaternion = useMemo(() => (n ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n)) : null), [n]);
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime;
  });
  useEffect(() => () => mat.dispose(), [mat]);

  if (!section || !n || !quaternion) return null;
  return (
    <group>
      <mesh material={mat} quaternion={quaternion} position={[n[0] * 0.0004, n[1] * 0.0004, n[2] * 0.0004]} renderOrder={3}>
        <circleGeometry args={[1, 256]} />
      </mesh>
      <Labels lat={section.lat} lon={section.lon} n={n} />
    </group>
  );
}
