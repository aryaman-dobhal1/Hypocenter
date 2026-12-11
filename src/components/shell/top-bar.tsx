"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Settings2, Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import { useStore } from "@/state/store";
import { sound, type SoundSettings } from "@/lib/sound";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { Toggle } from "@/components/ui/controls";

const NAV = [
  { href: "/", label: "Time machine" },
  { href: "/live", label: "Live" },
  { href: "/archive", label: "Archive" },
  { href: "/analytics", label: "Analytics" },
  { href: "/learn", label: "Learn" },
];

function useSound() {
  const [s, setS] = useState<SoundSettings>(sound.settings);
  useEffect(() => sound.subscribe(setS), []);
  return s;
}

function Popover({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => !ref.current?.parentElement?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} className={cn("panel absolute right-0 top-11 z-50 w-72 p-4", className)}>
      {children}
    </div>
  );
}

function SoundControl() {
  const s = useSound();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={s.enabled ? "Sound on: open sound settings" : "Sound off: open sound settings"}
        className="flex h-9 items-center gap-2 rounded-full px-3 text-[13px] text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
      >
        {s.enabled ? <Volume2 size={15} className="text-cyan" /> : <VolumeX size={15} />}
        <span className="hidden whitespace-nowrap lg:inline">{s.enabled ? "Sound on" : "Sound off"}</span>
      </button>
      <Popover open={open} onClose={() => setOpen(false)}>
        <Toggle label="Sound" checked={s.enabled} onChange={(v) => void sound.setEnabled(v)} />
        {(["master", "ambient", "ui"] as const).map((k) => (
          <label key={k} className="mt-3 block text-xs text-silver">
            <span className="flex justify-between">
              {k === "master" ? "Master volume" : k === "ambient" ? "Ambient" : "Interface sounds"}
              <span className="num text-dim">{Math.round(s[k] * 100)}%</span>
            </span>
            <input type="range" className="slider mt-1 w-full" min={0} max={1} step={0.05} value={s[k]} onChange={(e) => sound.setVolume(k, Number(e.target.value))} disabled={!s.enabled} />
          </label>
        ))}
        <p className="mt-3 text-xs leading-relaxed text-dim">Every sound is synthesised. None of them are recordings of earthquakes.</p>
      </Popover>
    </div>
  );
}

function SettingsControl() {
  const [open, setOpen] = useState(false);
  const palette = useStore((s) => s.palette);
  const [reduce, setReduce] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setReduce(document.documentElement.dataset.motion === "reduce");
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-label="Display settings"
        className="grid h-9 w-9 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
      >
        <Settings2 size={15} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)}>
        <Toggle
          label="Colour-blind safe palette"
          checked={palette === "colorblind"}
          onChange={(v) => {
            useStore.setState({ palette: v ? "colorblind" : "standard" });
            localStorage.setItem("hypocenter:palette", v ? "colorblind" : "standard");
          }}
        />
        <div className="mt-3">
          <Toggle
            label="Reduce motion"
            checked={reduce}
            onChange={(v) => {
              setReduce(v);
              if (v) document.documentElement.dataset.motion = "reduce";
              else delete document.documentElement.dataset.motion;
              localStorage.setItem("hypocenter:motion", v ? "reduce" : "full");
            }}
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-dim">Reduce motion also follows your system setting. It turns off the intro, camera flights and idle rotation.</p>
        <Link href="/about" onClick={() => setOpen(false)} className="mt-3 inline-block text-xs text-cyan hover:underline">
          Data sources and limitations
        </Link>
      </Popover>
    </div>
  );
}

function CatalogStatus() {
  const { years, totalYears, error } = useStore((s) => s.loaded);
  if (error) return <span role="alert" className="text-xs text-red">{error}</span>;
  if (!totalYears) return null;
  const done = years === totalYears;
  return (
    <>
    {/* Screen readers hear only the start and the end of loading, not every year as it arrives. */}
    <span className="sr-only" role="status">{done ? "Earthquake catalogue loaded." : "Loading the earthquake catalogue."}</span>
    <div className="hidden min-w-36 flex-col items-end gap-1 lg:flex" aria-hidden="true">
      <span className="num text-[11px] text-dim">{done ? "Catalogue loaded" : `Loading catalogue: ${years} of ${totalYears} years`}</span>
      {!done && (
        <span className="h-px w-36 bg-line">
          <span className="block h-px bg-cyan transition-[width] duration-300" style={{ width: `${(years / totalYears) * 100}%` }} />
        </span>
      )}
    </div>
    </>
  );
}

export function TopBar() {
  const path = usePathname();
  const introDone = useStore((s) => s.introDone);
  const hidden = path === "/" && !introDone;
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-4 px-4 transition-opacity duration-700 [text-shadow:0_1px_12px_rgb(5_7_11/0.9)] sm:px-6",
        hidden ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      {/* No slab: the header floats on the globe. A soft fall-off from the top edge keeps it legible over bright land. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 bg-gradient-to-b from-obsidian/55 to-transparent" />
      <Link href="/" className="flex items-center gap-3" aria-label="Hypocenter home">
        <Logo />
        <span className="display text-[1.4rem] leading-none">Hypocenter</span>
      </Link>
      <nav aria-label="Main" className="hidden items-center md:flex">
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn("relative whitespace-nowrap px-2.5 py-2 text-[14px] lg:px-3.5 transition-colors duration-200", active ? "text-white" : "text-white/60 hover:text-white")}
            >
              {n.label === "Live" && <span className="live-beacon relative mr-2 !h-1.5 !w-1.5 align-middle" aria-hidden="true" />}
              <span className="relative">{n.label}</span>
              {active && (
                <motion.span
                  layoutId="nav-active"
                  transition={{ type: "spring", stiffness: 420, damping: 38 }}
                  className="absolute inset-x-3 bottom-0.5 h-px bg-cyan"
                />
              )}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2">
        <CatalogStatus />
        <SoundControl />
        <SettingsControl />
      </div>
    </header>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-obsidian/90 backdrop-blur-md md:hidden">
      {NAV.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("py-3 text-center text-xs", active ? "text-cyan" : "text-silver")}>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
