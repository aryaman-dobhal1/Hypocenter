"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { atmosphereFragment, atmosphereVertex, cloudsFragment, earthFragment, earthVertex } from "./shaders";
import { cinematic, clipPlanes, sunDirection } from "./cinematic";
import { useStore } from "@/state/store";
import { DetailTiles } from "./detail-tiles";

/** 4k day, night and cloud maps on laptop and desktop screens, 2k on phones and small tablets. */
function textureSet() {
  const w = typeof window !== "undefined" ? Math.max(window.innerWidth, window.innerHeight) * Math.min(2, window.devicePixelRatio || 1) : 0;
  const r = w >= 1200 ? "4k" : "2k";
  return { day: `/textures/day-${r}.webp`, night: `/textures/night-${r}.webp`, normal: "/textures/normal-2k.webp", spec: "/textures/specular-2k.webp", clouds: `/textures/clouds-${r}.webp` };
}

export function Earth() {
  const set = useMemo(() => textureSet(), []);
  const [day, night, normal, spec, clouds] = useTexture([set.day, set.night, set.normal, set.spec, set.clouds]);
  const gl = useThree((s) => s.gl);
  // Streamed close-up imagery, in a render target shaped like the screen and about 1.4 times its size
  // each way (so it covers the view with room for the feathered edge), capped by the GPU's limits.
  const detail = useMemo(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sw = window.innerWidth * dpr;
    const sh = window.innerHeight * dpr;
    const aspect = Math.min(2.2, Math.max(1 / 2.2, sw / Math.max(1, sh)));
    const cap = Math.max(sw, sh) >= 1400 ? 7e6 : 3e6;
    const px = Math.min(cap, Math.max(2e6, sw * sh * 1.96));
    const max = gl.capabilities.maxTextureSize;
    const h = Math.min(max, Math.round(Math.sqrt(px / aspect)));
    return new DetailTiles(Math.min(max, Math.round(h * aspect)), h, Math.min(8, gl.capabilities.getMaxAnisotropy()));
  }, [gl]);
  useEffect(() => {
    detail.start();
    return () => detail.dispose();
  }, [detail]);
  if (process.env.NODE_ENV !== "production") (window as unknown as { __detail: DetailTiles }).__detail = detail;
  useMemo(() => {
    const aniso = Math.min(16, gl.capabilities.getMaxAnisotropy());
    for (const t of [day, night]) t.colorSpace = THREE.SRGBColorSpace;
    for (const t of [day, night, normal, spec, clouds]) {
      t.anisotropy = aniso;
      t.wrapS = THREE.RepeatWrapping;
    }
  }, [day, night, normal, spec, clouds, gl]);

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: earthFragment,
        uniforms: {
          uDay: { value: day },
          uNight: { value: night },
          uNormal: { value: normal },
          uSpec: { value: spec },
          uClouds: { value: clouds },
          uCloudOffset: { value: 0 },
          uCloudShadow: { value: 1 },
          uSun: { value: sunDirection },
          uExposure: { value: 1 },
          uNightBoost: { value: 1 },
          uDetail: { value: detail.texture },
          uDetailRect: { value: detail.rect },
          uDetailMix: { value: 0 },
        },
        clipping: true,
        clippingPlanes: clipPlanes,
      }),
    [day, night, normal, spec, clouds, detail],
  );

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: `#include <clipping_planes_pars_fragment>\n${cloudsFragment.replace("void main() {", "void main() {\n  #include <clipping_planes_fragment>")}`,
        uniforms: { uClouds: { value: clouds }, uSun: { value: sunDirection }, uExposure: { value: 1 }, uOffset: { value: 0 } },
        transparent: true,
        depthWrite: false,
        clipping: true,
        clippingPlanes: clipPlanes,
      }),
    [clouds],
  );

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: { uSun: { value: sunDirection }, uExposure: { value: 1 } },
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  const cloudMesh = useRef<THREE.Mesh>(null);
  const atmo = useRef<THREE.Mesh>(null);
  const showClouds = useStore((s) => s.layers.clouds);
  const sectionOn = useStore((s) => s.section !== null);

  useFrame((state, dt) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    detail.update(gl, cam, Math.max(state.size.width, state.size.height) * state.viewport.dpr, dt);
    earthMat.uniforms.uDetail.value = detail.texture;
    earthMat.uniforms.uDetailMix.value = useStore.getState().section ? 0 : detail.mix;
    const e = cinematic.exposure;
    earthMat.uniforms.uExposure.value = e;
    cloudMat.uniforms.uExposure.value = e;
    atmoMat.uniforms.uExposure.value = e;
    earthMat.uniforms.uNightBoost.value = useStore.getState().lighting === "night" ? 1.6 : 1;
    // Clouds drift slowly against the surface.
    cloudMat.uniforms.uOffset.value = (cloudMat.uniforms.uOffset.value + dt * 0.0016) % 1;
    earthMat.uniforms.uCloudOffset.value = cloudMat.uniforms.uOffset.value;
    const st = useStore.getState();
    earthMat.uniforms.uCloudShadow.value = st.layers.clouds && st.section === null ? 1 : 0;
  });

  return (
    <group>
      <mesh material={earthMat} renderOrder={0}>
        <sphereGeometry args={[1, 192, 96]} />
      </mesh>
      {showClouds && !sectionOn && (
        <mesh ref={cloudMesh} material={cloudMat} scale={1.008} renderOrder={1}>
          <sphereGeometry args={[1, 128, 64]} />
        </mesh>
      )}
      {!sectionOn && (
        <mesh ref={atmo} material={atmoMat} scale={1.16} renderOrder={2}>
          <sphereGeometry args={[1, 96, 48]} />
        </mesh>
      )}
    </group>
  );
}
