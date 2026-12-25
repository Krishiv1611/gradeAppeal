/**
 * After a rewrite: is the problem gone for everyone, and did the chosen fix keep its promise?
 *
 *  lower  The students on the other side of the finding keep exactly what they had.
 *  raise  Nobody at all loses marks.
 *  SPLIT  Everyone gets what the reading the teacher chose already gave them.
 *
 * Other changes are allowed for lower and raise. whoPays counts them.
 */
import type { Choice, Finding, Policy, Reading, Side, Wish } from "../contract";
import type { Point } from "./evaluate";
import { cmp } from "./fraction";
import { matchFields } from "./match";
import { DEFAULT_MAX_STUDENTS, SAMPLE_BUDGET, Search, betterStep, makeSides, surviving } from "./search";
import { Runner, compareResults, decided, idsIn, numbersIn, sameResult, toPoint, toStudent, walk, type Result } from "./space";
import { describe, matches, printed } from "./words";

type Answer = { ok: true; sides: Side[] } | { ok: false; reason: string };
/** Returns a reason when this student shows that the repair is not good enough. */
type Check = (x: Point) => string | null;
const no = (reason: string): Answer => ({ ok: false, reason });

export const readingsOf = (p: Policy): Reading[] => {
  const kept = surviving(p);
  return kept.length ? kept : p.readings;
};

/** Fewer marks, or a pass that became a fail. */
export const losesMarks = (was: Result, is: Result) =>
  decided(was) && decided(is) && (cmp(is.value, was.value) < 0 || (was.pass === 1 && is.pass === 2));

export function compareRepair(before: Policy, after: Policy, finding: Finding, choice: Choice, wish?: Wish): Answer {
  if (choice.wanted === null) return no("This was marked as intended, so there is nothing to change.");
  if (finding.type === "CONTRADICTION" || finding.type === "OMISSION") {
    return no("A problem with the policy's own example has to be re-checked by asking the rules again, not by this comparison.");
  }
  if (finding.type === "SPLIT") return compare(before, after, finding, choice, null);
  if (wish) return compare(before, after, finding, choice, wish.id);
  // Nobody said who should pay, so either promise is enough.
  const lower = compare(before, after, finding, choice, "lower");
  return lower.ok ? lower : compare(before, after, finding, choice, "raise");
}

