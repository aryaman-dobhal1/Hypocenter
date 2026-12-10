"use client";

import { useMemo } from "react";
import { useStore } from "@/state/store";
import type { Catalog } from "@/lib/catalog/catalog";
import { Rings, type Ring } from "./rings";

const WHITE: [number, number, number] = [0.9, 0.97, 1.0];

/** A bright beacon on the selected (or hovered) catalogue event, sized to its magnitude. */
export function CatalogHighlight({ catalog }: { catalog: Catalog }) {
  const selected = useStore((s) => s.selected);
  const hovered = useStore((s) => s.hovered);
  const listHover = useStore((s) => s.hoverCatalog);
  const rings = useMemo<Ring[]>(() => {
    const ids = [selected?.kind === "catalog" ? selected.index : -1, hovered?.sel.kind === "catalog" ? hovered.sel.index : -1, listHover ?? -1].filter((i) => i >= 0);
    return [...new Set(ids)].map((i) => ({ lat: catalog.lat[i], lon: catalog.lon[i], size: 0.035 + 0.01 * Math.max(0, catalog.mag[i] - 4.5), color: WHITE, phase: 0 }));
  }, [catalog, selected, hovered, listHover]);
  return <Rings rings={rings} period={1.6} strength={1} />;
}
