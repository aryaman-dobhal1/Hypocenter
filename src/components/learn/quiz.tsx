"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, RotateCcw, X } from "lucide-react";
import { useStore } from "@/state/store";
import { joinArchive, type ArchiveRecord } from "@/lib/archive/data";
import { buildRound, type QuizEvent } from "@/lib/quiz";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/cn";

/** Eight questions: what the page explains, and real archive events compared by size or date. */
export function Quiz() {
  const [events, setEvents] = useState<QuizEvent[]>([]);
  const [seed, setSeed] = useState(1);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/data/archive.json")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { events: ArchiveRecord[] }) => {
        if (!live) return;
        setEvents(joinArchive(j.events).map((a) => ({ name: a.name, year: new Date(a.record.usgs.time).getUTCFullYear(), mag: a.record.usgs.mag, time: a.record.usgs.time, lat: a.record.usgs.lat, lon: a.record.usgs.lon })));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const round = useMemo(() => buildRound(events, seed), [events, seed]);
  const q = round[step];
  const done = step >= round.length;

  const choose = (i: number) => {
    if (picked !== null || !q) return;
    setPicked(i);
    const right = i === q.answer;
    if (right) setScore((s) => s + 1);
    sound.select();
    if (q.focus) {
      useStore.setState({ marker: q.focus });
      useStore.getState().flyTo(q.focus.lat, q.focus.lon, 2.6, 1.4);
    }
  };
  const next = () => {
    setPicked(null);
    setStep((s) => s + 1);
  };
  const restart = () => {
    setSeed((s) => s + 7);
    setStep(0);
    setScore(0);
    setPicked(null);
    useStore.setState({ marker: null });
  };

  return (
    <div className="well p-4" aria-live="polite">
      <div className="mb-3 flex items-center justify-between text-[11px] text-dim">
        <span className="num">{done ? "Finished" : `Question ${step + 1} of ${round.length}`}</span>
        <span className="num">
          Score <span className="text-white">{score}</span>
        </span>
      </div>
      <div className="mb-4 flex gap-[3px]" aria-hidden="true">
        {round.map((_, i) => (
          <span key={i} className={cn("h-[3px] flex-1 transition-colors", i < step ? "bg-cyan" : i === step ? "bg-cyan/40" : "bg-white/10")} />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p className="num text-3xl font-light text-white">
              {score} / {round.length}
            </p>
            <p className="mt-1 text-sm text-silver">{score === round.length ? "Every one right." : score >= round.length * 0.6 ? "A solid grasp of how earthquakes work." : "The topics above cover every answer."}</p>
            <button type="button" onClick={restart} className="mt-4 inline-flex items-center gap-2 border border-cyan/60 px-3 py-2 text-xs text-cyan hover:bg-cyan/10">
              <RotateCcw size={13} /> New round
            </button>
          </motion.div>
        ) : (
          q && (
            <motion.div key={q.id + seed} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22 }}>
              <p className="text-[15px] leading-snug text-white">{q.prompt}</p>
              <div className="mt-3 grid gap-1.5" role="group" aria-label="Answers">
                {q.options.map((o, i) => {
                  const state = picked === null ? "idle" : i === q.answer ? "right" : i === picked ? "wrong" : "other";
                  return (
                    <button
                      key={o}
                      type="button"
                      disabled={picked !== null}
                      onClick={() => choose(i)}
                      className={cn(
                        "flex items-center justify-between gap-3 border px-3 py-2 text-left text-sm transition-colors",
                        state === "idle" && "border-line-strong text-silver hover:border-cyan/60 hover:text-white",
                        state === "right" && "border-[#3ddc84]/70 bg-[#3ddc84]/10 text-white",
                        state === "wrong" && "border-red/70 bg-red/10 text-white",
                        state === "other" && "border-line text-dim",
                      )}
                    >
                      {o}
                      {state === "right" && <Check size={14} className="shrink-0 text-[#3ddc84]" aria-label="Correct answer" />}
                      {state === "wrong" && <X size={14} className="shrink-0 text-red" aria-label="Your answer, incorrect" />}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                  <p className="mt-3 text-xs leading-relaxed text-silver">
                    <span className={picked === q.answer ? "text-[#3ddc84]" : "text-red"}>{picked === q.answer ? "Right. " : "Not quite. "}</span>
                    {q.explain}
                    {q.focus && " The globe shows where."}
                  </p>
                  <button type="button" onClick={next} autoFocus className="mt-3 border border-cyan/60 px-3 py-1.5 text-xs text-cyan hover:bg-cyan/10">
                    {step + 1 < round.length ? "Next question" : "See your score"}
                  </button>
                </motion.div>
              )}
            </motion.div>
          )
        )}
      </AnimatePresence>
    </div>
  );
}
