import { describe, expect, it } from "vitest";
import { archiveQuestions, buildRound, FIXED, shuffle, type QuizEvent } from "./quiz";

const ev: QuizEvent[] = [
  { name: "Valdivia", year: 1960, mag: 9.5, time: Date.UTC(1960, 4, 22), lat: -38, lon: -73 },
  { name: "Bhuj", year: 2001, mag: 7.7, time: Date.UTC(2001, 0, 26), lat: 23.4, lon: 70.2 },
  { name: "Tohoku", year: 2011, mag: 9.1, time: Date.UTC(2011, 2, 11), lat: 38.3, lon: 142.4 },
  { name: "Nepal", year: 2015, mag: 7.8, time: Date.UTC(2015, 3, 25), lat: 28.2, lon: 84.7 },
];

describe("quiz", () => {
  it("fixed answers point at a real option", () => {
    for (const q of FIXED) expect(q.answer).toBeLessThan(q.options.length);
  });
  it("shuffle is a deterministic permutation", () => {
    expect(shuffle([1, 2, 3, 4, 5], 9).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(shuffle([1, 2, 3, 4, 5], 9)).toEqual(shuffle([1, 2, 3, 4, 5], 9));
  });
  it("archive questions mark the correct event", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const q of archiveQuestions(ev, seed)) {
        const right = q.options[q.answer];
        const other = q.options[1 - q.answer];
        const find = (o: string) => ev.find((e) => o.startsWith(e.name))!;
        if (q.prompt.includes("stronger")) expect(find(right).mag).toBeGreaterThan(find(other).mag);
        else expect(find(right).time).toBeLessThan(find(other).time);
      }
    }
  });
  it("a round has eight distinct questions", () => {
    const r = buildRound(ev, 3);
    expect(r).toHaveLength(8);
    expect(new Set(r.map((q) => q.id)).size).toBe(8);
  });
});
