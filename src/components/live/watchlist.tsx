"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, LocateFixed, Plus, X } from "lucide-react";
import { useStore } from "@/state/store";
import { eventsNear, loadWatchlist, saveWatchlist, WATCH_LIMIT, WATCH_RADII, type WatchPlace } from "@/lib/live/watchlist";
import { formatLatLon, parseCoordinates } from "@/lib/geo";
import { formatAgo } from "@/lib/time";
import { Segmented, SectionTitle, Toggle } from "@/components/ui/controls";
import { MagBadge } from "@/components/ui/mag-badge";
import { cn } from "@/lib/cn";

const NOTIFY_KEY = "hypocenter:watch-notify";
export const WATCH_HIT_EVENT = "hypocenter:watch-hit";
export type WatchHitDetail = { text: string };

function update(list: WatchPlace[]) {
  useStore.setState({ watch: list });
  saveWatchlist(list);
}

/** Adds a watched place and flies to it. */
export function addWatch(name: string, lat: number, lon: number, radiusKm = 250) {
  const list = useStore.getState().watch;
  update([...list, { id: `${Date.now().toString(36)}${list.length}`, name, lat, lon, radiusKm }].slice(0, WATCH_LIMIT));
  useStore.getState().flyTo(lat, lon, 2.1, 1.3);
}

/** Watches the browser's location, rounded to about a kilometre. Resolves to an error message, or null. */
export function locateAndWatch(radiusKm = 250): Promise<string | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve("This browser can’t share its location.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        addWatch("My location", Math.round(p.coords.latitude * 100) / 100, Math.round(p.coords.longitude * 100) / 100, radiusKm);
        resolve(null);
      },
      () => resolve("Location permission was refused. Enter a place or coordinates instead."),
      { maximumAge: 600_000, timeout: 15_000 },
    );
  });
}

/** Restores the watchlist and the notification choice from this browser. Call once on the live page. */
export function useWatchlistStore() {
  useEffect(() => {
    const notify = localStorage.getItem(NOTIFY_KEY) === "1" && "Notification" in window && Notification.permission === "granted";
    useStore.setState({ watch: loadWatchlist(), watchNotify: notify });
  }, []);
}

