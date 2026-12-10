"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useCatalog } from "@/components/shell/experience";
import { useStore } from "@/state/store";
import { ARCHIVE } from "@/lib/archive/events";
import { formatLatLon, parseCoordinates, toLatLon } from "@/lib/geo";
import { sound } from "@/lib/sound";

type Result =
  | { kind: "archive"; label: string; sub: string; slug: string }
  | { kind: "region"; label: string; sub: string; region: number }
  | { kind: "coords"; label: string; sub: string; lat: number; lon: number }
  | { kind: "id"; label: string; sub: string; id: string }
  | { kind: "place"; label: string; sub: string; lat: number; lon: number };

/** Search across archive names, catalogue regions, coordinates, USGS event ids and (on Enter) place names. */
export function SearchBox() {
  const router = useRouter();
  const { catalog } = useCatalog();
  const [q, setQ] = useState("");
  const [places, setPlaces] = useState<Result[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const results = useMemo<Result[]>(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const out: Result[] = [];
    const c = parseCoordinates(q);
    if (c) out.push({ kind: "coords", label: formatLatLon(c.lat, c.lon), sub: "Go to coordinates", ...c });
    if (/^[a-z]{2,8}\d[a-z0-9_]{4,}$/i.test(q.trim())) out.push({ kind: "id", label: q.trim(), sub: "Look up USGS event id", id: q.trim() });
    for (const a of ARCHIVE) if (`${a.name} ${a.place} ${a.slug}`.toLowerCase().includes(t)) out.push({ kind: "archive", label: a.name, sub: `${a.place}, ${a.slug.slice(-4)}`, slug: a.slug });
    if (catalog) {
      catalog.index.regions.forEach((r, i) => {
        if (r.toLowerCase().includes(t)) out.push({ kind: "region", label: r, sub: "Filter to this region", region: i });
      });
    }
    return out.slice(0, 9);
  }, [q, catalog]);

  const all = [...results, ...places];

  const choose = async (r: Result) => {
    const s = useStore.getState();
    sound.select();
    if (r.kind === "archive") router.push(`/archive/${r.slug}`);
    else if (r.kind === "coords" || r.kind === "place") s.flyTo(r.lat, r.lon, 1.9, 1.4);
    else if (r.kind === "region" && catalog) {
      s.setFilter({ region: r.region });
      // Fly to the mean position of the region's events.
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < catalog.total; i++) {
        if (catalog.region[i] !== r.region || catalog.mag[i] === 0) continue;
        x += catalog.dir[i * 3];
        y += catalog.dir[i * 3 + 1];
        z += catalog.dir[i * 3 + 2];
      }
      if (x || y || z) {
        const ll = toLatLon(x, y, z);
        s.flyTo(ll.lat, ll.lon, 2.1, 1.4);
      }
    } else if (r.kind === "id" && catalog) {
      setStatus("Looking up the event");
      const idx = await catalog.findById(r.id);
      if (idx >= 0) {
        s.set({ head: Math.max(catalog.day[idx] + 1, s.head), span: s.span });
        s.select({ kind: "catalog", index: idx });
        s.flyTo(catalog.lat[idx], catalog.lon[idx], 2.0, 1.4);
        setStatus(null);
      } else setStatus("That id is not in the M4.5+ catalogue (it may be smaller, or an alternate id).");
    }
    setQ("");
    setPlaces([]);
  };

  const geocode = async () => {
    const t = q.trim();
    if (t.length < 3 || parseCoordinates(t)) return;
    setStatus("Searching places");
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(t)}`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      const j = (await res.json()) as { display_name: string; lat: string; lon: string }[];
      setPlaces(j.map((p) => ({ kind: "place", label: p.display_name.split(",").slice(0, 2).join(","), sub: p.display_name.split(",").slice(2, 4).join(",").trim() || "Place", lat: Number(p.lat), lon: Number(p.lon) })));
      setStatus(j.length ? null : "No places found.");
    } catch {
      setStatus("Place search is unavailable right now.");
    }
  };

  return (
    <div className="relative">
      <label className="flex items-center gap-2 border border-line bg-obsidian/40 px-3 focus-within:border-cyan/60">
        <Search size={14} className="text-dim" />
        <span className="sr-only">Search</span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPlaces([]);
            setStatus(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (all[0] && all[0].kind !== "region") void choose(all[0]);
              else void geocode();
            }
            if (e.key === "Escape") setQ("");
          }}
          placeholder="Place, region, coordinates or event id"
          className="h-9 w-full bg-transparent text-sm text-white placeholder:text-dim focus:outline-none"
        />
      </label>
      {(all.length > 0 || status || q.trim().length >= 3) && q && (
        <div className="panel absolute inset-x-0 top-11 z-30 max-h-80 overflow-auto scroll-thin py-1">
          {all.map((r, i) => (
            <button key={`${r.kind}${i}`} type="button" onClick={() => void choose(r)} className="block w-full px-3 py-2 text-left hover:bg-white/5">
              <span className="block truncate text-sm text-white">{r.label}</span>
              <span className="block truncate text-xs text-dim">{r.sub}</span>
            </button>
          ))}
          {!places.length && !parseCoordinates(q) && q.trim().length >= 3 && (
            <button type="button" onClick={() => void geocode()} className="block w-full px-3 py-2 text-left text-xs text-cyan hover:bg-white/5">
              Search places named “{q.trim()}” (OpenStreetMap)
            </button>
          )}
          {status && <p className="px-3 py-2 text-xs text-silver">{status}</p>}
        </div>
      )}
    </div>
  );
}
