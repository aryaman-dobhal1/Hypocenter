"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useStore } from "@/state/store";
import { useRouteMode } from "@/components/shell/use-route-mode";
import { cameraRef } from "@/components/globe/camera-rig";
import { MagBadge } from "@/components/ui/mag-badge";
import type { ArchiveItem } from "@/lib/archive/data";
import { CATALOG_START_DAY, DAY_MS } from "@/lib/time";

const fmt = (n: number) => n.toLocaleString("en-US");

/** The globe sits to the right of the list: shift the view so the planet centres in the open space. */
const OFFSET = -0.55;

export function ArchiveIndex({ items }: { items: ArchiveItem[] }) {
  useRouteMode("archive", { fly: false });
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const s = useStore.getState();
    useStore.setState({ span: null, head: s.now, focus: null });
    s.flyTo(20, 95, 3.6, 1.4);
    void cameraRef.current?.setFocalOffset(window.innerWidth >= 1024 ? OFFSET : 0, 0, 0, true);
    return () => clearTimeout(hoverTimer.current);
  }, []);

  const preview = (e: ArchiveItem | null) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => {
      const s = useStore.getState();
      if (!e) return s.set({ marker: null });
      const u = e.record.usgs;
      s.set({ marker: { lat: u.lat, lon: u.lon, mag: u.mag } });
      s.flyTo(u.lat, u.lon, 3.2, 1.1);
    }, 180);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto fixed bottom-14 left-0 top-16 w-full overflow-y-auto scroll-thin bg-obsidian/85 backdrop-blur-sm md:bottom-4 md:left-4 md:top-20 md:w-[32rem] md:bg-transparent md:backdrop-blur-none"
    >
      <div className="panel min-h-full bg-obsidian/80 p-6 md:p-8">
        <h1 className="display text-[2.6rem] leading-none text-white md:text-[3.25rem]">Archive</h1>
        <p className="mt-4 max-w-[30rem] text-sm leading-relaxed text-silver">
          Fifteen earthquakes that changed how we understand the planet or how we prepare for it. Each investigation brings together the USGS record of the rupture, NOAA’s record of its impact, and the aftershocks that followed.
        </p>

        <ol className="relative mt-8 border-l border-line" onMouseLeave={() => preview(null)}>
          {items.map((e) => {
            const u = e.record.usgs;
            const year = new Date(u.time).getUTCFullYear();
            const early = u.time < CATALOG_START_DAY * DAY_MS;
            const deaths = e.record.ncei?.deaths;
            return (
              <li key={e.slug} className="relative">
                <span aria-hidden="true" className="absolute -left-[3.5px] top-6 h-1.5 w-1.5 bg-line-strong" />
                <Link
                  href={`/archive/${e.slug}`}
                  onMouseEnter={() => preview(e)}
                  onFocus={() => preview(e)}
                  className="group grid grid-cols-[4.5rem_1fr_auto] items-start gap-x-4 py-4 pl-5 pr-1 outline-offset-2 transition-colors hover:bg-white/[0.03]"
                >
                  <span className="display num pt-0.5 text-[1.6rem] leading-none text-silver transition-colors group-hover:text-cyan">{year}</span>
                  <span className="min-w-0">
                    <span className="block text-[15px] leading-snug text-white">{e.name}</span>
                    <span className="block text-xs text-silver">{e.place}</span>
                    <span className="mt-1.5 block text-[11px] text-dim">
                      {e.setting}
                      {deaths ? `, ${fmt(deaths)} deaths recorded` : ""}
                      {early && <span className="ml-2 whitespace-nowrap border border-line px-1 py-px text-[10px] text-silver">Before 1975</span>}
                    </span>
                  </span>
                  <MagBadge mag={u.mag} />
                </Link>
              </li>
            );
          })}
        </ol>

        <p className="mt-8 border-t border-line pt-4 text-[11px] leading-relaxed text-dim">
          Death tolls are from the NOAA NCEI Global Significant Earthquake Database and include deaths from tsunamis and other secondary effects where NCEI records them. Other sources give different figures.
          Events before 1975 predate Hypocenter’s 50-year catalogue; their aftershocks are fetched from USGS when you open them.
        </p>
      </div>
    </motion.div>
  );
}
