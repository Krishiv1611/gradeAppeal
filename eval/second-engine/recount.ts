/** "Who pays", counted again by the second engine. Must never import lib/engine. */
import type { Policy, Student, WhoPays } from "../../lib/contract";
import { order, sameAnswer, survivors } from "./checker";
import { compilePolicy, DEFAULT, type Answer, type Convention } from "./machine";
import { compare, minus, type Q } from "./rational";

export type Recount = Pick<WhoPays, "students" | "changed" | "gain" | "lose" | "nowRefused" | "nowAccepted" | "notCompared"> & {
  /** Exact. null when nobody's marks moved that way. */
  largestGain: Q | null;
  largestLoss: Q | null;
};
export type Effect = "gain" | "lose" | "same" | "unknown";

/** Pass or fail first, then the number. Refused work is below every mark. */
export function effectOf(before: Answer, after: Answer): Effect {
  const o = order(after, before);
  return o === null ? "unknown" : o === 1 ? "gain" : o === -1 ? "lose" : "same";
}

/** One answer for the whole policy. If the readings that fit the examples disagree, the rules do not say. */
export function policyAnswer(p: Policy, how: Convention = DEFAULT): (s: Student) => Answer {
  const compiled = compilePolicy(p, how);
  const alive = survivors(p, compiled).map((i) => compiled[i]);
  const fs = alive.length ? alive : compiled;
  return (s) => {
    const all = fs.map((f) => f(s));
    return all.find((a) => a.kind === "undecided")
      ?? (all.every((a) => all.every((b) => sameAnswer(a, b))) ? (all.find((a) => a.kind === "value" && a.passed !== undefined) ?? all[0]) : { kind: "undecided", why: "The readings disagree." });
  };
}

export function recount(before: Policy, after: Policy, students: Student[], how: Convention = DEFAULT): Recount {
  const f = policyAnswer(before, how);
  const g = policyAnswer(after, how);
  const c: Recount = { students: students.length, changed: 0, gain: 0, lose: 0, nowRefused: 0, nowAccepted: 0, notCompared: 0, largestGain: null, largestLoss: null };
  for (const s of students) {
    const a = f(s);
    const b = g(s);
    const effect = effectOf(a, b);
    if (effect === "unknown") { c.notCompared++; continue; }
    if (effect === "same") continue;
    c.changed++;
    c[effect]++;
    if (b.kind === "not_accepted") c.nowRefused++;
    else if (a.kind === "not_accepted") c.nowAccepted++;
    else if (a.kind === "value" && b.kind === "value") {
      const d = minus(b.value, a.value);
      const size: Q = { p: d.p < 0n ? -d.p : d.p, q: d.q };
      const key = effect === "gain" ? "largestGain" : "largestLoss";
      // Only a move in the same direction as the effect is a gain or loss in marks.
      if (size.p !== 0n && d.p > 0n === (effect === "gain") && (!c[key] || compare(size, c[key]) > 0)) c[key] = size;
    }
  }
  return c;
}

export const COUNTS = ["students", "changed", "gain", "lose", "nowRefused", "nowAccepted", "notCompared"] as const;
