import * as THREE from "three";

/** Mutable values the intro and camera tours animate directly, read by the scene every frame. */
export const cinematic = {
  exposure: 1,
  reveal: 1,
  /** Set while a GSAP sequence owns the camera. */
  cameraLocked: false,
  /** Smoothed playhead speed in days per second, used to scale flashes and rings. */
  headVelocity: 0,
};

/** Direction toward the Sun, shared by every lit material. Updated once per frame. */
export const sunDirection = new THREE.Vector3(0.6, 0.35, 0.7).normalize();

/** The current section clipping plane; materials reference the same object. */
export const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
export const clipPlanes: THREE.Plane[] = [];
