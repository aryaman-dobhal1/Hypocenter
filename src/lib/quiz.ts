// Quiz questions for the Learn page. Fixed questions restate facts the page explains (with the same
// sources); generated ones compare real archive events by magnitude or date, from public/data/archive.json.

export type Question = {
  id: string;
  prompt: string;
  options: string[];
  answer: number;
  explain: string;
  /** For archive questions: where to point the globe after answering. */
  focus?: { lat: number; lon: number; mag: number };
};

export const FIXED: Question[] = [
  {
    id: "energy-step",
    prompt: "An M7 releases roughly how much more energy than an M6?",
    options: ["About 2 times", "About 10 times", "About 32 times", "About 100 times"],
    answer: 2,
    explain: "Energy grows by 10^1.5 ≈ 32 per magnitude unit (log E = 1.5·M + 4.8). The waves on a seismogram are ten times larger, but the energy is 32 times greater.",
  },
  {
    id: "two-steps",
    prompt: "Two whole magnitude steps, say M6 to M8, means about how much more energy?",
    options: ["64 times", "100 times", "1,000 times", "10,000 times"],
    answer: 2,
    explain: "32 × 32 ≈ 1,000. Each step multiplies the energy by about 32.",
  },
  {
    id: "gr",
    prompt: "For every M6 earthquake, about how many M5 earthquakes are there?",
    options: ["About 2", "About 10", "About 100", "About the same number"],
    answer: 1,
    explain: "The Gutenberg–Richter law: each step down in magnitude brings roughly ten times as many earthquakes.",
  },
  {
    id: "deep",
    prompt: "How deep do the deepest earthquakes occur?",
    options: ["About 30 km", "About 100 km", "About 300 km", "About 700 km"],
    answer: 3,
    explain: "Inside sinking slabs of ocean plate, earthquakes continue to about 700 km. Elsewhere, rock below the crust is usually too hot to break.",
  },
  {
    id: "m9",
    prompt: "Every M9 earthquake on record happened at which kind of plate boundary?",
    options: ["Transform fault", "Mid-ocean ridge", "Subduction zone", "Continental rift"],
    answer: 2,
    explain: "All of them were subduction megathrust ruptures, where one plate slides beneath another along a fault hundreds of kilometres long.",
  },
  {
    id: "intensity",
    prompt: "What does the Modified Mercalli scale measure?",
    options: ["The energy at the source", "Shaking at a particular place", "Fault length", "Aftershock rate"],
    answer: 1,
    explain: "Intensity describes shaking and its effects at a location. One earthquake has one magnitude but many intensities.",
  },
  {
    id: "omori",
    prompt: "Ten days after a mainshock, aftershocks arrive at roughly what rate compared with day one?",
    options: ["The same", "Half", "A tenth", "A hundredth"],
    answer: 2,
    explain: "The Omori–Utsu law: the rate falls roughly as 1/time, so ten times later means about a tenth of the rate.",
  },
  {
    id: "bath",
    prompt: "The largest aftershock is typically how much smaller than the mainshock?",
    options: ["About 0.2 units", "About 1.2 units", "About 3 units", "It is usually larger"],
    answer: 1,
    explain: "Båth’s law. Tōhoku 2011 (M9.1) fits it: its largest aftershock was an M7.9.",
  },
  {
    id: "predict",
    prompt: "Can seismologists predict the date, place and size of a major earthquake?",
    options: ["Yes, days in advance", "Yes, hours in advance", "No, only long-term probabilities", "Only for M9 earthquakes"],
    answer: 2,
    explain: "No one has predicted a major earthquake. Forecasts give probabilities over years; early warning gives seconds once shaking has begun.",
  },
  {
    id: "coast",
    prompt: "You are on a coast and feel a long, strong earthquake. What should you do?",
    options: ["Wait for an official warning", "Go to the beach to watch", "Move to high ground at once", "Stay in your car"],
    answer: 2,
    explain: "The first tsunami wave can arrive within minutes. Natural warnings, strong or long shaking or the sea drawing back, are reason enough to move.",
  },
  {
    id: "hypocentre",
    prompt: "What is the hypocentre?",
    options: ["The point on the surface above the rupture", "The point underground where the rupture starts", "The strongest aftershock", "The nearest seismometer"],
    answer: 1,
    explain: "The hypocentre is where the rupture begins at depth; the epicentre is the point on the surface directly above it.",
  },
];

export type QuizEvent = { name: string; year: number; mag: number; time: number; lat: number; lon: number };

/** Deterministic shuffle from a seed, so a round can be replayed in tests. */
export function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs];
  let s = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "Which was stronger?" and "Which came first?" from pairs of archive events. Pairs too close to call are skipped. */
export function archiveQuestions(events: QuizEvent[], seed: number, count = 3): Question[] {
  const out: Question[] = [];
  const pool = shuffle(events, seed);
  for (let i = 0; i + 1 < pool.length && out.length < count; i += 2) {
    const [a, b] = [pool[i], pool[i + 1]];
    const label = (e: QuizEvent) => `${e.name} (${e.year})`;
    if (out.length % 2 === 0 && Math.abs(a.mag - b.mag) >= 0.3) {
      const big = a.mag > b.mag ? a : b;
      const small = big === a ? b : a;
      out.push({
        id: `mag-${a.name}-${b.name}`,
        prompt: "Which was the stronger earthquake?",
        options: [label(a), label(b)],
        answer: big === a ? 0 : 1,
        explain: `${big.name} was M${big.mag.toFixed(1)}; ${small.name} was M${small.mag.toFixed(1)}. That is about ${Math.round(10 ** (1.5 * (big.mag - small.mag)))} times the energy.`,
        focus: { lat: big.lat, lon: big.lon, mag: big.mag },
      });
    } else if (a.year !== b.year) {
      const first = a.time < b.time ? a : b;
      out.push({
        id: `date-${a.name}-${b.name}`,
        prompt: "Which happened first?",
        options: [`${a.name}, M${a.mag.toFixed(1)}`, `${b.name}, M${b.mag.toFixed(1)}`],
        answer: first === a ? 0 : 1,
        explain: `${first.name} struck in ${first.year}; ${(first === a ? b : a).name} in ${(first === a ? b : a).year}.`,
        focus: { lat: first.lat, lon: first.lon, mag: first.mag },
      });
    }
  }
  return out;
}

/** A round: fixed questions mixed with archive ones, options of fixed questions in their written order. */
export function buildRound(events: QuizEvent[], seed: number, size = 8): Question[] {
  const fromArchive = archiveQuestions(events, seed, 3);
  const fixed = shuffle(FIXED, seed + 1).slice(0, size - fromArchive.length);
  return shuffle([...fixed, ...fromArchive], seed + 2);
}
