"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Shuffle, Sparkles } from "lucide-react";
import { useCatalog } from "@/components/shell/experience";
import { useStore } from "@/state/store";
import { loadPlates, type PlatesData } from "@/lib/plates";
import { buildPool, describe, kinds, SEQUENCE, type Discovery, type DiscoveryKind, type Pool } from "@/lib/discovery";
import type { EventDetail } from "@/lib/catalog/catalog";
import { magColor } from "@/components/archive/aftershock-chart";
import { DAY_MS } from "@/lib/time";
import { cn } from "@/lib/cn";
import { sound } from "@/lib/sound";

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Discovery mode: a random, scientifically notable earthquake, with the computed reason it stands out. */
export function Discover() {
  const [open, setOpen] = useState(false);
  const { catalog, loadedYears } = useCatalog();
  const [pool, setPool] = useState<Pool | null>(null);
  const plates = useRef<PlatesData | null>(null);
  const [current, setCurrent] = useState<{ d: Discovery; detail: EventDetail | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<DiscoveryKind | null>(null);
  const ready = !!catalog?.ready;

  useEffect(() => {
    if (!open || !ready || pool || !catalog) return;
    let live = true;
    loadPlates()
      .then((p) => {
        if (!live) return;
        plates.current = p;
        // Building the pool scans the whole catalogue once; let the panel paint first.
        setTimeout(() => live && setPool(buildPool(catalog, p)), 30);
      })
      .catch(() => live && setError("Plate boundaries failed to load, so Discovery cannot run. Reload to try again."));
    return () => {
      live = false;
    };
  }, [open, ready, pool, catalog]);

  const next = () => {
    if (!pool || !catalog) return;
    const options = kinds(pool).filter((k) => k !== last.current);
    const kind = options[Math.floor(Math.random() * options.length)];
    last.current = kind;
    const d = describe(catalog, pool, kind, Math.floor(Math.random() * 1e9), plates.current);
    setCurrent({ d, detail: null });
    sound.select();
    const s = useStore.getState();
    const day = catalog.day[d.index];
    const after = kind === "great" || kind === "sequence";
    s.set({
      head: Math.min(s.now, Math.floor(day) + (after ? SEQUENCE.days + 1 : 2)),
      span: after ? SEQUENCE.days + 1 : 365.25,
      ...(kind === "deep" ? { colorMode: "depth" as const } : {}),
      ...(kind === "intraplate" || kind === "polar" ? { layers: { ...s.layers, plates: true } } : {}),
    });
    s.select({ kind: "catalog", index: d.index });
    s.flyTo(catalog.lat[d.index], catalog.lon[d.index], 2.1, 1.6);
    catalog.describe(d.index).then(
      (detail) => setCurrent((c) => (c && c.d.index === d.index ? { d, detail } : c)),
      () => {},
    );
  };

  return (
    <div className="border border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white hover:bg-white/5">
        <span className="flex items-center gap-2">
          <Sparkles size={14} className="text-cyan" /> Discover
        </span>
        <ChevronDown size={14} className={cn("text-silver transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-3" aria-live="polite">
          {error ? (
            <p className="text-xs text-amber">{error}</p>
          ) : !ready ? (
            <p className="text-xs text-dim">Discovery searches the whole catalogue: {loadedYears} of {catalog?.years.length ?? "…"} years loaded so far.</p>
          ) : !pool ? (
            <p className="text-xs text-dim">Searching the catalogue for notable earthquakes…</p>
          ) : (
            <>
              {current && (
                <article className="space-y-2">
                  <p className="text-[11px] font-medium text-cyan">{current.d.title}</p>
                  <h3 className="text-sm text-white">{current.detail ? current.detail.place || current.detail.region : " "}</h3>
                  <p className="num flex gap-3 text-xs text-silver">
                    <span style={{ color: magColor(catalog!.mag[current.d.index]) }}>M{catalog!.mag[current.d.index].toFixed(1)}</span>
                    <span>{fmtDate(catalog!.day[current.d.index] * DAY_MS)}</span>
                    <span>{Math.round(catalog!.depth[current.d.index])} km deep</span>
                  </p>
                  <p className="text-xs leading-relaxed text-silver">{current.d.reason}</p>
                  <p className="text-xs leading-relaxed text-dim">{current.d.look}</p>
                  {current.detail && (
                    <Link href={`/event?id=${encodeURIComponent(current.detail.id)}`} className="inline-block text-xs text-cyan hover:underline">
                      Open the USGS record
                    </Link>
                  )}
                </article>
              )}
              <button type="button" onClick={next} className="flex w-full items-center justify-center gap-2 border border-cyan/50 bg-cyan/10 px-3 py-2 text-sm text-white hover:bg-cyan/20">
                <Shuffle size={14} /> {current ? "Show me another" : "Show me something notable"}
              </button>
              <p className="text-[11px] leading-relaxed text-dim">
                Picks at random from the deepest, the largest, the farthest from plate boundaries, the busiest sequences and the polar events in the USGS catalogue. Every reason is computed from the data.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
