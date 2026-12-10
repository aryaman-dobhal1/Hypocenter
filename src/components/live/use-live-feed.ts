"use client";

import { useEffect } from "react";
import { fetchFeed, PERIODS } from "@/lib/live/feeds";
import { useStore } from "@/state/store";
import { sound } from "@/lib/sound";
import { watchHits } from "@/lib/live/watchlist";
import type { LiveEvent } from "@/lib/live/feeds";

/** When this page first received each event, kept for the whole visit so switching feeds doesn't reset it. */
const firstSeen = new Map<string, number>();

const PULSE_MS = 4_000;
const MAX_PULSES = 12;

/**
 * Polls the selected USGS feed. Polling pauses while the tab is hidden and resumes (immediately, if a poll
 * is overdue) when it becomes visible. Events that appear after the first response are announced with a
 * pulse on the globe and, if sound is on, a low thump scaled by magnitude.
 */
export function useLiveFeed() {
  const period = useStore((s) => s.feed.period);
  const level = useStore((s) => s.feed.level);

  useEffect(() => {
    const pollMs = PERIODS.find((p) => p.id === period)?.pollMs ?? 60_000;
    let ctrl: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let first = true;
    let since: number | null = null;
    let lastPoll = 0;
    let stopped = false;

    useStore.setState((s) => ({ live: [], selected: s.selected?.kind === "live" ? null : s.selected, feedStatus: { state: "loading", generated: null, fetched: null, since: null, error: null, rejected: 0 } }));

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(poll, pollMs);
    };

    const poll = async () => {
      ctrl?.abort();
      ctrl = new AbortController();
      lastPoll = Date.now();
      try {
        const res = await fetchFeed(period, level, ctrl.signal);
        const now = Date.now();
        since ??= now;
        const fresh: typeof res.events = [];
        for (const e of res.events) {
          const seen = firstSeen.get(e.id);
          if (seen === undefined) {
            firstSeen.set(e.id, now);
            e.firstSeen = now;
            if (!first) fresh.push(e);
          } else e.firstSeen = seen;
        }
        const s = useStore.getState();
        const pulses = [
          ...s.pulses.filter((p) => now - p.at < PULSE_MS),
          ...fresh.slice(0, MAX_PULSES).map((e) => ({ id: e.id, lat: e.lat, lon: e.lon, mag: e.mag ?? 2.5, at: now })),
        ].slice(-MAX_PULSES);
        useStore.setState({ live: res.events, pulses, feedStatus: { state: "ready", generated: res.generated, fetched: now, since, error: null, rejected: res.rejected } });
        if (fresh.length) sound.pulse(Math.max(...fresh.map((e) => e.mag ?? 2.5)));
        if (fresh.length) alertWatched(fresh);
        first = false;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        // Keep whatever was shown before: an outage shouldn't blank the globe.
        useStore.setState((s) => ({ feedStatus: { ...s.feedStatus, state: "error", error: (err as Error).message || "The USGS feed could not be reached" } }));
      }
      schedule();
    };

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return clearTimeout(timer);
      if (Date.now() - lastPoll >= pollMs) void poll();
      else schedule();
    };
    const onRetry = () => void poll();

    void poll();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("hypocenter:retry-feed", onRetry);
    return () => {
      stopped = true;
      clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("hypocenter:retry-feed", onRetry);
    };
  }, [period, level]);
}

/** Announces new events inside watched places: a screen-reader message, and a browser notification if enabled. */
function alertWatched(fresh: LiveEvent[]) {
  const { watch, watchNotify } = useStore.getState();
  const seen = new Set<string>();
  for (const { place, event, km } of watchHits(watch, fresh)) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    const mag = event.mag === null ? "Magnitude pending" : `M${event.mag.toFixed(1)}`;
    const text = `${mag} earthquake ${Math.round(km)} km from ${place.name}: ${event.place}`;
    window.dispatchEvent(new CustomEvent("hypocenter:watch-hit", { detail: { text } }));
    if (watchNotify && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("Hypocenter", { body: text, tag: event.id });
      } catch {
        // Some browsers only allow notifications from a service worker; the on-page message still shows.
      }
    }
  }
}

export const retryFeed = () => window.dispatchEvent(new Event("hypocenter:retry-feed"));

/** True when USGS hasn't regenerated the feed for much longer than its normal cadence. */
export function isStale(generated: number | null, now: number, period: string) {
  if (!generated) return false;
  const pollMs = PERIODS.find((p) => p.id === period)?.pollMs ?? 60_000;
  return now - generated > Math.max(pollMs * 3, 10 * 60_000);
}
