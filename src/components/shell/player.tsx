"use client";

import { useEffect } from "react";
import { useStore } from "@/state/store";
import { catalogRef } from "./experience";
import { sound } from "@/lib/sound";

/** Advances the playhead while playing. 1× = one day of history per second. */
export function Player() {
  const playing = useStore((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let lastPulse = 0;
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const s = useStore.getState();
      const next = Math.min(s.now, s.head + s.speed * dt);
      // A soft pulse when a major event enters the window (at most four a second).
      const c = catalogRef.current;
      if (c && sound.settings.enabled && t - lastPulse > 250) {
        let biggest = 0;
        for (const [a, b] of c.ranges(s.head, next)) for (let i = a; i < b; i++) if (c.mag[i] > biggest) biggest = c.mag[i];
        if (biggest >= 7) {
          sound.pulse(biggest);
          lastPulse = t;
        }
      }
      if (next >= s.now) {
        s.set({ head: s.now, playing: false });
        return;
      }
      s.set({ head: next });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return null;
}
