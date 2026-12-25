import { expect, test } from "vitest";
import { evaluateReading } from "@/lib/engine";
import { loadPlayground } from "./data";
import { changeRules, NEVER, regrade, SCHOOL } from "./rules";

const policy = loadPlayground()!;
const marks = (rules = SCHOOL) => {
  const changed = changeRules(policy, rules);
  return ["came_to_class", "unexcused", "suspended"].map((status) => {
    const o = evaluateReading(changed, changed.readings[0], { work_mark: 100, days_late: 2, status });
    return o.kind === "undecided" ? o.why : o.text;
  });
};

test("the school's own numbers give the marks on the home page, and change nobody", () => {
  expect(marks()).toEqual(["50", "70", "100"]);
  const { unfair, runs, pays, pair } = regrade(policy, SCHOOL);
  // Two days late: work worth 72 or more. From the third day: every mark.
  expect(runs[0]).toEqual({ day: 2, from: 72, to: 100 });
  expect(unfair).toBe(29 + 8 * 101);
  expect(pays).toMatchObject({ students: 3333, changed: 0 });
  expect(pair(100, 2)).toEqual({ came: "50", skipped: "70", verdict: "Skipping gets 20 more." });
  expect(pair(100, 3)).toEqual({ came: "Not accepted", skipped: "70", verdict: "Skipping gets a mark. Coming to class gets none." });
});

test("raising those who came, or lowering those who skipped, closes every gap", () => {
  const raised = regrade(policy, { ...SCHOOL, most: 70, refusedFrom: NEVER });
  expect(raised.unfair).toBe(0);
  expect(raised.pays.lose).toBe(0);
  const lowered = regrade(policy, { ...SCHOOL, kept: 50, refuseBoth: true });
  expect(lowered.unfair).toBe(0);
  expect(lowered.pays.gain).toBe(0);
  expect(marks({ ...SCHOOL, kept: 50 })).toEqual(["50", "50", "100"]);
});