function compare(before: Policy, after: Policy, finding: Finding, choice: Choice, promise: Wish["id"] | null): Answer {
  const students = finding.sides.map((s) => s.student);
  if (students.some((s) => !s)) return no("This finding does not say which student to re-check.");

  const oldReadings = readingsOf(before);
  const newReadings = readingsOf(after);
  const s = new Search(before, oldReadings);
  const { space, runners: olds } = s;
  const used = idsIn(oldReadings);
  const match = matchFields(space, before, after, used, idsIn(after.readings));
  if (typeof match === "string") return no(match);
  const hadPassMark = oldReadings.some((r) => r.passed);
  if (hadPassMark && !after.readings.every((r) => r.passed)) {
    return no("The re-check of the new wording did not find the pass mark, so the two versions can't be compared.");
  }
  // If the old rules never spoke of passing, there is nothing to compare it with.
  const newRunner = (r: Reading) => new Runner(space, hadPassMark ? r : { ...r, passed: undefined }, match.bindings);
  const news = newReadings.map(newRunner);
  const everyone = space.total <= DEFAULT_MAX_STUDENTS;

  const points = students.map((q) => toPoint(space, q!));
  if (points.some((p) => !p)) return no("The student in this finding does not fit the rules' own ranges.");
  const [first, second] = points as Point[];

  const say = (r: Result) => (decided(r) ? printed([r])[0] : "no answer");
  const text = (a: Result, b: Result) => (decided(a) && decided(b) ? printed([a, b]) : [say(a), say(b)]);
  const who = (x: Point, skip?: string) => describe(before.fields, used, toStudent(space, x), skip);
  const moved = (why: string, x: Point, was: Result, is: Result) => {
    const [a, b] = text(was, is);
    return `${why} ${who(x)} The result went from ${a} to ${b}.`;
  };
  const lost = (x: Point) => `With the new wording, the rules no longer give this student a result. ${who(x)}`;
  const among = (r: Result, allowed: Result[]) => allowed.some((a) => sameResult(a, r));
  const at = (rs: Runner[], x: Point) => rs.map((r) => r.at(x));

  /** Nobody who had a result may be left without one, and for raise nobody may lose. */
  const checkEveryone: Check = (x) => {
    const was = at(olds, x);
    for (const r of at(news, x)) {
      if (!decided(r)) {
        if (was.every(decided)) return lost(x);
      } else if (promise === "raise" && was.every((o) => losesMarks(o, r))) {
        return moved("The new wording takes marks away from a student, but nobody was meant to lose any.", x, was[0], r);
      }
    }
    return null;
  };
  const unchanged = (x: Point): string | null => {
    const was = at(olds, x);
    for (const r of at(news, x)) {
      if (!among(r, was)) return decided(r) ? moved("The new wording also changes a student it was meant to leave alone.", x, was[0], r) : lost(x);
    }
    return null;
  };

  function splitCheck(): Check | string {
    const { target } = choice;
    if (!target) return "This choice does not say which result was meant.";
    const chosen = olds.filter((r) => matches(r.at(first), target));
    if (!chosen.length) return `None of the old readings gives ${target} for this student, so the change can't be checked.`;
    for (const r of after.readings) {
      const got = newRunner(r).at(first);
      if (!matches(got, target)) return `The new wording can still be read to give this student ${say(got)}, not ${target}.`;
    }
    return (x) => {
      const allowed = at(chosen, x);
      for (const r of at(news, x)) {
        if (!among(r, allowed)) return decided(r) ? moved("The new wording also changes another student.", x, allowed[0], r) : lost(x);
      }
      return null;
    };
  }

  function conductCheck(axis: number): Check {
    const more = first[axis];
    const less = second[axis];
    const { field } = space.axes[axis];
    const label = (i: number) => (field.kind === "status" ? field.values[i].label : "");
    return (x0) => {
      const good = x0.slice();
      good[axis] = more;
      const bad = x0.slice();
      bad[axis] = less;
      for (const r of news) {
        const g = r.at(good);
        const b = r.at(bad);
        if (decided(g) && decided(b) && compareResults(b, g) > 0) {
          const [tg, tb] = text(g, b);
          return `"${label(less)}" still gets a better result than "${label(more)}": ${tb} against ${tg}. ${who(bad, field.id)}`;
        }
      }
      return (promise === "lower" ? unchanged(good) : null) ?? checkEveryone(good) ?? checkEveryone(bad) ?? checkEveryone(x0);
    };
  }

  function dropCheck(axis: number): Check | string {
    // sides[0] is the student before improving.
    if (first[axis] + betterStep(space.axes[axis].field) !== second[axis]) return "The two students in this finding are not one step apart.";
    const reading = olds.findIndex((_, i) => s.clash({ type: "DROP", at: axis, reading: i }, first));
    if (reading < 0) return "The old rules do not show this problem, so the change can't be checked.";
    const cause = s.dropCause({ type: "DROP", at: axis, reading }, first);
    const axes = space.axes.flatMap((a, i) => (betterStep(a.field) ? [i] : []));
    const causesAt = (x: Point, g: number) =>
      olds.flatMap((_, r) => {
        const p = { type: "DROP" as const, at: g, reading: r };
        return s.clash(p, x) ? [{ r, cause: s.dropCause(p, x), found: s.dropSwitch(p, x) }] : [];
      });

    // Which rules cause this problem anywhere, and which way they go for the students who get too little.
    const faulty = new Map<string, { r: number; rule: number; way: number }>();
    const collect = (x: Point) => {
      for (const g of axes) {
        for (const c of causesAt(x, g)) {
          if (c.cause === cause && c.found) faulty.set(`${c.r}|${c.found.rule}|${c.found.way}`, { r: c.r, ...c.found });
        }
      }
    };
    if (promise === "lower") {
      collect(first);
      walk(space, s.numbers, s.start, { seed: 1, everyone }, (x) => {
        collect(x);
        return everyone || olds[0].size < SAMPLE_BUDGET;
      });
    }
    /** Gets too little because of this problem, and never too much. */
    const otherSide = (x: Point): boolean => {
      if (axes.some((g) => causesAt(x, g).some((c) => c.cause === cause))) return false;
      if ([...faulty.values()].some((f) => olds[f.r].traceAt(x)[f.rule] === f.way)) return true;
      return axes.some((g) => {
        const y = x.slice();
        y[g] -= betterStep(space.axes[g].field);
        return y[g] >= 0 && y[g] < space.axes[g].size && causesAt(y, g).some((c) => c.cause === cause);
      });
    };

    return (x) => {
      for (const g of axes) {
        const { field, size } = space.axes[g];
        const y = x.slice();
        y[g] += betterStep(field);
        if (y[g] < 0 || y[g] >= size) continue;
        for (const r of news) {
          const worse = r.at(x);
          const better = r.at(y);
          if (!decided(worse) || !decided(better) || compareResults(worse, better) <= 0) continue;
          const causes = causesAt(x, g);
          if (causes.some((c) => c.cause !== cause)) continue; // a different problem, reported on its own
          const [a, b] = text(worse, better);
          return `${causes.length ? `Improving "${field.label}" still lowers` : `The new wording creates a new problem: improving "${field.label}" now lowers`} the result, from ${a} to ${b}. ${who(x)}`;
        }
      }
      if (promise === "lower" && at(news, x).some((r) => !among(r, at(olds, x))) && otherSide(x)) return unchanged(x);
      return checkEveryone(x);
    };
  }

  const axis = first.findIndex((v, i) => v !== second[i]);
  if (finding.type !== "SPLIT" && axis < 0) return no("The two students in this finding are the same.");
  const check = finding.type === "SPLIT" ? splitCheck() : finding.type === "CONDUCT" ? conductCheck(axis) : dropCheck(axis);
  if (typeof check === "string") return no(check);

  // The finding's own students and those one value away come first, so that a reason names an ordinary student.
  // Then the same search as before, near the numbers of both versions.
  for (const from of points as Point[]) {
    const found = check(from);
    if (found) return no(found);
    for (let i = 0; i < from.length; i++) {
      for (const v of s.byOrdinariness(i)) {
        const x = from.slice();
        x[i] = v;
        const near = check(x);
        if (near) return no(near);
      }
    }
  }
  let reason: string | null = null;
  walk(space, [...new Set([...s.numbers, ...numbersIn(newReadings)])], s.start, { seed: 1, everyone }, (x) => {
    reason = check(x);
    return reason === null && (everyone || news[0].size < SAMPLE_BUDGET);
  });
  if (reason) return no(reason);

  const { sides } = makeSides(
    after,
    finding.sides.map((side, i) => ({
      label: side.label,
      reading: newReadings[finding.type === "SPLIT" ? Math.min(i, newReadings.length - 1) : 0],
      student: match.toAfter(side.student!),
      shownAs: side.student!,
    })),
  );
  return { ok: true, sides };
}
