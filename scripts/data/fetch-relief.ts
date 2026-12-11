// Downloads NASA's Blue Marble shaded relief with bathymetry (Reto Stöckli, NASA Earth Observatory;
// served by NASA EOSDIS GIBS, no use restrictions) at GIBS level 4 (about 3.5 km a pixel) and
// stitches it into one equirectangular image for build-textures.ts.
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OUT = join(import.meta.dirname, "../../data/raw/textures/bluemarble-relief-l4.png");
const LEVEL = 4; // 20 x 10 tiles of 512 px, 18° each
const COLS = 20;
const ROWS = 10;
const URL = (row: number, col: number) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/500m/${LEVEL}/${row}/${col}.jpeg`;

async function get(row: number, col: number, attempt = 0): Promise<Buffer> {
  const r = await fetch(URL(row, col));
  if (!r.ok || !r.headers.get("content-type")?.includes("image")) {
    if (attempt < 3) return get(row, col, attempt + 1);
    throw new Error(`tile ${row}/${col}: HTTP ${r.status}`);
  }
  return Buffer.from(await r.arrayBuffer());
}

const jobs: { row: number; col: number }[] = [];
for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) jobs.push({ row, col });
const tiles: { input: Buffer; left: number; top: number }[] = [];
let done = 0;
// Four at a time, to be gentle with the service.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      tiles.push({ input: await get(j.row, j.col), left: j.col * 512, top: j.row * 512 });
      if (++done % 20 === 0) console.log(`${done} / ${COLS * ROWS}`);
    }
  }),
);
await mkdir(join(OUT, ".."), { recursive: true });
const png = await sharp({ create: { width: COLS * 512, height: ROWS * 512, channels: 3, background: "#000" }, limitInputPixels: false })
  .composite(tiles)
  .png({ compressionLevel: 6 })
  .toBuffer();
await writeFile(OUT, png);
console.log(`wrote ${OUT}: ${COLS * 512}x${ROWS * 512}`);
