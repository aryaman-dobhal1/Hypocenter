"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/state/store";
import type { Catalog } from "@/lib/catalog/catalog";
import { formatUtc } from "@/lib/time";
import { MagMeter, splitPlace } from "@/components/live/feed";
import { depthClass } from "@/lib/seismo";

/** Custom tooltip that follows the pointer over the globe. */
export function Tooltip({ catalog }: { catalog: Catalog | null }) {
  const hovered = useStore((s) => s.hovered);
  const live = useStore((s) => s.live);
  const [place, setPlace] = useState<{ key: string; text: string } | null>(null);

  const key = hovered ? (hovered.sel.kind === "catalog" ? `c${hovered.sel.index}` : `l${hovered.sel.id}`) : "";
  useEffect(() => {
    if (!hovered || hovered.sel.kind !== "catalog" || !catalog) return;
    const i = hovered.sel.index;
    let live = true;
    catalog.describe(i).then((d) => live && setPlace({ key: `c${i}`, text: d.place }), () => {});
    return () => {
      live = false;
    };
  }, [hovered, catalog]);

  if (!hovered) return null;
  let mag = 0;
  let time = 0;
  let depth = 0;
  let where = "";
  if (hovered.sel.kind === "catalog" && catalog) {
    const i = hovered.sel.index;
    mag = catalog.mag[i];
    time = catalog.secs[i] * 1000;
    depth = catalog.depth[i];
    where = place?.key === key ? place.text : catalog.index.regions[catalog.region[i]];
  } else if (hovered.sel.kind === "live") {
    const id = hovered.sel.id;
    const e = live.find((v) => v.id === id);
    if (!e) return null;
    mag = e.mag ?? 0;
    time = e.time;
    depth = e.depth;
    where = e.place;
  }
  const [near, main] = splitPlace(where);
  const flip = typeof window !== "undefined" && hovered.x > window.innerWidth - 300;
  return (
    <div
      key={key}
      role="tooltip"
      className="panel tooltip-in pointer-events-none fixed z-50 w-64 bg-obsidian/80 px-3 py-2.5"
      style={{ left: flip ? hovered.x - 272 : hovered.x + 16, top: hovered.y + 14 }}
    >
      <div className="flex items-center gap-3">
        <MagMeter mag={mag} />
        <p className="min-w-0 text-sm leading-snug text-white">
          {near && <span className="block text-[10px] text-dim">{near}</span>}
          <span className="block truncate">{main}</span>
        </p>
      </div>
      <p className="num mt-2 border-t border-white/[0.06] pt-1.5 text-[11px] text-silver">{formatUtc(time)}</p>
      <p className="num text-[11px] text-dim">
        {depth.toFixed(0)} km deep, {depthClass(depth)}
      </p>
    </div>
  );
}
