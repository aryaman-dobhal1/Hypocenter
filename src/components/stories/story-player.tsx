"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight, ExternalLink, Pause, Play, X } from "lucide-react";
import { useStore, type ColorMode, type Section } from "@/state/store";
import { storyById, STORIES, type StoryStep } from "@/lib/stories";
import { SECTION_PRESETS } from "@/lib/sections";
import { dayFromIso, formatDay } from "@/lib/time";
import { catalogRef } from "@/components/shell/experience";
import { userInput } from "@/components/globe/camera-rig";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/cn";

type Snapshot = { head: number; span: number | null; speed: number; colorMode: ColorMode; section: Section | null; panels: { left: boolean; right: boolean }; isc: boolean };

const presetSection = (id: string): Section | null => {
  const p = SECTION_PRESETS.find((v) => v.id === id);
  return p ? { lat: p.lat, lon: p.lon, azimuth: p.azimuth, halfWidthKm: p.halfWidthKm, label: p.label } : null;
};
const dayOfIso = (iso: string) => (iso === "now" ? useStore.getState().now : (dayFromIso(iso) ?? useStore.getState().now));

function usgsTotal() {
  const c = catalogRef.current;
  return c ? c.index.years.reduce((s, y) => s + y.usgs, 0) : null;
}

/** Puts the globe into the state a step describes. */
function applyStep(step: StoryStep) {
  const s = useStore.getState();
  const patch: Partial<ReturnType<typeof useStore.getState>> = { marker: step.marker ?? null, selected: null, focus: null, plate: null };
  if (step.color) patch.colorMode = step.color;
  if (step.section !== undefined) patch.section = step.section ? presetSection(step.section) : null;
  if (step.time) {
    patch.head = Math.min(s.now, dayOfIso(step.time.at));
    patch.span = step.time.span;
    patch.playing = false;
  }
  if (step.play) {
    const from = dayOfIso(step.play.from);
    const to = dayOfIso(step.play.to);
    patch.head = from;
    patch.span = step.play.span;
    // Finish the replay a little before the caption moves on, so the end state is visible.
    patch.speed = (to - from) / (step.hold * 0.8);
    patch.playing = true;
  }
  useStore.setState(patch);
  if (step.isc !== undefined) s.setFilter({ isc: step.isc });
  const sectionOpen = step.section !== undefined ? !!step.section : !!s.section;
  if (step.view && !sectionOpen) s.flyTo(step.view.lat, step.view.lon, step.view.distance, 2.4);
}

function PlayheadDate() {
  const head = useStore((s) => s.head);
  return <span className="num text-xs text-silver">{formatDay(head)}</span>;
}

