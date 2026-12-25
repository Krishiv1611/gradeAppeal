/** The handbook's own typed rules with its numbers changed. Code only, no AI. */
import type { Cond, Expr, Policy, WhoPays } from "@/lib/contract";
import { whoPays } from "@/lib/engine";
import { format, isRefused, NOT_ACCEPTED, sub } from "@/lib/engine/fraction";
import { Search } from "@/lib/engine/search";
import { compareResults, type Result } from "@/lib/engine/space";

/** Marks 0 to 100, days late 0 to 10. */
export const MARKS = 101;
export const DAYS = 11;
export const NEVER = DAYS;

export type Rules = {
  /** The most that work two or more days late can get after coming to class. */
  most: number;
  /** The percentage of the mark that is kept after skipping. */
  kept: number;
  /** The first day on which late work is refused. NEVER means it always counts. */
  refusedFrom: number;
  /** Refuse it from that day after skipping, too. */
  refuseBoth: boolean;
};

export const SCHOOL: Rules = { most: 50, kept: 70, refusedFrom: 3, refuseBoth: false };

const is = (e: Expr, value: number) => e.op === "const" && e.value === value;

/** Only the numbers above change. Every other line stays the handbook's. */
export function changeRules(policy: Policy, { most, kept, refusedFrom, refuseBoth }: Rules): Policy {
  const late = (op: "gte" | "lt", value: number): Cond => ({ op, a: { op: "ref", id: "days_late" }, b: { op: "const", value } });
  const change = (e: Expr): Expr => {
    if (e.op === "if") {
      const twoDays = e.when.op === "eq" && is(e.when.b, 2);
      const when: Cond = twoDays ? { op: "and", xs: [late("gte", 2), late("lt", refusedFrom)] } : e.when;
      return { ...e, when, then: change(e.then), else: change(e.else) };
    }
    if (e.op === "min") return { ...e, xs: e.xs.map((x) => (is(x, 50) ? { op: "const", value: most } : x)) };
    if (e.op === "mul") {
      const share: Expr = { ...e, xs: e.xs.map((x) => (is(x, 0.7) ? { op: "const", value: kept / 100 } : x)) };
      return refuseBoth ? { op: "if", when: late("lt", refusedFrom), then: share, else: { op: "not_accepted" } } : share;
    }
    return e;
  };
  return { ...policy, readings: policy.readings.map((r) => ({ ...r, result: change(r.result) })) };
}

/** Same work, same day. One came to class, one skipped. */
export type Pair = { came: string; skipped: string; verdict: string };
/** On this day, skipping gets more for every mark from `from` to `to`. */
export type Run = { day: number; from: number; to: number };

export type Regraded = {
  /** Pairs in which skipping gets more, of MARKS x DAYS. */
  unfair: number;
  runs: Run[];
  /** Every student, against the school's own rules. */
  pays: WhoPays;
  pair: (mark: number, day: number) => Pair;
};

/** The policy's fields must be work_mark, days_late and status, in that order. loadPlayground checks. */
export function regrade(school: Policy, rules: Rules): Regraded {
  const policy = changeRules(school, rules);
  const { runners, space } = new Search(policy, policy.readings);
  const at = (mark: number, day: number, status: number) => runners[0].at([mark, day, status]);

  const runs: Run[] = [];
  for (let day = 0; day < DAYS; day++) {
    for (let mark = 0; mark < MARKS; mark++) {
      if (compareResults(at(mark, day, 1), at(mark, day, 0)) <= 0) continue;
      const last = runs.at(-1);
      if (last?.day === day && last.to === mark - 1) last.to = mark;
      else runs.push({ day, from: mark, to: mark });
    }
  }
  return {
    unfair: runs.reduce((n, { from, to }) => n + to - from + 1, 0),
    runs,
    pays: whoPays(school, policy, { students: space.total }),
    pair: (mark, day) => describe(at(mark, day, 0), at(mark, day, 1)),
  };
}

function describe(came: Result, skipped: Result): Pair {
  const text = ({ value }: Result) => (isRefused(value) ? NOT_ACCEPTED : format(value));
  const [a, b] = [came.value, skipped.value];
  const better = compareResults(skipped, came);
  const verdict =
    isRefused(a) && isRefused(b) ? "Both are refused."
    : isRefused(a) ? "Skipping gets a mark. Coming to class gets none."
    : isRefused(b) ? "Coming to class gets a mark. Skipping gets none."
    : better > 0 ? `Skipping gets ${format(sub(b, a))} more.`
    : better < 0 ? `Coming to class gets ${format(sub(a, b))} more.`
    : "Both get the same.";
  return { came: text(came), skipped: text(skipped), verdict };
}
