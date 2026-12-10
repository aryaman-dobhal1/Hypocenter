// Seismic energy heat surface: radiated energy summed into 0.5° cells, shown as the magnitude
// of the single earthquake that would release the same energy (log10 E = 1.5 M + 4.8, joules).
// A sum-preserving blur adds a halo, drawn half a magnitude unit fainter; each cell shows the larger
// of its own value and the halo, so a cell that holds earthquakes shows its true sum.
export const HEAT_W = 720;
export const HEAT_H = 360;

/** Adds one event's radiated energy (as 10^(1.5M), dropping the constant) to its cell. */
export function addEvent(grid: Float32Array, lat: number, lon: number, mag: number) {
  const x = Math.min(HEAT_W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * HEAT_W)));
  const y = Math.min(HEAT_H - 1, Math.max(0, Math.floor(((lat + 90) / 180) * HEAT_H)));
  grid[y * HEAT_W + x] += 10 ** (1.5 * mag);
}

/** Separable box blur, radius r cells, wrapping in longitude and clamping at the poles. Preserves the total. */
export function blur(src: Float32Array, r: number, tmp = new Float32Array(src.length), out = new Float32Array(src.length)) {
  const n = 2 * r + 1;
  for (let y = 0; y < HEAT_H; y++) {
    const row = y * HEAT_W;
    for (let x = 0; x < HEAT_W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[row + ((x + k + HEAT_W) % HEAT_W)];
      tmp[row + x] = s / n;
    }
  }
  for (let x = 0; x < HEAT_W; x++) {
    for (let y = 0; y < HEAT_H; y++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(HEAT_H - 1, Math.max(0, y + k)) * HEAT_W + x];
      out[y * HEAT_W + x] = s / n;
    }
  }
  return out;
}

/** Equivalent magnitude of a cell's summed energy (the grid holds 10^(1.5M) sums); 0 for an empty cell. */
export const equivalentMagnitude = (sum: number) => (sum > 0 ? Math.log10(sum) / 1.5 : 0);

/** Colour ramp over equivalent magnitude, M4.5 to M8.5: violet, magenta, orange, yellow, white. */
export const HEAT_STOPS: [number, [number, number, number]][] = [
  [4.5, [70, 30, 140]],
  [5.5, [200, 40, 120]],
  [6.5, [255, 110, 40]],
  [7.5, [255, 210, 70]],
  [8.5, [255, 250, 225]],
];

const FADE_FROM = 3.2;
export const HALO_DROP = 0.5;

export function heatColour(m: number): [number, number, number, number] {
  if (m < FADE_FROM) return [0, 0, 0, 0];
  const s = HEAT_STOPS;
  if (m <= s[0][0]) {
    const a = (m - FADE_FROM) / (s[0][0] - FADE_FROM);
    return [...s[0][1], Math.round(a * a * 0.45 * 255)] as [number, number, number, number];
  }
  for (let i = 1; i < s.length; i++) {
    if (m <= s[i][0]) {
      const t = (m - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
      const c = s[i - 1][1].map((v, k) => Math.round(v + (s[i][1][k] - v) * t));
      return [c[0], c[1], c[2], Math.round((0.45 + 0.45 * ((i - 1 + t) / (s.length - 1))) * 255)];
    }
  }
  return [...s[s.length - 1][1], 255] as [number, number, number, number];
}

/** Writes RGBA pixels (row 0 = south, matching SphereGeometry UVs with flipY off). */
export function paint(raw: Float32Array, halo: Float32Array, rgba: Uint8Array) {
  for (let i = 0; i < raw.length; i++) {
    const c = heatColour(Math.max(equivalentMagnitude(raw[i]), equivalentMagnitude(halo[i]) - HALO_DROP));
    rgba[i * 4] = c[0];
    rgba[i * 4 + 1] = c[1];
    rgba[i * 4 + 2] = c[2];
    rgba[i * 4 + 3] = c[3];
  }
}
