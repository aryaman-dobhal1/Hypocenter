// Streams sharper imagery for the part of the planet under the camera. The base day map is 4k
// (about 10 km a pixel); zoomed in, this fills a canvas covering the visible region with NASA
// GIBS tiles of Blue Marble shaded relief and bathymetry at up to about 500 m a pixel, and the
// Earth shader blends it over the base map with feathered edges (uDetail, uDetailRect, uDetailMix).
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

type Rect = { z: number; lon0: number; lat0: number; lonSpan: number; latSpan: number };

/** Picks the level and region for a camera at `dist` (Earth radii from the centre) above (lat, lon). */
export function planRect(lat: number, lon: number, dist: number, fovDeg: number, aspect: number, screenPx: number, cw: number, ch: number): Rect | null {
  const h = dist - 1;
  if (h <= 0) return null;
  const tanV = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const horizon = Math.acos(1 / dist);
  // Ground half-extents seen across and up the screen, capped at the horizon (degrees).
  const halfH = Math.min(horizon, h * tanV * Math.max(1, aspect)) * (180 / Math.PI);
  const halfV = Math.min(horizon, (h * tanV) / Math.min(1, aspect)) * (180 / Math.PI);
  const need = screenPx / (2 * halfH);
  if (need < BASE_PX_PER_DEG * 1.25) return null;
  const cos = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  let z = Math.max(MIN_Z, Math.min(MAX_Z, Math.ceil(Math.log2(need / pxPerDeg(0)))));
  // The canvas must cover the whole view (with margin for the feathered edge): give up resolution first.
  const covers = (zz: number) => ch / pxPerDeg(zz) >= 2 * halfV * 1.3 && (cw / pxPerDeg(zz)) / cos >= Math.min(360, (2 * halfH * 1.3) / cos);
  while (z > MIN_Z && !covers(z)) z--;
  const latSpan = Math.min(180, ch / pxPerDeg(z));
  const lonSpan = Math.min(360, cw / pxPerDeg(z) / cos);
  // Snap the centre to an eighth of the span so small camera moves do not re-lay the canvas.
  const sLat = latSpan / 8;
  const sLon = lonSpan / 8;
  const cLat = Math.max(-90 + latSpan / 2, Math.min(90 - latSpan / 2, Math.round(lat / sLat) * sLat));
  const cLon = Math.round(lon / sLon) * sLon;
  return { z, lat0: cLat - latSpan / 2, lon0: cLon - lonSpan / 2, latSpan, lonSpan };
}

