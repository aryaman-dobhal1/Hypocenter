"use client";

import { useEffect } from "react";
import { useStore } from "@/state/store";
import { loadMajor } from "@/components/globe/major-events";
import { sound } from "@/lib/sound";

const TICK_MS = 120;
const MAX_NOTES_PER_TICK = 3;

/**
 * While history plays with sonification on, every M6+ earthquake the playhead passes becomes a note.
 * At high speeds only the largest few per tick sound, so fast playback stays listenable.
 */
export function Sonifier() {
  useEffect(() => {
    let cols: Awaited<ReturnType<typeof loadMajor>> | null = null;
    loadMajor().then((c) => (cols = c), () => {});
    let last = useStore.getState().head;
    const timer = setInterval(() => {
      const s = useStore.getState();
      const head = s.head;
      if (!s.sonify || !s.playing || !cols || head <= last || head - last > 400) {
        last = head;
        return;
      }
      const t0 = last * 86400;
      const t1 = head * 86400;
      last = head;
      // Major events are sorted by time: binary-search the start of the interval.
      let lo = 0;
      let hi = cols.count;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cols.time[mid] <= t0) lo = mid + 1;
        else hi = mid;
      }
      const hits: number[] = [];
      for (let i = lo; i < cols.count && cols.time[i] <= t1; i++) {
        const m = cols.mag[i] / 100;
        if (m >= s.filter.minMag && m <= s.filter.maxMag && cols.depth[i] >= s.filter.minDepth && cols.depth[i] <= s.filter.maxDepth) hits.push(i);
      }
      hits
        .sort((a, b) => cols!.mag[b] - cols!.mag[a])
        .slice(0, MAX_NOTES_PER_TICK)
        .forEach((i, k) => sound.quake(cols!.mag[i] / 100, cols!.depth[i], cols!.lon[i], k * 0.04));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return null;
}
