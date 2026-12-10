"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "@/state/store";
import { toVec } from "@/lib/geo";
import { RAMPS } from "./shaders";
import { dataUniforms } from "./data-uniforms";

const liveVertex = /* glsl */ `
${RAMPS}
attribute float aMag;
attribute float aAgeH;
attribute float aSel;
uniform float uScale;
uniform float uPalette;
uniform float uMode;
attribute float aDepth;
varying vec3 vColor;
varying float vA;
varying float vSel;
void main() {
  vec4 mv = modelViewMatrix * vec4(position * 1.0016, 1.0);
  // Pull the sprite toward the camera so the curved surface beside it doesn't cut it in half.
  mv.xyz += normalize(-mv.xyz) * 0.01;
  gl_Position = projectionMatrix * mv;
  float m = max(aMag, 1.0);
  float recent = exp(-aAgeH / 6.0);
  gl_PointSize = (9.0 + pow(1.8, m - 2.5) * 3.0) * (1.0 + recent * 0.4) * uScale + aSel * 10.0 * uScale;
  vColor = uMode > 0.5 && uMode < 1.5 ? (uPalette < 0.5 ? depthRamp(aDepth) : depthRampCb(aDepth)) : (uPalette < 0.5 ? magRamp(max(m, 4.5)) : magRampCb(m));
  // Live feeds reach down to M2.5, below the historical ramp: everything under M5.5 is cyan and size carries
  // the magnitude; stronger events take the ramp's orange and red.
  if (!(uMode > 0.5 && uMode < 1.5)) vColor = uPalette < 0.5 ? magRamp(max(m, 5.5)) : magRampCb(m);
  vA = 0.7 + 0.3 * recent;
  vSel = aSel;
}`;
const liveFragment = /* glsl */ `
varying vec3 vColor;
varying float vA;
varying float vSel;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  // A solid dot with a dark rim, so it holds up on bright land, cloud and ice.
  float dot_ = smoothstep(0.62, 0.5, d);
  float rim = smoothstep(1.0, 0.8, d) * (1.0 - dot_);
  vec3 col = mix(vec3(0.02, 0.03, 0.05), vSel > 0.5 ? vec3(1.0) : vColor, dot_);
  float a = max(dot_, rim * 0.55) * vA;
  if (vSel > 0.5) { col = vec3(1.0); a = max(a, smoothstep(0.1, 0.0, abs(d - 0.86))); }
  gl_FragColor = vec4(col, a);
}`;

const pulseVertex = /* glsl */ `
attribute vec3 aDir;
attribute float aStart;
attribute float aMag;
uniform float uNow;
varying vec2 vL;
varying float vT;
void main() {
  float t = (uNow - aStart) / 4.0;
  if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vT = t;
  vL = position.xy;
  vec3 up = aDir;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(up, east);
  float R = 0.04 + 0.025 * max(aMag - 3.0, 0.0);
  vec3 p = up * 1.003 + (east * position.x + north * position.y) * R;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const pulseFragment = /* glsl */ `
