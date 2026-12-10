// Applies scripts/data/place-fixes.json (built by build-place-fixes.ts) to a USGS place string.
import { readFileSync } from "node:fs";
import { join } from "node:path";

let fixes: Record<string, string> | null = null;
const table = () => (fixes ??= JSON.parse(readFileSync(join(import.meta.dirname, "place-fixes.json"), "utf8")) as Record<string, string>);

/** "13 km E of P?hala, Hawaii" -> "13 km E of Pāhala, Hawaii". Returns the input when there is no confident fix. */
export function fixPlace(place: string): string {
  if (!place.includes("?")) return place;
  const m = /^(.*?\d+ km [NSEW]{1,3} of )(.+)$/.exec(place);
  const t = table();
  if (m) return t[m[2]] ? m[1] + t[m[2]] : place;
  return t[place] ?? place;
}
