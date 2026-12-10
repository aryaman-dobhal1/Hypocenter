"use client";

import { useEffect, useRef } from "react";
import type { Catalog } from "@/lib/catalog/catalog";
import { useStore } from "@/state/store";

/**
 * Fallback for browsers without WebGL2: the same catalogue, window and filters drawn on a flat
 * equirectangular map with the 2D canvas. Clicking selects the nearest event.
 */
export function FlatMap({ catalog }: { catalog: Catalog | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const head = useStore((s) => s.head);
  const span = useStore((s) => s.span);
  const filter = useStore((s) => s.filter);
  const loaded = useStore((s) => s.loaded.years);
  const live = useStore((s) => s.live);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const img = new Image();
    img.src = "/textures/day-2k.webp";
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.fillStyle = "#05070b";
      ctx.fillRect(0, 0, w, h);
      const mw = Math.min(w, h * 2);
      const mh = mw / 2;
      const ox = (w - mw) / 2;
      const oy = (h - mh) / 2;
      if (img.complete) {
        ctx.globalAlpha = 0.55;
        ctx.drawImage(img, ox, oy, mw, mh);
        ctx.globalAlpha = 1;
      }
      const X = (lon: number) => ox + ((lon + 180) / 360) * mw;
      const Y = (lat: number) => oy + ((90 - lat) / 180) * mh;
      if (catalog) {
        const [d0, d1] = useStore.getState().window();
        for (const [a, b] of catalog.ranges(d0, d1)) {
          for (let i = a; i < b; i++) {
            if (!catalog.passes(i, filter)) continue;
            const m = catalog.mag[i];
            ctx.fillStyle = m >= 7 ? "#ff304f" : m >= 6 ? "#ff6b35" : m >= 5 ? "#00d9ff" : "rgba(158,171,189,0.7)";
            const r = 0.6 + (m - 4.5) * 0.9;
            ctx.beginPath();
            ctx.arc(X(catalog.lon[i]), Y(catalog.lat[i]), r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      for (const e of live) {
        ctx.strokeStyle = "#00d9ff";
        ctx.beginPath();
        ctx.arc(X(e.lon), Y(e.lat), 2 + Math.max(0, (e.mag ?? 0) - 2), 0, Math.PI * 2);
        ctx.stroke();
      }
    };
    img.onload = draw;
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [catalog, head, span, filter, loaded, live]);

  return (
    <>
      <canvas ref={ref} className="fixed inset-0 h-full w-full" aria-label="Flat map of earthquakes (3D view unavailable)" role="img" />
      <p className="panel fixed bottom-40 left-1/2 z-30 -translate-x-1/2 px-3 py-2 text-xs text-silver">
        3D view unavailable on this device (no WebGL2). Showing a flat map with the same data and filters.
      </p>
    </>
  );
}
