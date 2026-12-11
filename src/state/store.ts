import { create } from "zustand";
import { NO_FILTER, type Filter } from "@/lib/catalog/catalog";
import type { FeedLevel, FeedPeriod, LiveEvent } from "@/lib/live/feeds";
import type { WatchPlace } from "@/lib/live/watchlist";
import { dayOf, CATALOG_START_DAY } from "@/lib/time";

export type ColorMode = "magnitude" | "depth" | "age";
/** How catalogue events are drawn: sized by magnitude, sized by radiated energy, as a density glow, or as an energy heat surface. */
export type MarkerStyle = "points" | "energy" | "density" | "heat";
export type Palette = "standard" | "colorblind";
export type Lighting = "cinematic" | "night" | "real";
export type Selection = { kind: "catalog"; index: number } | { kind: "live"; id: string };
export type Section = { lat: number; lon: number; azimuth: number; halfWidthKm: number; label: string };
export type Flight = { lat: number; lon: number; distance: number; seq: number; duration?: number };
export type Focus = { lat: number; lon: number; radiusKm: number; label: string } | null;

/** Which data the globe shows and how it responds: the time machine, the live USGS feed, or an archive page. Set by each route. */
export type Mode = "history" | "live" | "archive";
/** A highlighted location (an archive earthquake), drawn as a beacon even where the catalogue has no event. */
export type Marker = { lat: number; lon: number; mag: number } | null;
export type FeedStatus = {
  state: "idle" | "loading" | "ready" | "error";
  /** When USGS generated the feed we last received, ms. */
  generated: number | null;
  /** When this page last received a response, ms. */
  fetched: number | null;
  error: string | null;
  /** When the first response for the current feed arrived; events first seen after it are "new". */
  since: number | null;
  /** Records dropped because they failed validation. */
  rejected: number;
};

export const SPEEDS = [1, 2, 5, 10, 25, 50, 100] as const;
/** Window lengths in days. `null` means "everything up to the playhead". */
export const SPANS: { label: string; days: number | null }[] = [
  { label: "Day", days: 1 },
  { label: "Week", days: 7 },
  { label: "Month", days: 30.44 },
  { label: "Year", days: 365.25 },
  { label: "Decade", days: 3652.5 },
  { label: "All", days: null },
];

type State = {
  introDone: boolean;
  mode: Mode;
  feed: { period: FeedPeriod; level: FeedLevel };
  feedStatus: FeedStatus;
  colorMode: ColorMode;
  markerStyle: MarkerStyle;
  palette: Palette;
  layers: { plates: boolean; motion: boolean; clouds: boolean; pillars: boolean; catalog: boolean };
  lighting: Lighting;
  plate: string | null;
  placingSection: boolean;
  head: number;
  span: number | null;
  playing: boolean;
  /** Days of history per second. The timeline offers SPEEDS; guided tours may set other values. */
  speed: number;
  /** The guided tour being played, if any. */
  story: string | null;
  filter: Filter;
  selected: Selection | null;
  hovered: { sel: Selection; x: number; y: number } | null;
  section: Section | null;
  flight: Flight | null;
  focus: Focus;
  marker: Marker;
  loaded: { years: number; totalYears: number; error: string | null };
  live: LiveEvent[];
  /** Live events that arrived after the first load, for the pulse animation. */
  pulses: { id: string; lat: number; lon: number; mag: number; at: number }[];
  panels: { left: boolean; right: boolean };
  now: number; // day, captured once on the client
  /** Watched places for the live feed (localStorage, loaded on the live page). */
  watch: WatchPlace[];
  /** Browser notifications for new events inside a watched place (the user opted in). */
  watchNotify: boolean;
  /** Live event under the pointer in the feed list, highlighted on the globe. */
  hoverLive: string | null;
  /** Catalogue event under the pointer in a side-panel list, highlighted on the globe. */
  hoverCatalog: number | null;
  /** Play M6+ events as notes while the time machine plays. */
  sonify: boolean;
  /** Open Earthquake Detective case, or null. */
  caseId: string | null;
};

type Actions = {
  set: (p: Partial<State>) => void;
  setFilter: (p: Partial<Filter>) => void;
  toggleLayer: (k: keyof State["layers"]) => void;
  flyTo: (lat: number, lon: number, distance?: number, duration?: number) => void;
  select: (s: Selection | null) => void;
  /** Switches between history and live, clearing anything that belongs to the other mode. */
  setMode: (m: Mode) => void;
  window: () => [number, number];
};

let seq = 0;
/** Placeholder for "today" until the client clock is read (keeps server and client renders identical). */
const PLACEHOLDER_DAY = CATALOG_START_DAY + 365 * 51;

export const useStore = create<State & Actions>((set, get) => ({
  introDone: false,
  mode: "history",
  feed: { period: "day", level: "2.5" },
  feedStatus: { state: "idle", generated: null, fetched: null, since: null, error: null, rejected: 0 },
  colorMode: "magnitude",
  markerStyle: "points",
  palette: "standard",
  layers: { plates: false, motion: false, clouds: false, pillars: true, catalog: true },
  lighting: "cinematic",
  plate: null,
  placingSection: false,
  head: PLACEHOLDER_DAY,
  span: null,
  playing: false,
  speed: 10,
  story: null,
  filter: NO_FILTER,
  selected: null,
  hovered: null,
  section: null,
  flight: null,
  focus: null,
  marker: null,
  loaded: { years: 0, totalYears: 0, error: null },
  live: [],
  pulses: [],
  panels: { left: true, right: true },
  now: PLACEHOLDER_DAY,
  watch: [],
  watchNotify: false,
  hoverLive: null,
  hoverCatalog: null,
  sonify: false,
  caseId: null,

  set: (p) => set(p),
  setFilter: (p) => set({ filter: { ...get().filter, ...p } }),
  toggleLayer: (k) => set({ layers: { ...get().layers, [k]: !get().layers[k] } }),
  flyTo: (lat, lon, distance = 2.2, duration) => set({ flight: { lat, lon, distance, seq: ++seq, duration } }),
  select: (s) => set({ selected: s }),
  setMode: (mode) => {
    if (get().mode === mode) return;
    set({ mode, selected: null, hovered: null, section: null, plate: null, focus: null, marker: null, placingSection: false, playing: false, story: null, caseId: null });
  },
  window: () => {
    const { head, span } = get();
    return [span === null ? CATALOG_START_DAY - 1 : head - span, head];
  },
}));

/**
 * Call once on the client: the playhead starts at "now", unless something (a shared link, an archive page)
 * already moved it. Child effects run before this one, so they get there first.
 */
export function initClock() {
  const now = dayOf(Date.now());
  const { head } = useStore.getState();
  useStore.setState({ now, head: head === PLACEHOLDER_DAY ? now : Math.min(head, now) });
}

// Development aid: inspect state from the browser console as window.__hypo.getState().
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") (window as unknown as { __hypo: typeof useStore }).__hypo = useStore;
