// Standard seismological relationships used across the app. Each one is shown to the
// user with its name wherever a derived number appears.

/** Seismic moment in N·m from moment magnitude: M0 = 10^(1.5·Mw + 9.1) (IASPEI standard form of Hanks & Kanamori, 1979). */
export const momentFromMw = (mw: number) => 10 ** (1.5 * mw + 9.1);

/** Moment magnitude from seismic moment (inverse of the above). */
export const mwFromMoment = (m0: number) => (Math.log10(m0) - 9.1) / 1.5;

/** Estimated radiated energy in joules: log10 E = 1.5·M + 4.8 (Gutenberg–Richter energy relation). An estimate, not a measurement. */
export const energyFromMagnitude = (m: number) => 10 ** (1.5 * m + 4.8);

/** How many times more energy an event of magnitude a radiates than one of magnitude b (≈31.6× per unit). */
export const energyRatio = (a: number, b: number) => 10 ** (1.5 * (a - b));

/** Ground-motion amplitude ratio on a seismogram at the same distance: 10× per magnitude unit. */
export const amplitudeRatio = (a: number, b: number) => 10 ** (a - b);

export type DepthClass = "shallow" | "intermediate" | "deep";
/** USGS depth classes: shallow 0–70 km, intermediate 70–300 km, deep 300–700 km. */
export function depthClass(km: number): DepthClass {
  if (km < 70) return "shallow";
  if (km < 300) return "intermediate";
  return "deep";
}
export const DEPTH_BANDS: { id: DepthClass; label: string; min: number; max: number }[] = [
  { id: "shallow", label: "Shallow", min: 0, max: 70 },
  { id: "intermediate", label: "Intermediate", min: 70, max: 300 },
  { id: "deep", label: "Deep", min: 300, max: 800 },
];

/** USGS magnitude classes. */
export function magnitudeClass(m: number) {
  if (m >= 8) return "Great";
  if (m >= 7) return "Major";
  if (m >= 6) return "Strong";
  if (m >= 5) return "Moderate";
  if (m >= 4) return "Light";
  if (m >= 3) return "Minor";
  return "Micro";
}

/** Faulting style from the rake of a nodal plane (Aki & Richards convention). */
export function faultingStyle(rake: number, dip?: number | null) {
  const r = ((((rake + 180) % 360) + 360) % 360) - 180;
  const a = Math.abs(r);
  if (a <= 30 || a >= 150) return r >= -30 && r <= 30 ? "Strike-slip (left-lateral)" : "Strike-slip (right-lateral)";
  if (r >= 60 && r <= 120) return dip !== undefined && dip !== null && dip < 45 ? "Thrust" : "Reverse";
  if (r <= -60 && r >= -120) return "Normal";
  return r > 0 ? "Oblique reverse" : "Oblique normal";
}

export function formatEnergy(j: number) {
  const exp = Math.floor(Math.log10(j));
  const mant = j / 10 ** exp;
  return { mantissa: mant.toFixed(1), exponent: exp };
}

/** TNT equivalent (1 tonne TNT = 4.184e9 J), for the comparison panel only, always labelled as an analogy. */
export const tntTonnes = (j: number) => j / 4.184e9;

export function formatScientific(x: number, digits = 1) {
  if (!Number.isFinite(x) || x <= 0) return "—";
  const exp = Math.floor(Math.log10(x));
  return `${(x / 10 ** exp).toFixed(digits)} × 10^${exp}`;
}