export class DetailTiles {
  readonly texture: THREE.CanvasTexture;
  /** u0, v0, uSpan, vSpan of the canvas in the globe's UV space. */
  readonly rect = new THREE.Vector4(0, 0, 1, 1);
  /** Fades the detail in and out (0 when inactive). */
  mix = 0;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w: number;
  private h: number;
  private current: Rect | null = null;
  private key = "";
  private cache = new Map<string, HTMLImageElement>();
  private loading = new Set<string>();
  private queue: { z: number; row: number; col: number; d: number }[] = [];
  private dirty = false;
  private lastUpload = 0;
  private lastPlan = 0;
  private active = false;
  private disposed = false;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
  }

  /** Call every frame. */
  update(camera: THREE.PerspectiveCamera, screenPx: number, dt: number, anisotropy: number) {
    const now = performance.now();
    if (now - this.lastPlan > 120) {
      this.lastPlan = now;
      const p = camera.position;
      const { lat, lon } = toLatLon(p.x, p.y, p.z);
      const plan = planRect(lat, lon, p.length(), camera.fov, camera.aspect, screenPx, this.w, this.h);
      this.active = !!plan;
      if (plan) this.layout(plan);
    }
    this.mix += ((this.active && this.current ? 1 : 0) - this.mix) * Math.min(1, dt * 4);
    this.pump();
    if (this.dirty && now - this.lastUpload > 180) {
      this.dirty = false;
      this.lastUpload = now;
      this.texture.anisotropy = anisotropy;
      this.texture.needsUpdate = true;
    }
  }

  private layout(r: Rect) {
    const key = `${r.z}|${r.lat0.toFixed(3)}|${r.lon0.toFixed(3)}|${r.latSpan.toFixed(3)}|${r.lonSpan.toFixed(3)}`;
    if (key === this.key) return;
    this.key = key;
    this.current = r;
    this.rect.set((r.lon0 + 180) / 360, (r.lat0 + 90) / 180, r.lonSpan / 360, r.latSpan / 180);
    this.ctx.clearRect(0, 0, this.w, this.h);
    const d = tileDeg(r.z);
    const row0 = Math.max(0, Math.floor((90 - (r.lat0 + r.latSpan)) / d));
    const row1 = Math.min(rowsAt(r.z) - 1, Math.floor((90 - r.lat0) / d));
    const col0 = Math.floor((r.lon0 + 180) / d);
    const col1 = Math.floor((r.lon0 + r.lonSpan + 180) / d);
    const cLat = r.lat0 + r.latSpan / 2;
    const cLon = r.lon0 + r.lonSpan / 2;
    this.queue = [];
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const img = this.cache.get(this.id(r.z, row, col));
        if (img) this.draw(img, r.z, row, col);
        else {
          this.drawParent(r.z, row, col);
          const tLat = 90 - (row + 0.5) * d;
          const tLon = -180 + (col + 0.5) * d;
          this.queue.push({ z: r.z, row, col, d: Math.hypot(tLat - cLat, tLon - cLon) });
        }
      }
    }
    this.queue.sort((a, b) => a.d - b.d);
    this.dirty = true;
  }

  private id(z: number, row: number, col: number) {
    const n = colsAt(z);
    return `${z}/${row}/${((col % n) + n) % n}`;
  }

  /** Draws a tile at its (unwrapped) place in the canvas. */
  private draw(img: HTMLImageElement, z: number, row: number, col: number, src?: [number, number, number, number]) {
    const r = this.current;
    if (!r || r.z !== z) return;
    const d = tileDeg(z);
    const lon = -180 + col * d;
    const latTop = 90 - row * d;
    const x = ((lon - r.lon0) / r.lonSpan) * this.w;
    const y = ((r.lat0 + r.latSpan - latTop) / r.latSpan) * this.h;
    const w = (d / r.lonSpan) * this.w;
    const h = (d / r.latSpan) * this.h;
    // Overlap by half a pixel so tile seams never show the base map through.
    if (src) this.ctx.drawImage(img, src[0], src[1], src[2], src[3], x - 0.5, y - 0.5, w + 1, h + 1);
    else this.ctx.drawImage(img, x - 0.5, y - 0.5, w + 1, h + 1);
  }

  /** While a tile loads, stretch the matching quarter of its cached parent into place. */
  private drawParent(z: number, row: number, col: number) {
    if (z <= MIN_Z) return;
    const parent = this.cache.get(this.id(z - 1, row >> 1, Math.floor(col / 2)));
    if (!parent) return;
    this.draw(parent, z, row, col, [(((col % 2) + 2) % 2) * 256, (row % 2) * 256, 256, 256]);
  }

  private pump() {
    while (this.loading.size < 6 && this.queue.length) {
      const t = this.queue.shift()!;
      const id = this.id(t.z, t.row, t.col);
      if (this.cache.has(id) || this.loading.has(id)) continue;
      this.loading.add(id);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const [z, row, col] = id.split("/").map(Number);
      img.onload = () => {
        this.loading.delete(id);
        if (this.disposed) return;
        this.remember(id, img);
        // Draw every placement of this tile in the current canvas (it can appear twice across the antimeridian).
        const r = this.current;
        if (!r || r.z !== z) return;
        const n = colsAt(z);
        const d = tileDeg(z);
        const c0 = Math.floor((r.lon0 + 180) / d);
        const c1 = Math.floor((r.lon0 + r.lonSpan + 180) / d);
        for (let c = c0; c <= c1; c++) if ((((c % n) + n) % n) === col) this.draw(img, z, row, c);
        this.dirty = true;
      };
      img.onerror = () => this.loading.delete(id);
      img.src = url(z, row, col);
    }
  }

  private remember(id: string, img: HTMLImageElement) {
    this.cache.set(id, img);
    // Keep the most recent 400 tiles (about 100 MB decoded at most).
    if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value!);
  }

  /** Pairs with dispose(): React may unmount and remount the same instance (Strict Mode, fast refresh). */
  start() {
    this.disposed = false;
    this.key = "";
  }

  dispose() {
    this.disposed = true;
    this.texture.dispose();
  }
}
