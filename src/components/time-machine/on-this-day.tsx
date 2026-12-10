"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useCatalog } from "@/components/shell/experience";
import { useStore } from "@/state/store";
import { archiveAnniversaries, largestOnDay, monthDay } from "@/lib/on-this-day";
import { magColor } from "@/components/archive/aftershock-chart";
import { DAY_MS } from "@/lib/time";
import { cn } from "@/lib/cn";
import { sound } from "@/lib/sound";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Today's date in earlier years: the largest earthquake of each year on this UTC day, and archive anniversaries. */
export function OnThisDay() {
  const [open, setOpen] = useState(false);
  const now = useStore((s) => s.now);
  const { catalog, loadedYears } = useCatalog();
  const { month, date } = monthDay(now * DAY_MS);
  const thisYear = new Date(now * DAY_MS).getUTCFullYear();

  const picks = useMemo(
    () => (open && catalog && loadedYears >= 0 ? largestOnDay(catalog, month, date, thisYear) : []),
    [open, catalog, loadedYears, month, date, thisYear],
  );
  const anniversaries = useMemo(() => archiveAnniversaries(month, date), [month, date]);

  const [places, setPlaces] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!catalog) return;
    let live = true;
    for (const i of picks) {
      if (places[i]) continue;
      catalog.describe(i).then(
        (d) => live && setPlaces((p) => ({ ...p, [i]: d.place || d.region })),
        () => {},
      );
    }
    return () => {
      live = false;
    };
  }, [picks, catalog, places]);

  const go = (i: number) => {
    if (!catalog) return;
    const s = useStore.getState();
    sound.select();
    s.set({ head: Math.floor(catalog.day[i]) + 2, span: 30 });
    s.select({ kind: "catalog", index: i });
    s.flyTo(catalog.lat[i], catalog.lon[i], 2.0, 1.4);
  };

  const label = `${date} ${MONTHS[month]}`;
  return (
    <div className="border border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white hover:bg-white/5">
        <span className="flex items-center gap-2">
          <CalendarDays size={14} className="text-cyan" /> On this day, {label}
        </span>
        <ChevronDown size={14} className={cn("text-silver transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-line p-1">
          {anniversaries.map((a) => (
            <Link key={a.slug} href={`/archive/${a.slug}`} className="block px-2 py-2 hover:bg-white/5">
              <span className="block text-sm text-white">{a.name}</span>
              <span className="block text-xs text-dim">
                {a.slug.slice(-4)} anniversary, {a.place}
              </span>
            </Link>
          ))}
          {picks.length === 0 && <p className="px-2 py-2 text-xs text-dim">{catalog?.ready ? "No M4.5+ events on this date." : "Loading the catalogue…"}</p>}
          <ul>
            {picks.map((i) => {
              const year = new Date(catalog!.day[i] * DAY_MS).getUTCFullYear();
              return (
                <li key={i}>
                  <button type="button" onClick={() => go(i)} className="grid w-full grid-cols-[2.75rem_1fr_auto] items-baseline gap-2 px-2 py-1.5 text-left hover:bg-white/5">
                    <span className="num text-xs text-silver">{year}</span>
                    <span className="truncate text-xs text-white">{places[i] ?? " "}</span>
                    <span className="num text-xs" style={{ color: magColor(catalog!.mag[i]) }}>
                      M{catalog!.mag[i].toFixed(1)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {picks.length > 0 && <p className="px-2 pb-1 pt-1 text-[11px] text-dim">The largest earthquake on this UTC date in each year, top {picks.length}. USGS M4.5+.</p>}
        </div>
      )}
    </div>
  );
}