function AddPlace({ onDone }: { onDone: () => void }) {
  const [q, setQ] = useState("");
  const [radius, setRadius] = useState<number>(250);
  const [status, setStatus] = useState<string | null>(null);

  const add = (name: string, lat: number, lon: number) => {
    addWatch(name, lat, lon, radius);
    onDone();
  };

  const submit = async () => {
    const t = q.trim();
    if (!t) return;
    const c = parseCoordinates(t);
    if (c) return add(formatLatLon(c.lat, c.lon), c.lat, c.lon);
    setStatus("Searching places");
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(t)}`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      const [hit] = (await res.json()) as { display_name: string; lat: string; lon: string }[];
      if (!hit) return setStatus(`No place called “${t}” was found. Try a city name or coordinates.`);
      add(hit.display_name.split(",").slice(0, 2).join(",").trim(), Number(hit.lat), Number(hit.lon));
    } catch {
      setStatus("Place search is unavailable right now. Enter coordinates instead, like 35.68, 139.69.");
    }
  };

  const locate = async () => {
    setStatus("Finding your location");
    const err = await locateAndWatch(radius);
    if (err) setStatus(err);
    else onDone();
  };

  return (
    <form
      className="space-y-2 border border-line p-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="block text-[11px] text-dim">
        Place or coordinates
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setStatus(null);
          }}
          placeholder="Tokyo, or 35.68, 139.69"
          className="mt-1 h-8 w-full border border-line bg-obsidian/40 px-2 text-sm text-white placeholder:text-dim focus:border-cyan/60 focus:outline-none"
        />
      </label>
      <div>
        <span className="text-[11px] text-dim">Radius</span>
        <Segmented label="Watch radius" value={radius} onChange={setRadius} options={WATCH_RADII.map((r) => ({ value: r, label: `${r} km` }))} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="flex-1 border border-cyan/60 px-2 py-1.5 text-xs text-cyan hover:bg-cyan/10">
          Watch this place
        </button>
        <button type="button" onClick={() => void locate()} className="flex items-center gap-1.5 border border-line px-2 py-1.5 text-xs text-silver hover:text-white">
          <LocateFixed size={12} /> My location
        </button>
      </div>
      {status && (
        <p role="status" className="text-[11px] text-silver">
          {status}
        </p>
      )}
    </form>
  );
}

function PlaceRow({ place, now }: { place: WatchPlace; now: number }) {
  const events = useStore((s) => s.live);
  const since = useStore((s) => s.feedStatus.since);
  const select = useStore((s) => s.select);
  const flyTo = useStore((s) => s.flyTo);
  const [open, setOpen] = useState(false);
  const near = useMemo(() => eventsNear(place, events), [place, events]);
  const largest = near.reduce<number | null>((m, e) => (e.mag !== null && (m === null || e.mag > m) ? e.mag : m), null);
  const fresh = since !== null && near.some((e) => e.firstSeen > since);

  return (
    <li className="border-b border-line last:border-b-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            flyTo(place.lat, place.lon, 2.1, 1.2);
          }}
          className="min-w-0 flex-1 px-1 py-2 text-left hover:bg-white/5"
        >
          <span className="flex items-center gap-2">
            <span className="truncate text-sm text-white">{place.name}</span>
            {fresh && <span className="border border-cyan/60 px-1 text-[10px] text-cyan">New</span>}
          </span>
          <span className="block text-[11px] text-dim">
            {near.length ? `${near.length} within ${place.radiusKm} km, largest M${largest?.toFixed(1) ?? "?"}` : `Nothing within ${place.radiusKm} km in this feed`}
          </span>
        </button>
        <button type="button" aria-label={`Stop watching ${place.name}`} onClick={() => update(useStore.getState().watch.filter((p) => p.id !== place.id))} className="p-1.5 text-dim hover:text-white">
          <X size={13} />
        </button>
      </div>
      {open && near.length > 0 && (
        <ol className="pb-2">
          {near.slice(0, 6).map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  select({ kind: "live", id: e.id });
                  flyTo(e.lat, e.lon, 2, 1.2);
                }}
                className="flex w-full items-center gap-2 px-1 py-1 text-left hover:bg-white/5"
              >
                <MagBadge mag={e.mag} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-white">{e.place}</span>
                  <span className="block text-[11px] text-dim">{formatAgo(e.time, now)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

function NotifyToggle() {
  const on = useStore((s) => s.watchNotify);
  const [msg, setMsg] = useState<string | null>(null);
  const supported = typeof window !== "undefined" && "Notification" in window;
  if (!supported) return null;
  return (
    <div>
      <Toggle
        label="Notify me"
        description="A browser notification when a new earthquake lands inside a watched place, while this page is open."
        checked={on}
        onChange={async (v) => {
          if (v && Notification.permission !== "granted") {
            const p = await Notification.requestPermission();
            if (p !== "granted") {
              setMsg("Notifications are blocked for this site. Allow them in the browser’s site settings to use this.");
              return;
            }
          }
          setMsg(null);
          localStorage.setItem(NOTIFY_KEY, v ? "1" : "0");
          useStore.setState({ watchNotify: v });
        }}
      />
      {msg && <p className="mt-1 text-[11px] text-silver">{msg}</p>}
    </div>
  );
}

/** Saved places checked against the live feed. Stored only in this browser. */
export function Watchlist({ now }: { now: number }) {
  const watch = useStore((s) => s.watch);
  const [adding, setAdding] = useState(false);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    const on = (e: Event) => setAnnounce((e as CustomEvent<WatchHitDetail>).detail.text);
    window.addEventListener(WATCH_HIT_EVENT, on);
    return () => window.removeEventListener(WATCH_HIT_EVENT, on);
  }, []);

  return (
    <div>
      <SectionTitle
        aside={
          watch.length < WATCH_LIMIT && (
            <button type="button" onClick={() => setAdding(!adding)} className={cn("flex items-center gap-1 text-xs", adding ? "text-white" : "text-cyan hover:underline")}>
              {adding ? <X size={12} /> : <Plus size={12} />} {adding ? "Cancel" : "Add place"}
            </button>
          )
        }
      >
        Watched places
      </SectionTitle>
      {adding && <AddPlace onDone={() => setAdding(false)} />}
      {watch.length > 0 ? (
        <ul className="mt-1">
          {watch.map((p) => (
            <PlaceRow key={p.id} place={p} now={now} />
          ))}
        </ul>
      ) : (
        !adding && (
          <p className="text-xs leading-relaxed text-silver">
            <BellRing size={12} className="mr-1 inline text-cyan" />
            Watch a city or your location to see the earthquakes near it in this feed. Saved in this browser only.
          </p>
        )
      )}
      {watch.length > 0 && (
        <div className="mt-3">
          <NotifyToggle />
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
