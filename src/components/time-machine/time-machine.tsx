"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { PanelLeft, PanelRight, SlidersHorizontal, Info } from "lucide-react";
import { useStore } from "@/state/store";
import { catalogRef } from "@/components/shell/experience";
import { readShareParams } from "@/lib/share";
import { cinematic } from "@/components/globe/cinematic";
import { HOME } from "@/components/globe/camera-rig";
import { Intro } from "./intro";
import { LeftPanel } from "./left-panel";
import { RightPanel } from "./right-panel";
import { DetectivePanel } from "@/components/detective/detective";
import { Timeline } from "./timeline";
import { Sonifier } from "./sonifier";
import { StoryPlayer } from "@/components/stories/story-player";
import { cn } from "@/lib/cn";

const slide = (from: number) => ({
  initial: { opacity: 0, x: from },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: from },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
});

/** Opens a shared link: applies its parameters, skips the intro, and selects its event once loaded. */
function useShareLink() {
  useEffect(() => {
    const { event, any } = readShareParams();
    if (!any) return;
    cinematic.exposure = 1;
    cinematic.reveal = 1;
    useStore.setState({ introDone: true });
    // Bring the planet in from the intro's far start position (a section link frames itself).
    if (!useStore.getState().section) useStore.getState().flyTo(HOME.lat, HOME.lon, HOME.distance, 1.6);
    if (!event) return;
    let stop = false;
    const tryFind = async () => {
      const c = catalogRef.current;
      if (!c || !c.ready) {
        if (!stop) setTimeout(tryFind, 500);
        return;
      }
      const i = await c.findById(event);
      if (i >= 0 && !stop) {
        useStore.getState().select({ kind: "catalog", index: i });
        useStore.getState().flyTo(c.lat[i], c.lon[i], 2.0, 1.4);
      }
    };
    void tryFind();
    return () => {
      stop = true;
    };
  }, []);
}

export function TimeMachine() {
  const introDone = useStore((s) => s.introDone);
  const story = useStore((s) => s.story);
  const caseId = useStore((s) => s.caseId);
  const panels = useStore((s) => s.panels);
  const set = useStore((s) => s.set);
  const [sheet, setSheet] = useState<"none" | "controls" | "details">("none");
  useShareLink();

  // On narrow tablets two side panels would hide the globe: start with details closed.
  useEffect(() => {
    const w = window.innerWidth;
    const { panels } = useStore.getState();
    if (w >= 768 && w < 1100 && panels.left && panels.right) useStore.getState().set({ panels: { ...panels, right: false } });
  }, []);

  // On phones, selecting an event opens the details sheet.
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (window.innerWidth < 768 && ((s.selected && s.selected !== prev.selected) || (s.caseId && s.caseId !== prev.caseId))) setSheet("details");
      }),
    [],
  );

  // The timeline's control row wraps on narrower screens; keep the side panels clear of it.
  const timelineBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = timelineBox.current;
    if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--timeline-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--timeline-h");
    };
  }, [story, introDone]);

  if (!introDone) return <Intro />;
  if (story) return <StoryPlayer key={story} id={story} />;

  return (
    <>
      <Sonifier />
      {/* Desktop and tablet */}
      <div className="hidden md:block">
        <AnimatePresence>
          {panels.left && (
            <motion.div key="left" {...slide(-24)} className="fixed left-4 top-20 flex" style={{ bottom: "calc(var(--timeline-h, 10.5rem) + 1.75rem)" }}>
              <LeftPanel />
            </motion.div>
          )}
          {panels.right && (
            <motion.div key="right" {...slide(24)} className="fixed right-4 top-20 flex" style={{ bottom: "calc(var(--timeline-h, 10.5rem) + 1.75rem)" }}>
              {caseId ? <DetectivePanel key={caseId} /> : <RightPanel />}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="pointer-events-auto fixed left-4 top-20 z-10 flex flex-col gap-1" style={{ transform: panels.left ? "translateX(19.6rem)" : undefined }}>
          <button
            type="button"
            aria-label={panels.left ? "Hide controls" : "Show controls"}
            aria-pressed={panels.left}
            onClick={() => set({ panels: { ...panels, left: !panels.left } })}
            className="panel grid h-8 w-8 place-items-center text-silver hover:text-white"
          >
            <PanelLeft size={14} />
          </button>
        </div>
        <div className="pointer-events-auto fixed right-4 top-20 z-10" style={{ transform: panels.right ? "translateX(-21.6rem)" : undefined }}>
          <button
            type="button"
            aria-label={panels.right ? "Hide details" : "Show details"}
            aria-pressed={panels.right}
            onClick={() => set({ panels: { ...panels, right: !panels.right } })}
            className="panel grid h-8 w-8 place-items-center text-silver hover:text-white"
          >
            <PanelRight size={14} />
          </button>
        </div>
        <motion.div ref={timelineBox} {...slide(0)} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="fixed inset-x-4 bottom-4">
          <Timeline />
        </motion.div>
      </div>

      {/* Phone */}
      <div className="md:hidden">
        <div className="pointer-events-auto fixed inset-x-3 bottom-14 flex flex-col gap-2">
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSheet(sheet === "controls" ? "none" : "controls")} className={cn("panel flex items-center gap-2 px-3 py-2 text-xs", sheet === "controls" ? "text-cyan" : "text-silver")}>
              <SlidersHorizontal size={13} /> Controls
            </button>
            <button type="button" onClick={() => setSheet(sheet === "details" ? "none" : "details")} className={cn("panel flex items-center gap-2 px-3 py-2 text-xs", sheet === "details" ? "text-cyan" : "text-silver")}>
              <Info size={13} /> Details
            </button>
          </div>
          <Timeline compact />
        </div>
        <AnimatePresence>
          {sheet !== "none" && (
            <motion.div
              key={sheet}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto fixed inset-x-0 bottom-12 top-24 z-30 flex flex-col [&>aside]:max-h-full [&>aside]:w-full"
            >
              <button type="button" onClick={() => setSheet("none")} className="mx-auto mb-1 h-1.5 w-12 shrink-0 bg-line-strong" aria-label="Close sheet" />
              {sheet === "controls" ? <LeftPanel /> : caseId ? <DetectivePanel key={caseId} /> : <RightPanel />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
