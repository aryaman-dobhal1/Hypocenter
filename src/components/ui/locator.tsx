"use client";

import { formatLatLon } from "@/lib/geo";

const W = 4096;
const H = 2048;

/**
 * A small map around a point, cut from the same NASA-based day map the globe uses (equirectangular,
 * about 11 px per degree), with a crosshair on the epicentre.
 */
export function Locator({ lat, lon, color = "var(--cyan)", label }: { lat: number; lon: number; color?: string; label?: string }) {
  const x = ((lon + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  // East-west scale at this latitude: pixels per degree of longitude, over the km in a degree there.
  const scalePx = Math.min(140, (500 / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)))) * (W / 360));
  return (
    <figure className="well relative h-32 overflow-hidden" aria-label={`Map around ${label ?? formatLatLon(lat, lon)}`}>
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "url(/textures/day-4k.webp)",
          backgroundSize: `${W}px ${H}px`,
          backgroundRepeat: "repeat-x",
          backgroundPosition: `calc(50% - ${x}px + ${W / 2}px) calc(50% - ${y}px + ${H / 2}px)`,
          filter: "saturate(0.75) brightness(0.72) contrast(1.1)",
        }}
      />
      {/* Fine graticule and vignette, so the map reads as an instrument view. */}
      <div className="tech-grid absolute inset-0 opacity-60" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_35%,rgb(5_7_11/0.75))]" />
      <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" width="120" height="120" viewBox="-60 -60 120 120" aria-hidden="true">
        <circle r="5" fill={color} />
        <circle r="14" fill="none" stroke={color} strokeOpacity="0.8" />
        <circle r="34" fill="none" stroke={color} strokeOpacity="0.3" strokeDasharray="2 4" />
        <path d="M-58 0H-20M20 0H58M0 -58V-20M0 20V58" stroke={color} strokeOpacity="0.55" />
      </svg>
      <figcaption className="num absolute bottom-1.5 left-2 text-[10px] text-silver">{formatLatLon(lat, lon)}</figcaption>
      <span className="absolute bottom-2 right-2 flex flex-col items-end gap-0.5 text-[10px] text-silver" aria-hidden="true">
        500 km
        <span className="block h-1 border-x border-b border-silver/80" style={{ width: scalePx }} />
      </span>
    </figure>
  );
}
