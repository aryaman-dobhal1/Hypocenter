// Packed catalogue format, shared by scripts/data/build-catalog.ts and the browser.
//
// Header (16 bytes): "HYP1", count (u32 LE), 8 reserved bytes.
// Then columns of `count` values each, in this order:
//   time    u32  seconds since 1970-01-01 UTC (origin time, rounded down)
//   lat     f32  degrees
//   lon     f32  degrees
//   depth   f32  km below sea level (USGS reports a few slightly negative values)
//   mag     u16  magnitude x 100
//   region  u16  index into index.json `regions`
//   flags   u8   bits 0-2 magnitude family, 3 reviewed, 4 not an earthquake, 5 depth likely fixed,
//                6 from the ISC Bulletin (Indian region, all magnitudes) rather than USGS ComCat

export const MAGIC = "HYP1";
export const HEADER_BYTES = 16;
export const BYTES_PER_EVENT = 21;
export const MAJOR_MAGNITUDE = 6;

export const FLAG_REVIEWED = 1 << 3;
export const FLAG_NOT_EARTHQUAKE = 1 << 4;
export const FLAG_FIXED_DEPTH = 1 << 5;
export const FLAG_ISC = 1 << 6;

export const MAG_FAMILIES = ["Moment (Mw)", "Body wave (mb)", "Surface wave (Ms)", "Local (ML)", "Duration (Md)", "Other"] as const;

export type Row = {
  time: number; // ms since epoch
  lat: number;
  lon: number;
  depth: number;
  mag: number;
  region: number;
  magClass: number;
  reviewed: boolean;
  earthquake: boolean;
  fixedDepth: boolean;
  isc?: boolean;
  author?: string;
  id: string;
  place: string;
  magType: string;
};

export type Columns = {
  count: number;
  time: Uint32Array;
  lat: Float32Array;
  lon: Float32Array;
  depth: Float32Array;
  mag: Uint16Array;
  region: Uint16Array;
  flags: Uint8Array;
};

export function magTypeClass(t: string): number {
  const m = t.toLowerCase();
  if (m.startsWith("mw") || m === "mi" || m === "mint") return 0;
  if (m.startsWith("mb")) return 1;
  if (m.startsWith("ms")) return 2;
  if (m.startsWith("ml")) return 3;
  if (m === "md" || m === "mh" || m === "mc" || m === "mlv") return 4;
  return 5;
}

/** Older catalogue entries often carry a default depth (10, 33 or 35 km) when the true depth was not resolved. */
export function likelyFixedDepth(depth: number, depthError: number | null) {
  return (depth === 10 || depth === 33 || depth === 35 || depth === 0) && (depthError === null || depthError === 0);
}

const PREFIX = /^\d+(?:\.\d+)?\s*km\s+[NSEW]{1,3}\s+of\s+/i;
const LEAD = /^(?:(?:north|south|east|west|northeast|northwest|southeast|southwest|central)(?:ern)?\s+of\s+|(?:off|near)\s+the\s+(?:\w+\s+)?coast\s+of\s+|the\s+)/i;
const ALIASES: Record<string, string> = {
  CA: "California", NV: "Nevada", AK: "Alaska", HI: "Hawaii", WA: "Washington", OR: "Oregon", ID: "Idaho", MT: "Montana",
  UT: "Utah", WY: "Wyoming", NM: "New Mexico", TX: "Texas", OK: "Oklahoma", AZ: "Arizona", CO: "Colorado", MX: "Mexico",
  "Burma (Myanmar)": "Myanmar", Burma: "Myanmar", "Fiji Islands": "Fiji", "Kermadec Islands": "Kermadec Islands",
  "Philippine Islands": "Philippines", "Turkiye": "Turkey", "T\u00fcrkiye": "Turkey",
};

/** Region label from a USGS place string: the part after the last comma, without distance or compass prefixes or a "region" suffix. */
export function regionOf(place: string): string {
  let s = place.trim();
  const comma = s.lastIndexOf(",");
  if (comma >= 0) s = s.slice(comma + 1).trim();
  s = s.replace(PREFIX, "");
  for (let prev = ""; prev !== s; ) {
    prev = s;
    s = s.replace(LEAD, "");
  }
  s = s.replace(/\s+region$/i, "").trim();
  s = ALIASES[s] ?? s;
  if (!s) return "Unknown";
  return s[0].toUpperCase() + s.slice(1);
}

export function encodeColumns(rows: Row[]): Uint8Array {
  const n = rows.length;
  const buf = new ArrayBuffer(HEADER_BYTES + BYTES_PER_EVENT * n);
  const head = new Uint8Array(buf, 0, HEADER_BYTES);
  for (let i = 0; i < 4; i++) head[i] = MAGIC.charCodeAt(i);
  new DataView(buf).setUint32(4, n, true);
  const c = view(buf, n);
  rows.forEach((r, i) => {
    c.time[i] = Math.floor(r.time / 1000);
    c.lat[i] = r.lat;
    c.lon[i] = r.lon;
    c.depth[i] = r.depth;
    c.mag[i] = Math.round(r.mag * 100);
    c.region[i] = r.region;
    c.flags[i] = (r.magClass & 7) | (r.reviewed ? FLAG_REVIEWED : 0) | (r.earthquake ? 0 : FLAG_NOT_EARTHQUAKE) | (r.fixedDepth ? FLAG_FIXED_DEPTH : 0) | (r.isc ? FLAG_ISC : 0);
  });
  return new Uint8Array(buf);
}

function view(buf: ArrayBuffer, n: number, base = 0): Columns {
  let o = base + HEADER_BYTES;
  const take = <T>(make: (b: ArrayBuffer, off: number, len: number) => T, size: number) => {
    const v = make(buf, o, n);
    o += size * n;
    return v;
  };
  return {
    count: n,
    time: take((b, off, len) => new Uint32Array(b, off, len), 4),
    lat: take((b, off, len) => new Float32Array(b, off, len), 4),
    lon: take((b, off, len) => new Float32Array(b, off, len), 4),
    depth: take((b, off, len) => new Float32Array(b, off, len), 4),
    mag: take((b, off, len) => new Uint16Array(b, off, len), 2),
    region: take((b, off, len) => new Uint16Array(b, off, len), 2),
    flags: take((b, off, len) => new Uint8Array(b, off, len), 1),
  };
}

export function decodeColumns(buf: ArrayBuffer): Columns {
  const head = new Uint8Array(buf, 0, 4);
  if (String.fromCharCode(...head) !== MAGIC) throw new Error("Not a Hypocenter catalogue file");
  const n = new DataView(buf).getUint32(4, true);
  if (buf.byteLength !== HEADER_BYTES + BYTES_PER_EVENT * n) throw new Error("Catalogue file is truncated");
  return view(buf, n);
}
