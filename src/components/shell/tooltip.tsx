"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/state/store";
import type { Catalog } from "@/lib/catalog/catalog";
import { formatUtc } from "@/lib/time";
import { MagBadge } from "@/components/ui/mag-badge";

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
  const flip = typeof window !== "undefined" && hovered.x > window.innerWidth - 300;
  return (
    <div
      role="tooltip"
      className="panel pointer-events-none fixed z-50 w-64 px-3 py-2.5"
      style={{ left: flip ? hovered.x - 272 : hovered.x + 16, top: hovered.y + 14 }}
    >
      <div className="flex items-center gap-2.5">
        <MagBadge mag={mag} />
        <p className="min-w-0 truncate text-sm text-white">{where}</p>
      </div>
      <p className="num mt-1.5 text-xs text-silver">{formatUtc(time)}</p>
      <p className="num text-xs text-dim">Depth {depth.toFixed(0)} km</p>
    </div>
  );
}
