// Streams sharper imagery for the part of the planet under the camera. The base day map is 4k
// (about 10 km a pixel); zoomed in, this keeps a render target covering the visible region filled
// with NASA GIBS tiles of Blue Marble shaded relief and bathymetry at up to about 500 m a pixel, and
// the Earth shader blends it over the base map with feathered edges (uDetail, uDetailRect, uDetailMix).
//
// Everything is drawn on the GPU: each tile is uploaded once (512², about 1 MB) and drawn as a quad
// into the target, in an orthographic camera whose units are degrees of longitude and latitude. When
// the region moves or changes level, the previous target is redrawn into the other one at its new place
// and scale, so the view never falls back to the blurry base map while the new tiles arrive. The rect
// uniform switches in the same frame as the target, so imagery never lands in the wrong place.
import * as THREE from "three";
import { toLatLon } from "@/lib/geo";

const LAYER = "BlueMarble_ShadedRelief_Bathymetry";
const url = (z: number, row: number, col: number) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${LAYER}/default/2004-08-01/500m/${z}/${row}/${col}.jpeg`;

const MIN_Z = 4;
const MAX_Z = 7; // the 500 m tile matrix ends at level 7 (about 490 m a pixel)
/** Degrees covered by one 512 px tile at level z (GIBS EPSG:4326: 288° at level 0). */
export const tileDeg = (z: number) => 288 / 2 ** z;
/** Pixels per degree at level z. */
export const pxPerDeg = (z: number) => 512 / tileDeg(z);
const colsAt = (z: number) => Math.round(360 / tileDeg(z));
const rowsAt = (z: number) => Math.ceil(180 / tileDeg(z));

/** The base 4k day map's resolution: below this need there is nothing to add. */
const BASE_PX_PER_DEG = 4096 / 360;
/** Turn on above this multiple of the base resolution, off below the lower one (no flicker at the edge). */
const ON = 1.3;
const OFF = 1.12;

type Rect = { z: number; lon0: number; lat0: number; lonSpan: number; latSpan: number };

/**
 * Picks the level and region for a camera at `dist` (Earth radii from the centre) above (lat, lon).
 * `prevZ` keeps the current level through small zoom changes; `wasOn` applies the on/off hysteresis.
 */
export function planRect(
  lat: number,
  lon: number,
  dist: number,
  fovDeg: number,
  aspect: number,
  screenPx: number,
  cw: number,
  ch: number,
  prevZ = 0,
  wasOn = false,
): Rect | null {
  const h = dist - 1;
  if (h <= 0) return null;
  const tanV = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const horizon = Math.acos(1 / dist);
  // Ground half-extents seen across and up the screen, capped at the horizon (degrees).
  const halfH = Math.min(horizon, h * tanV * Math.max(1, aspect)) * (180 / Math.PI);
  const halfV = Math.min(horizon, (h * tanV) / Math.min(1, aspect)) * (180 / Math.PI);
  const need = screenPx / (2 * halfH);
  if (need < BASE_PX_PER_DEG * (wasOn ? OFF : ON)) return null;
  const cos = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const ideal = Math.log2(need / pxPerDeg(0));
  let z = Math.ceil(ideal);
  // Stay on the current level while the ideal one is within a little of it.
  if (prevZ && ideal > prevZ - 1 - 0.2 && ideal <= prevZ + 0.2) z = prevZ;
  z = Math.max(MIN_Z, Math.min(MAX_Z, z));
  // The target must cover the whole view (with margin for the feathered edge): give up resolution first.
  const covers = (zz: number) => ch / pxPerDeg(zz) >= 2 * halfV * 1.3 && cw / pxPerDeg(zz) / cos >= Math.min(360, (2 * halfH * 1.3) / cos);
  while (z > MIN_Z && !covers(z)) z--;
  // Quantise the latitude scale so small north-south moves keep the same spans (and a 1:1 redraw).
  const cosQ = Math.max(0.2, Math.round(cos * 40) / 40);
  const latSpan = Math.min(180, ch / pxPerDeg(z));
  const lonSpan = Math.min(360, cw / pxPerDeg(z) / cosQ);
  // Snap the centre to an eighth of the span so small camera moves do not re-lay the target.
  const sLat = latSpan / 8;
  const sLon = lonSpan / 8;
  const cLat = Math.max(-90 + latSpan / 2, Math.min(90 - latSpan / 2, Math.round(lat / sLat) * sLat));
  const cLon = Math.round(lon / sLon) * sLon;
  return { z, lat0: cLat - latSpan / 2, lon0: cLon - lonSpan / 2, latSpan, lonSpan };
}

const quadVertex = /* glsl */ `
uniform vec4 uvRect;
varying vec2 vUv;
void main() {
  vUv = uvRect.xy + uv * uvRect.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// Raw bytes in, raw bytes out: the target holds sRGB-encoded colour, decoded in the Earth shader.
const quadFragment = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
void main() { gl_FragColor = texture2D(map, vUv); }`;

type Job = { z: number; row: number; col: number };

/** GPU-resident tiles kept for redraws (each about 1 MB). */
const GPU_TILES = 72;
/** New tile uploads per frame, so a re-layout never stalls one frame. */
const UPLOADS_PER_FRAME = 6;
/** Decoded images kept for re-upload. */
const IMAGE_CACHE = 400;

export class DetailTiles {
  /** u0, v0, uSpan, vSpan of the target in the globe's UV space. */
  readonly rect = new THREE.Vector4(0, 0, 1, 1);
  /** Fades the detail in and out (0 when inactive). */
  mix = 0;
  private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private front = 0;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private quad = new THREE.PlaneGeometry(1, 1);
  private meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private used = 0;
  private current: Rect | null = null;
  private key = "";
  private images = new Map<string, HTMLImageElement>();
  private gpu = new Map<string, THREE.Texture>();
  private loading = new Set<string>();
  private fetchQueue: (Job & { d: number })[] = [];
  /** Tiles waiting to be drawn into the front target, nearest first. */
  private drawQueue: Job[] = [];
  private pendingLayout: Rect | null = null;
  private lastPlan = 0;
  private active = false;
  private disposed = false;
  private clear = new THREE.Color();

  constructor(readonly w: number, readonly h: number, anisotropy = 1) {
    const make = () => {
      const t = new THREE.WebGLRenderTarget(w, h, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      });
      t.texture.colorSpace = THREE.NoColorSpace;
      t.texture.anisotropy = anisotropy;
      return t;
    };
    this.targets = [make(), make()];
    this.cam.position.z = 1;
  }

  /** The texture the Earth shader samples. It alternates between two targets. */
  get texture() {
    return this.targets[this.front].texture;
  }

  /** Call every frame, before the scene renders. */
  update(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, screenPx: number, dt: number) {
    if (this.disposed) return;
    const now = performance.now();
    if (now - this.lastPlan > 100) {
      this.lastPlan = now;
      const p = camera.position;
      const { lat, lon } = toLatLon(p.x, p.y, p.z);
      const plan = planRect(lat, lon, p.length(), camera.fov, camera.aspect, screenPx, this.w, this.h, this.current?.z ?? 0, this.active);
      this.active = !!plan;
      if (plan) {
        const key = `${plan.z}|${plan.lat0.toFixed(4)}|${plan.lon0.toFixed(4)}|${plan.latSpan.toFixed(4)}|${plan.lonSpan.toFixed(4)}`;
        if (key !== this.key) {
          this.key = key;
          this.pendingLayout = plan;
        }
      }
    }
    this.mix += ((this.active && this.current ? 1 : 0) - this.mix) * Math.min(1, dt * 4);
    this.render(gl);
    this.pump();
  }

  private render(gl: THREE.WebGLRenderer) {
    const layout = this.pendingLayout;
    if (!layout && !this.drawQueue.length) return;
    this.used = 0;
    let uploads = 0;
    const old = this.current;
    let clear = false;
    if (layout) {
      this.pendingLayout = null;
      // Draw into the back target, starting from the old view moved to its new place.
      const back = 1 - this.front;
      clear = true;
      if (old && this.mix > 0.001) {
        for (const shift of [-360, 0, 360]) this.addQuad(this.targets[this.front].texture, old.lon0 + shift, old.lat0, old.lonSpan, old.latSpan, [0, 0, 1, 1], 1);
      } else {
        // Nothing to carry over: stretch already-uploaded parent tiles in as placeholders.
        this.eachTile(layout, (row, col) => {
          if (layout.z <= MIN_Z) return;
          const pid = this.id(layout.z - 1, row >> 1, Math.floor(col / 2));
          const tex = this.gpu.get(pid);
          if (tex) this.addTile(tex, layout.z, row, col, [((col % 2) + 2) % 2, row % 2], 0);
        });
      }
      this.current = layout;
      this.front = back;
      this.rect.set((layout.lon0 + 180) / 360, (layout.lat0 + 90) / 180, layout.lonSpan / 360, layout.latSpan / 180);
      this.queueLayout(layout);
    }
    // Draw queued tiles (all of them if already uploaded; a few new uploads a frame).
    const r = this.current!;
    const rest: Job[] = [];
    for (const j of this.drawQueue) {
      if (j.z !== r.z) continue;
      const id = this.id(j.z, j.row, j.col);
      let tex = this.gpu.get(id);
      if (!tex) {
        const img = this.images.get(id);
        if (!img) continue; // not loaded yet: the fetch queue will bring it back
        if (uploads >= UPLOADS_PER_FRAME) {
          rest.push(j);
          continue;
        }
        uploads++;
        tex = this.upload(id, img);
      } else {
        // Refresh its place in the LRU.
        this.gpu.delete(id);
        this.gpu.set(id, tex);
      }
      this.addTile(tex, j.z, j.row, j.col, null, 2);
    }
    this.drawQueue = rest;
    if (!this.used && !clear) return;

    const target = this.targets[this.front];
    const prevTarget = gl.getRenderTarget();
    const prevAuto = gl.autoClear;
    gl.getClearColor(this.clear);
    const prevAlpha = gl.getClearAlpha();
    gl.autoClear = false;
    gl.setRenderTarget(target);
    if (clear) {
      gl.setClearColor(0x000000, 0);
      gl.clear(true, false, false);
    }
    for (let i = this.used; i < this.meshes.length; i++) this.meshes[i].visible = false;
    this.cam.left = r.lon0;
    this.cam.right = r.lon0 + r.lonSpan;
    this.cam.bottom = r.lat0;
    this.cam.top = r.lat0 + r.latSpan;
    this.cam.updateProjectionMatrix();
    gl.render(this.scene, this.cam);
    gl.setRenderTarget(prevTarget);
    gl.setClearColor(this.clear, prevAlpha);
    gl.autoClear = prevAuto;
    // Drop references so old textures can be released.
    for (let i = 0; i < this.used; i++) this.meshes[i].material.uniforms.map.value = null;
    this.trimGpu();
  }

  /** Every tile (unwrapped column) that intersects a rect. */
  private eachTile(r: Rect, fn: (row: number, col: number) => void) {
    const d = tileDeg(r.z);
    const row0 = Math.max(0, Math.floor((90 - (r.lat0 + r.latSpan)) / d));
    const row1 = Math.min(rowsAt(r.z) - 1, Math.floor((90 - r.lat0) / d));
    const col0 = Math.floor((r.lon0 + 180) / d);
    const col1 = Math.floor((r.lon0 + r.lonSpan + 180) / d);
    for (let row = row0; row <= row1; row++) for (let col = col0; col <= col1; col++) fn(row, col);
  }

  private queueLayout(r: Rect) {
    const d = tileDeg(r.z);
    const cLat = r.lat0 + r.latSpan / 2;
    const cLon = r.lon0 + r.lonSpan / 2;
    const jobs: (Job & { d: number })[] = [];
    this.eachTile(r, (row, col) => {
      const tLat = 90 - (row + 0.5) * d;
      const tLon = -180 + (col + 0.5) * d;
      jobs.push({ z: r.z, row, col, d: Math.hypot(tLat - cLat, tLon - cLon) });
    });
    jobs.sort((a, b) => a.d - b.d);
    this.drawQueue = jobs.map(({ z, row, col }) => ({ z, row, col }));
    this.fetchQueue = jobs.filter((j) => !this.images.has(this.id(j.z, j.row, j.col)));
  }

  private mesh(order: number) {
    let m = this.meshes[this.used];
    if (!m) {
      m = new THREE.Mesh(
        this.quad,
        new THREE.ShaderMaterial({
          uniforms: { map: { value: null }, uvRect: { value: new THREE.Vector4(0, 0, 1, 1) } },
          vertexShader: quadVertex,
          fragmentShader: quadFragment,
          depthTest: false,
          depthWrite: false,
          transparent: true,
        }),
      );
      m.frustumCulled = false;
      this.meshes.push(m);
      this.scene.add(m);
    }
    this.used++;
    m.visible = true;
    m.renderOrder = order * 10000 + this.used;
    return m;
  }

  private addQuad(tex: THREE.Texture, lon0: number, lat0: number, lonSpan: number, latSpan: number, uv: [number, number, number, number], order: number) {
    const m = this.mesh(order);
    m.position.set(lon0 + lonSpan / 2, lat0 + latSpan / 2, 0);
    m.scale.set(lonSpan, latSpan, 1);
    m.material.uniforms.map.value = tex;
    (m.material.uniforms.uvRect.value as THREE.Vector4).set(...uv);
  }

  /** A tile at its unwrapped column; `quarter` draws one quarter of a parent tile in its place. */
  private addTile(tex: THREE.Texture, z: number, row: number, col: number, quarter: [number, number] | null, order: number) {
    const d = tileDeg(z);
    const uv: [number, number, number, number] = quarter ? [quarter[0] * 0.5, 0.5 - quarter[1] * 0.5, 0.5, 0.5] : [0, 0, 1, 1];
    this.addQuad(tex, -180 + col * d, 90 - (row + 1) * d, d, d, uv, order);
  }

  private upload(id: string, img: HTMLImageElement) {
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.gpu.set(id, tex);
    return tex;
  }

  private trimGpu() {
    while (this.gpu.size > GPU_TILES) {
      const k = this.gpu.keys().next().value!;
      this.gpu.get(k)!.dispose();
      this.gpu.delete(k);
    }
  }

  private id(z: number, row: number, col: number) {
    const n = colsAt(z);
    return `${z}/${row}/${((col % n) + n) % n}`;
  }

  private pump() {
    while (this.loading.size < 6 && this.fetchQueue.length) {
      const t = this.fetchQueue.shift()!;
      const id = this.id(t.z, t.row, t.col);
      if (this.images.has(id) || this.loading.has(id)) continue;
      this.loading.add(id);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const [z, row, col] = id.split("/").map(Number);
      img.onload = () => {
        this.loading.delete(id);
        if (this.disposed) return;
        this.images.set(id, img);
        if (this.images.size > IMAGE_CACHE) this.images.delete(this.images.keys().next().value!);
        // Queue every placement of this tile in the current view (it can appear twice across the antimeridian).
        const r = this.current;
        if (!r || r.z !== z) return;
        const n = colsAt(z);
        const d = tileDeg(z);
        const c0 = Math.floor((r.lon0 + 180) / d);
        const c1 = Math.floor((r.lon0 + r.lonSpan + 180) / d);
        for (let c = c0; c <= c1; c++) if (((c % n) + n) % n === col) this.drawQueue.push({ z, row, col: c });
      };
      img.onerror = () => this.loading.delete(id);
      img.src = url(z, row, col);
    }
  }

  /** Pairs with dispose(): React may unmount and remount the same instance (Strict Mode, fast refresh). */
  start() {
    this.disposed = false;
    this.key = "";
    this.current = null;
    this.mix = 0;
  }

  dispose() {
    this.disposed = true;
    for (const t of this.targets) t.dispose();
    for (const t of this.gpu.values()) t.dispose();
    this.gpu.clear();
  }
}