varying vec2 vL;
varying float vT;
void main() {
  float d = length(vL);
  float r = sqrt(vT);
  float a = (smoothstep(0.05, 0.0, abs(d - r)) + 0.6 * smoothstep(0.04, 0.0, abs(d - r * 0.6))) * (1.0 - vT);
  gl_FragColor = vec4(0.0, 0.85, 1.0, a);
}`;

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

const REDUCED = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Ring = { lat: number; lon: number; size: number; color: [number, number, number]; phase: number };

function Rings({ rings, period, strength }: { rings: Ring[]; period: number; strength: number }) {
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
  useFrame(() => {
    // With reduced motion the rings hold still, part-way out.
    mat.uniforms.uNow.value = REDUCED ? 0.35 * period : performance.now() / 1000;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (!rings.length) return null;
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={9} />;
}

const ORANGE: [number, number, number] = [1.0, 0.42, 0.21];
const RED: [number, number, number] = [1.0, 0.19, 0.31];
const CYAN: [number, number, number] = [0.0, 0.85, 1.0];
const WHITE: [number, number, number] = [0.9, 0.97, 1.0];

/** Strong events in the feed get a slow pulse; the hovered or selected one a bright beacon. */
function LiveRings() {
  const live = useStore((s) => s.live);
  const hover = useStore((s) => s.hoverLive);
  const selected = useStore((s) => s.selected);
  const strong = useMemo<Ring[]>(
    () =>
      live
        .filter((e) => (e.mag ?? 0) >= 5)
        .sort((a, b) => (b.mag ?? 0) - (a.mag ?? 0))
        .slice(0, 60)
        .map((e, i) => {
          const m = e.mag ?? 5;
          return { lat: e.lat, lon: e.lon, size: 0.03 + 0.018 * (m - 5), color: m >= 7 ? RED : m >= 6 ? ORANGE : CYAN, phase: (i * 0.618) % 1 };
        }),
    [live],
  );
  const beacon = useMemo<Ring[]>(() => {
    const ids = [selected?.kind === "live" ? selected.id : null, hover].filter((x): x is string => !!x);
    return [...new Set(ids)].flatMap((id) => {
      const e = live.find((v) => v.id === id);
      return e ? [{ lat: e.lat, lon: e.lon, size: 0.035 + 0.008 * Math.max(0, (e.mag ?? 3) - 3), color: WHITE, phase: 0 }] : [];
    });
  }, [live, hover, selected]);
  return (
    <>
      <Rings rings={strong} period={3.2} strength={0.55} />
      <Rings rings={beacon} period={1.6} strength={1} />
    </>
  );
}

/** Live USGS events on the globe, plus the "heartbeat" pulse for events that arrive while the page is open. */
export function LiveLayer() {
  const live = useStore((s) => s.live);
  const pulses = useStore((s) => s.pulses);
  const selected = useStore((s) => s.selected);
  const hover = useStore((s) => s.hoverLive);
  // Ages are measured from the moment the feed was received, so they refresh with every poll.
  const fetched = useStore((s) => s.feedStatus.fetched);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = live.length;
    const pos = new Float32Array(n * 3);
    const mag = new Float32Array(n);
    const age = new Float32Array(n);
    const depth = new Float32Array(n);
    const sel = new Float32Array(n);
    const nowMs = fetched ?? 0;
    live.forEach((e, i) => {
      pos.set(toVec(e.lat, e.lon), i * 3);
      mag[i] = e.mag ?? 0;
      age[i] = Math.max(0, (nowMs - e.time) / 3_600_000);
      depth[i] = e.depth;
      sel[i] = (selected?.kind === "live" && selected.id === e.id) || hover === e.id ? 1 : 0;
    });
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aMag", new THREE.BufferAttribute(mag, 1));
    g.setAttribute("aAgeH", new THREE.BufferAttribute(age, 1));
    g.setAttribute("aDepth", new THREE.BufferAttribute(depth, 1));
    g.setAttribute("aSel", new THREE.BufferAttribute(sel, 1));
    return g;
  }, [live, selected, hover, fetched]);

  const pointMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: liveVertex,
        fragmentShader: liveFragment,
        uniforms: { uScale: dataUniforms.uScale, uPalette: dataUniforms.uPalette, uMode: dataUniforms.uMode },
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  const pulseGeo = useMemo(() => {
    const base = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    const n = Math.max(pulses.length, 1);
    const dir = new Float32Array(n * 3);
    const start = new Float32Array(n).fill(-1e9);
    const mag = new Float32Array(n);
    pulses.forEach((p, i) => {
      dir.set(toVec(p.lat, p.lon), i * 3);
      start[i] = p.at / 1000;
      mag[i] = p.mag;
    });
    g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
    g.setAttribute("aStart", new THREE.InstancedBufferAttribute(start, 1));
    g.setAttribute("aMag", new THREE.InstancedBufferAttribute(mag, 1));
    g.instanceCount = pulses.length;
    return g;
  }, [pulses]);
  const pulseMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: pulseVertex,
        fragmentShader: pulseFragment,
        uniforms: { uNow: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useFrame(() => {
    pulseMat.uniforms.uNow.value = Date.now() / 1000;
  });

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => pulseGeo.dispose(), [pulseGeo]);

  return (
    <>
      <points geometry={geometry} material={pointMat} frustumCulled={false} renderOrder={8} />
      {pulses.length > 0 && <mesh geometry={pulseGeo} material={pulseMat} frustumCulled={false} renderOrder={9} />}
      <LiveRings />
    </>
  );
}