export function StoryPlayer({ id }: { id: string }) {
  const story = storyById(id);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const snapshot = useRef<Snapshot | null>(null);
  const elapsed = useRef(0);
  const stepStart = useRef(0);

  // Remember the time machine as it was, and put it back on exit.
  useEffect(() => {
    const s = useStore.getState();
    snapshot.current = { head: s.head, span: s.span, speed: s.speed, colorMode: s.colorMode, section: s.section, panels: s.panels, isc: s.filter.isc };
    useStore.setState({ panels: { left: false, right: false } });
    return () => {
      const snap = snapshot.current;
      if (!snap) return;
      useStore.setState({ head: snap.head, span: snap.span, speed: snap.speed, colorMode: snap.colorMode, section: snap.section, panels: snap.panels, playing: false, marker: null });
      useStore.getState().setFilter({ isc: snap.isc });
    };
  }, []);

  const step = story?.steps[index];

  // Enter a step.
  useEffect(() => {
    if (!step) return;
    applyStep(step);
    elapsed.current = 0;
    stepStart.current = performance.now();
    sound.whoosh(1.2);
  }, [step]);

  // Clock: advances the caption, ends replays on time, and pauses if the visitor takes the camera.
  useEffect(() => {
    if (!step || done) return;
    let raf = 0;
    let last = performance.now();
    const toDay = step.play ? dayOfIso(step.play.to) : null;
    const tick = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      const s = useStore.getState();
      if (toDay !== null && s.head >= toDay && s.playing) s.set({ playing: false, head: toDay });
      if (userInput.at > stepStart.current && !paused) {
        setPaused(true);
        s.set({ playing: false });
        return;
      }
      if (!paused) {
        elapsed.current += dt;
        setProgress(Math.min(1, elapsed.current / step.hold));
        if (elapsed.current >= step.hold) {
          if (story && index < story.steps.length - 1) {
            setIndex(index + 1);
            setProgress(0);
          } else setDone(true);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, paused, done, index, story]);

  const exit = () => useStore.setState({ story: null });
  const go = (i: number) => {
    if (!story) return;
    setDone(false);
    setPaused(false);
    setProgress(0);
    setIndex(Math.max(0, Math.min(story.steps.length - 1, i)));
  };
  const togglePause = () => {
    if (!step) return;
    if (paused) {
      // Resuming after the visitor moved the camera: carry on from here without snapping back.
      stepStart.current = performance.now();
      userInput.at = 0;
      const toDay = step.play ? dayOfIso(step.play.to) : null;
      if (toDay !== null && useStore.getState().head < toDay) useStore.getState().set({ playing: true });
      setPaused(false);
    } else {
      setPaused(true);
      useStore.getState().set({ playing: false });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (e.key === "Escape") exit();
      else if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === " ") {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!story || !step) return null;
  const total = usgsTotal();
  const body = step.body.replace("{total}", total ? total.toLocaleString("en-US") : "Hundreds of thousands of");

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-14 z-20 flex justify-start md:inset-x-6 md:bottom-6">
      <section aria-label={`Guided tour: ${story.title}`} className="panel pointer-events-auto w-full max-w-[31rem] bg-obsidian/85 p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-silver">
            {story.title} <span className="num text-dim">· {index + 1} of {story.steps.length}</span>
          </p>
          <div className="flex items-center gap-3">
            <PlayheadDate />
            <button type="button" onClick={exit} aria-label="End tour" className="text-silver hover:text-white">
              <X size={16} />
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={done ? "done" : index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35 }} aria-live="polite">
            {done ? (
              <div className="pt-3">
                <h2 className="wide text-2xl font-semibold leading-tight text-white">End of tour</h2>
                <p className="mt-2 text-sm leading-relaxed text-silver">Keep exploring from here, or take another tour.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      snapshot.current = null; // keep the tour's final view
                      useStore.setState({ story: null, panels: { left: true, right: true } });
                    }}
                    className="bg-cyan px-3 py-2 text-xs font-medium text-obsidian hover:bg-white"
                  >
                    Explore from here
                  </button>
                  {STORIES.filter((s) => s.id !== story.id).map((s) => (
                    <button key={s.id} type="button" onClick={() => useStore.setState({ story: s.id })} className="border border-line-strong px-3 py-2 text-xs text-white hover:border-cyan hover:text-cyan">
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="pt-3">
                <h2 className="wide text-2xl font-semibold leading-tight text-white">{step.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-silver">{body}</p>
                {step.source && (
                  <a href={step.source.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] text-dim hover:text-cyan">
                    Source: {step.source.title} <ExternalLink size={10} />
                  </a>
                )}
                {paused && <p className="mt-2 text-[11px] text-amber">Paused while you explore. Press play to continue.</p>}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-4 flex items-center gap-3">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0 && !done} aria-label="Previous step" className="grid h-8 w-8 place-items-center border border-line text-silver hover:text-white disabled:opacity-30">
            <ChevronLeft size={14} />
          </button>
          <button type="button" onClick={togglePause} disabled={done} aria-label={paused ? "Play" : "Pause"} className="grid h-8 w-8 place-items-center border border-line text-white hover:border-cyan disabled:opacity-30">
            {paused ? <Play size={13} /> : <Pause size={13} />}
          </button>
          <button type="button" onClick={() => (index < story.steps.length - 1 ? go(index + 1) : setDone(true))} disabled={done} aria-label="Next step" className="grid h-8 w-8 place-items-center border border-line text-silver hover:text-white disabled:opacity-30">
            <ChevronRight size={14} />
          </button>
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {story.steps.map((_, i) => (
              <span key={i} className="h-1 flex-1 bg-white/10">
                <span className={cn("block h-full bg-cyan")} style={{ width: `${done || i < index ? 100 : i === index ? progress * 100 : 0}%` }} />
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function TourList({ onPick }: { onPick?: () => void }) {
  return (
    <ul className="space-y-1">
      {STORIES.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => {
              useStore.setState({ story: s.id });
              sound.select();
              onPick?.();
            }}
            className="group w-full px-2 py-2 text-left hover:bg-white/5"
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-white group-hover:text-cyan">{s.title}</span>
              <span className="num shrink-0 text-[11px] text-dim">{Math.round(s.steps.reduce((t, v) => t + v.hold, 0) / 60)} min</span>
            </span>
            <span className="block text-[11px] leading-snug text-dim">{s.summary}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
