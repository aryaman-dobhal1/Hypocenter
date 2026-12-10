"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useCatalog } from "@/components/shell/experience";
import { useStore } from "@/state/store";
import { CASES, type Case, type Evidence, type StepView } from "@/lib/detective";
import { loadPlates, type PlatesData } from "@/lib/plates";
import { SECTION_PRESETS } from "@/lib/sections";
import { NO_FILTER } from "@/lib/catalog/catalog";
import { SectionTitle } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { sound } from "@/lib/sound";

const SOLVED_KEY = "hypocenter.detective.solved";
const SOLVED_EVENT = "hypocenter:detective-solved";

function readSolved(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SOLVED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** Puts the globe into the state a step asks for: whole catalogue, the step's colour, layers and section. */
export function applyView(v: StepView) {
  const s = useStore.getState();
  const p = v.section ? SECTION_PRESETS.find((x) => x.id === v.section) : null;
  s.set({
    span: null,
    head: s.now,
    playing: false,
    selected: null,
    focus: null,
    colorMode: v.colorMode ?? s.colorMode,
    markerStyle: "points",
    layers: { ...s.layers, catalog: true, plates: v.plates ?? s.layers.plates, motion: v.motion ?? s.layers.motion },
    section: p ? { lat: p.lat, lon: p.lon, azimuth: p.azimuth, halfWidthKm: p.halfWidthKm, label: p.label } : null,
  });
  if (v.minDepth !== undefined) s.setFilter({ minDepth: v.minDepth });
  s.flyTo(v.lat, v.lon, v.distance, 1.8);
}

/** List of cases for the left panel. */
export function DetectiveCases() {
  const [open, setOpen] = useState(false);
  const caseId = useStore((s) => s.caseId);
  const [solved, setSolved] = useState<string[]>([]);
  // Refresh the ticks when a case is solved while the list is open.
  useEffect(() => {
    const on = () => setSolved(readSolved());
    window.addEventListener(SOLVED_EVENT, on);
    return () => window.removeEventListener(SOLVED_EVENT, on);
  }, []);
  const start = (k: Case) => {
    const s = useStore.getState();
    sound.select();
    s.set({ caseId: k.id, filter: NO_FILTER, panels: { ...s.panels, right: true } });
  };
  return (
    <div className="border border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) setSolved(readSolved());
          setOpen(!open);
        }}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white hover:bg-white/5"
      >
        <span className="flex items-center gap-2">
          <Search size={14} className="text-cyan" /> Detective cases
        </span>
        <ChevronDown size={14} className={cn("text-silver transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="border-t border-line p-1">
          {CASES.map((k) => (
            <li key={k.id}>
              <button
                type="button"
                onClick={() => start(k)}
                aria-current={caseId === k.id ? "true" : undefined}
                className={cn("flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-white/5", caseId === k.id && "bg-cyan/10")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-white">{k.title}</span>
                  <span className="block text-xs leading-snug text-dim">{k.question}</span>
                </span>
                {solved.includes(k.id) && (
                  <span className="mt-0.5 flex items-center gap-1 text-[11px] text-cyan">
                    <Check size={12} aria-hidden="true" /> Solved
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EvidenceView({ e, id }: { e: Evidence; id: string }) {
  const max = e.bars ? Math.max(1, ...e.bars.items.map((b) => (Number.isFinite(b.value) ? b.value : 0))) : 1;
  return (
    <div id={id} tabIndex={-1} className="well space-y-2 p-3 outline-none focus-visible:ring-1 focus-visible:ring-cyan/60">
      <dl className="space-y-1.5">
        {e.facts.map((f) => (
          <div key={f.label} className="grid grid-cols-[1fr_auto] gap-3 text-xs">
            <dt className="text-silver">{f.label}</dt>
            <dd className="num text-right text-white">{f.value}</dd>
          </div>
        ))}
      </dl>
      {e.bars && (
        <figure className="pt-1">
          <figcaption className="mb-1.5 text-[11px] text-dim">{e.bars.title}</figcaption>
          <ul className="space-y-1">
            {e.bars.items.map((b) => (
              <li key={b.label} className="grid grid-cols-[3rem_1fr_3.5rem] items-center gap-2 text-[11px]">
                <span className="num text-silver">{b.label}</span>
                <span className="h-1.5 bg-white/5" aria-hidden="true">
                  <span className="block h-full bg-[linear-gradient(90deg,#ffc766,#8c73ff)]" style={{ width: `${Number.isFinite(b.value) ? (100 * b.value) / max : 0}%` }} />
                </span>
                <span className="num text-right text-white">{Number.isFinite(b.value) ? `${b.value} ${e.bars!.unit}` : "no data"}</span>
              </li>
            ))}
          </ul>
        </figure>
      )}
    </div>
  );
}

/** The open case: steps with evidence, then a conclusion to choose. Replaces the details panel; keyed by case so it starts fresh. */
export function DetectivePanel() {
  const caseId = useStore((s) => s.caseId);
  const k = CASES.find((c) => c.id === caseId)!;
  const { catalog } = useCatalog();
  const [plates, setPlates] = useState<PlatesData | null>(null);
  const [step, setStep] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Opening a case moves focus to its title, so keyboard and screen-reader users arrive in the case.
  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    let live = true;
    loadPlates().then((p) => live && setPlates(p), () => {});
    return () => {
      live = false;
    };
  }, []);

  const ready = !!catalog?.ready && !!plates;
  const evidence = useMemo(() => {
    if (!ready || !catalog || !plates) return [];
    return k.steps.slice(0, revealed).map((s) => s.evidence(catalog, plates));
  }, [ready, catalog, plates, k, revealed]);

  const investigate = (i: number) => {
    sound.select();
    applyView(k.steps[i].view);
    setStep(i);
    setRevealed((r) => Math.max(r, i + 1));
    // The button that was pressed is replaced by the evidence: move focus there so keyboard and
    // screen-reader users land on what was revealed instead of the top of the page.
    requestAnimationFrame(() => document.getElementById(`${k.id}-evidence-${i}`)?.focus());
  };

  const close = () => {
    const s = useStore.getState();
    s.set({ caseId: null, section: null });
    s.setFilter({ minDepth: NO_FILTER.minDepth });
  };

  const answer = (i: number) => {
    setChoice(i);
    if (k.conclusion.choices[i].correct) {
      sound.select();
      const solved = readSolved();
      if (!solved.includes(k.id)) localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved, k.id]));
      window.dispatchEvent(new Event(SOLVED_EVENT));
    }
  };

  const done = revealed >= k.steps.length;
  // A stable shuffle per case, so the right answer is not always first.
  const order = useMemo(() => {
    let h = [...k.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const idx = k.conclusion.choices.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      h = (h * 1103515245 + 12345) >>> 0;
      const j = h % (i + 1);
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }, [k]);
  return (
    <aside aria-label={`Detective case: ${k.title}`} className="panel pointer-events-auto flex max-h-full w-[21rem] flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div>
          <p className="text-[11px] font-medium text-cyan">Detective case</p>
          <h2 ref={heading} tabIndex={-1} className="mt-1 text-base font-medium leading-snug text-white outline-none">
            {k.title}
          </h2>
        </div>
        <button type="button" onClick={close} aria-label="Close the case" className="text-silver hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="space-y-5 overflow-y-auto scroll-thin p-4">
        <p className="text-sm leading-relaxed text-silver">{k.question}</p>
        {!ready && <p className="text-xs text-dim" role="status">The evidence comes from the whole catalogue: waiting for it to finish loading…</p>}
        <ol className="space-y-4">
          {k.steps.map((s, i) => {
            const unlocked = i <= revealed;
            return (
              <li key={s.title} className={cn("space-y-2", !unlocked && "opacity-40")}>
                <SectionTitle>{`Clue ${i + 1}: ${s.title}`}</SectionTitle>
                <p className="text-xs leading-relaxed text-silver">{s.prompt}</p>
                {i < revealed ? (
                  <>
                    {evidence[i] && <EvidenceView e={evidence[i]} id={`${k.id}-evidence-${i}`} />}
                    <button type="button" onClick={() => investigate(i)} aria-current={step === i ? "step" : undefined} className="text-xs text-cyan hover:underline">
                      Show this view again
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!unlocked || !ready}
                    onClick={() => investigate(i)}
                    className="w-full border border-cyan/50 bg-cyan/10 px-3 py-2 text-left text-sm text-white hover:bg-cyan/20 disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-dim"
                  >
                    {s.action}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        {done && (
          <section aria-labelledby="verdict" className="space-y-2 border-t border-line pt-4">
            <h3 id="verdict" className="text-sm font-medium text-white">
              {k.conclusion.question}
            </h3>
            <div role="group" aria-label={k.conclusion.question} className="space-y-1.5">
              {order.map((i) => {
                const c = k.conclusion.choices[i];
                const picked = choice === i;
                const show = choice !== null && (picked || c.correct);
                return (
                  <button
                    key={c.text}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => answer(i)}
                    className={cn(
                      "block w-full border px-3 py-2 text-left text-xs leading-relaxed",
                      show && c.correct ? "border-cyan/70 bg-cyan/10 text-white" : picked ? "border-amber/60 bg-amber/10 text-white" : "border-line text-silver hover:bg-white/5",
                    )}
                  >
                    {c.text}
                    {show && <span className="mt-1 block text-[11px] text-silver">{c.correct ? "Correct. " : "Not quite. "}{c.why}</span>}
                  </button>
                );
              })}
            </div>
            {choice !== null && (
              <p className="pt-2 text-xs leading-relaxed text-silver" aria-live="polite">
                {k.conclusion.explanation}
              </p>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
