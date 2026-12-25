/** "One more day": the two sides of a finding, before and after a fix, on every day. */
import { evaluateReading } from "@/lib/engine";
import type { Finding, Outcome, Policy, Side, Student } from "@/lib/contract";

export type DayResult = { from: number; to: number; sides: { label: string; before: string; after: string }[] };
export type Days = {
  /** The day the finding is about, where the walk starts. */
  start: number;
  /** In order. Days next to each other with the same results are one entry. */
  days: DayResult[];
  /** The gap the finding is about is gone on every one of these days. Never assumed: worked out. */
  closed: boolean;
};

const text = (outcome: Outcome) => (outcome.kind === "undecided" ? "The rules don't say" : outcome.text);

/** Which of two results is better: 1, 0 or -1. Null when the rules don't say. */
function compare(a: Outcome, b: Outcome): number | null {
  if (a.kind === "undecided" || b.kind === "undecided") return null;
  if (a.kind === "not_accepted" || b.kind === "not_accepted") {
    return Number(a.kind !== "not_accepted") - Number(b.kind !== "not_accepted");
  }
  const left = a.value.n * b.value.d;
  const right = b.value.n * a.value.d;
  return left > right ? 1 : left < right ? -1 : 0;
}

/**
 * Null when there is nothing to walk along: no count of days in the rules, or
 * the two students already differ in how late they are.
 */
export function everyDay(before: Policy, after: Policy, finding: Finding): Days | null {
  const field = before.fields.find((f) => f.kind === "number" && f.unit === "days" && f.id === "days_late");
  const pair = finding.sides.slice(0, 2);
  const [first, second] = pair.map((side) => side.student);
  if (field?.kind !== "number" || !first || !second) return null;
  const start = first[field.id];
  if (typeof start !== "number" || second[field.id] !== start) return null;

  const at = (policy: Policy, student: Student, day: number) =>
    evaluateReading(policy, policy.readings[0], { ...student, [field.id]: day });

  // The direction of the problem: who was ahead who shouldn't have been.
  const wrong = compare(at(before, second, start), at(before, first, start));
  if (!wrong) return null;

  const days: DayResult[] = [];
  let closed = true;
  for (let day = field.min; day <= field.max; day += field.step) {
    const result = compare(at(after, second, day), at(after, first, day));
    if (result === null || result === wrong) closed = false;
    const sides = finding.sides
      .filter((side): side is Side & { student: Student } => side.student !== undefined)
      .map((side) => ({
        label: side.label,
        before: text(at(before, side.student, day)),
        after: text(at(after, side.student, day)),
      }));
    const last = days.at(-1);
    // The finding's own day always stands alone: it is what the finding showed.
    const same = last && last.to !== start && day !== start && JSON.stringify(last.sides) === JSON.stringify(sides);
    if (same) last.to = day;
    else days.push({ from: day, to: day, sides });
  }
  return { start, days, closed };
}
