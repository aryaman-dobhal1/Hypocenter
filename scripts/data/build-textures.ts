// Builds the web-sized WebP maps in public/textures/. Day: NASA Blue Marble shaded relief with
// bathymetry (fetch-relief.ts). Night, clouds, normal and specular: Solar System Scope 8k maps
// (CC BY 4.0, based on NASA imagery).
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const RAW = join(import.meta.dirname, "../../data/raw/textures");
const OUT = join(import.meta.dirname, "../../public/textures");

type Job = { src: string; out: string; width: number; grey?: boolean; quality?: number };

const jobs: Job[] = [
  { src: "bluemarble-relief-l4.png", out: "day-4k.webp", width: 4096, quality: 94 },
  { src: "bluemarble-relief-l4.png", out: "day-2k.webp", width: 2048, quality: 88 },
  { src: "8k_earth_nightmap.jpg", out: "night-4k.webp", width: 4096, quality: 80 },
  { src: "8k_earth_nightmap.jpg", out: "night-2k.webp", width: 2048, quality: 80 },
  { src: "8k_earth_clouds.jpg", out: "clouds-2k.webp", width: 2048, grey: true, quality: 78 },
  { src: "8k_earth_clouds.jpg", out: "clouds-4k.webp", width: 4096, grey: true, quality: 82 },
  { src: "8k_earth_normal_map.tif", out: "normal-2k.webp", width: 2048, quality: 86 },
  { src: "8k_earth_specular_map.tif", out: "specular-2k.webp", width: 2048, grey: true, quality: 80 },
];

await mkdir(OUT, { recursive: true });
for (const j of jobs) {
  let img = sharp(join(RAW, j.src), { limitInputPixels: false }).resize({ width: j.width, kernel: "lanczos3" });
  if (j.grey) img = img.greyscale();
  const info = await img.webp({ quality: j.quality ?? 82, effort: 5 }).toFile(join(OUT, j.out));
  console.log(`${j.out}: ${info.width}x${info.height}, ${(info.size / 1024).toFixed(0)} KB`);
}
