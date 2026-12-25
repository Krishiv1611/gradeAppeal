import { describe, expect, it } from "vitest";
import { appearsIn, compareAnswers } from "./compare-answers";

describe("compareAnswers (school's answer, computed answer)", () => {
  it.each([
    ["82%", "82", "same"], ["82", "82.0%", "same"], ["3.4", "3.43", "same"], ["3.43", "3.4", "unsure"],
    ["3.4", "3.46", "different"], ["86.67%", "86.6666667", "same"], ["87", "86.5", "same"], ["87", "86.4", "different"],
    ["41/50", "41/50", "same"], ["41/50", "41", "same"], ["41/50", "82%", "same"], ["41/50", "81%", "different"],
    ["41/50", "42/50", "different"], ["41/50", "41/60", "unsure"], ["82%", "41/50", "same"],
    ["A", "A", "same"], ["A", "A-", "different"], ["B+", "a B+", "same"], ["B", "Final grade: B", "same"],
    ["A", "a", "unsure"], ["A", "95", "unsure"], ["95", "A", "unsure"], ["8", "80", "different"],
    ["70", "70 or 75", "unsure"], ["70", "100 - 30 = 70", "unsure"], ["GPA of 3.25", "3.25", "same"],
    ["pass", "Pass", "same"], ["pass", "fail", "unsure"],
  ])("%s against %s: %s", (a, b, verdict) => expect(compareAnswers(a, b)).toBe(verdict));
});

describe("appearsIn", () => {
  it.each([
    ["Work graded A gets 4 points", "A", true], ["An A- is 3.7", "A", false], ["About", "A", false],
    ["loses 8.5 or 80", "8", false], ["loses 8.", "8", true], ["1,850 points", "850", false], ["scores 85% or more", "85%", true],
  ])("%s / %s: %s", (text, answer, yes) => expect(appearsIn(text, answer)).toBe(yes));
});
