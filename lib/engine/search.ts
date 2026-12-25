import { MAX_FINDINGS, type Choice, type Field, type Finding, type Policy, type Reading, type SearchResult, type Side, type Span, type Student, type Wish } from "../contract";
import { explain, uniqueSpans, type Point } from "./evaluate";
import { cmp, isRefused, toNumber, NOT_ACCEPTED, type Undecided } from "./fraction";
import {
  Runner, compareResults, decided, identityBindings, idsIn, makeSpace, numbersIn, toStudent, walk,
  type Result, type Space,
} from "./space";
import { amount, bandOf, blame, capital, describe, firstName, hash, isDaysLate, isWorkMark, lower, matches, ordinal, passDiffers, person, phrase, printed } from "./words";

/** Up to this many, every student is tried. */
export const DEFAULT_MAX_STUDENTS = 80_000;
/** Otherwise at most this many are, which keeps a seven-field policy well under a second. */
export const SAMPLE_BUDGET = 50_000;
const KEEP_PER_CAUSE = 6;

export type StatusField = Extract<Field, { kind: "status" }>;
export type NumberField = Extract<Field, { kind: "number" }>;

/** Readings that agree with the policy's own examples. */
export function surviving(policy: Policy): Reading[] {
  return policy.readings.filter((reading) =>
    policy.examples.every((ex) => {
      const r = explain(policy.fields, reading, ex.student);
      if (r.value.d === 0) return true; // a gap is not a disagreement
      const pass: Result["pass"] = r.passed === undefined ? 0 : r.passed ? 1 : 2;
      const expected = String(ex.expected).trim();
      const letter = policy.scale?.find((b) => b.letter.toLowerCase() === expected.toLowerCase());
      if (letter) return bandOf({ value: r.value, pass }, policy.scale)?.letter === letter.letter;
      if (/^not accepted$/i.test(expected)) return isRefused(r.value);
      const aboutPassing = /^(pass|fail)$/i.test(expected);
      if (!aboutPassing && !/^-?\d+(\.\d+)?\s*%?$/.test(expected)) return true; // not something a number can contradict
      if (aboutPassing && pass === 0) return true;
      return matches({ value: r.value, pass }, expected);
    }),
  );
}

/** How a step towards "better" moves the position on this field's axis. */
export const betterStep = (f: Field): 1 | -1 | 0 =>
  f.kind === "status" || f.better === "none" ? 0 : f.better === "up" ? 1 : -1;

/* ------------------------------------------------------------------ */
/* What a problem is                                                   */
/* ------------------------------------------------------------------ */

type Conduct = { type: "CONDUCT"; at: number; more: number; less: number; reading: number };
type Drop = { type: "DROP"; at: number; reading: number };
type Split = { type: "SPLIT"; readings: [number, number] };
type Problem = Conduct | Drop | Split;

/** Two results: the one that should be at least as good comes first. */
type Clash = { good: Result; bad: Result; gap: number; flip: boolean };

const withValue = (x: Point, at: number, i: number): Point => {
  const y = x.slice();
  y[at] = i;
  return y;
};

function clashOf(good: Result, bad: Result): Clash {
  return { good, bad, gap: Math.abs(toNumber(good.value) - toNumber(bad.value)), flip: passDiffers([good, bad]) };
}

export class Search {
  readonly space: Space;
  readonly start: Point;
  readonly runners: Runner[];
  readonly numbers: number[];

  constructor(readonly policy: Policy, readonly readings: Reading[], onGap: (g: Undecided) => void = () => {}) {
    this.space = makeSpace(policy.fields);
    const bindings = identityBindings(this.space);
    this.runners = readings.map((r) => new Runner(this.space, r, bindings, onGap));
    this.numbers = numbersIn(readings);
    this.start = this.space.axes.map((_, i) => this.byOrdinariness(i)[0]);
  }

  /** The clash at this student, or null when there is none. x is left as it was. */
  clash(p: Problem, x: Point): Clash | null {
    if (p.type === "SPLIT") {
      const a = this.runners[p.readings[0]].at(x);
      const b = this.runners[p.readings[1]].at(x);
      return decided(a) && decided(b) && !sameOutcome(a, b) ? clashOf(a, b) : null;
    }
    const run = this.runners[p.reading];
    const was = x[p.at];
    let good: Result;
    let bad: Result;
    if (p.type === "CONDUCT") {
      x[p.at] = p.more;
      good = run.at(x);
      x[p.at] = p.less;
      bad = run.at(x);
    } else {
      const to = was + betterStep(this.space.axes[p.at].field);
      if (to < 0 || to >= this.space.axes[p.at].size || to === was) return null;
      bad = run.at(x);
      x[p.at] = to;
      good = run.at(x);
    }
    x[p.at] = was;
    return decided(good) && decided(bad) && compareResults(bad, good) > 0 ? clashOf(good, bad) : null;
  }

  /** The rule that switched when this student improved, or the field itself when none did. */
  dropCause(p: Drop, x: Point): string {
    const found = this.dropSwitch(p, x);
    return found ? `rule:${this.runners[p.reading].compiler.tests[found.rule]}` : `field:${this.space.axes[p.at].field.id}`;
  }

  /** The first `if` that goes another way after improving, and the way it then goes. */
  dropSwitch(p: Drop, x: Point): { rule: number; way: number } | null {
    const run = this.runners[p.reading];
    const { field } = this.space.axes[p.at];
    const a = run.traceAt(x);
    const b = run.traceAt(withValue(x, p.at, x[p.at] + betterStep(field)));
    const i = a.findIndex((v, k) => v !== b[k] && v !== 0 && b[k] !== 0);
    return i >= 0 ? { rule: i, way: b[i] } : null;
  }

  conductPairs(): Omit<Conduct, "reading">[] {
    const out: Omit<Conduct, "reading">[] = [];
    this.space.axes.forEach(({ field }, at) => {
      if (field.kind !== "status") return;
      field.values.forEach((m, more) =>
        field.values.forEach((l, less) => {
          if (m.conduct !== undefined && l.conduct !== undefined && m.conduct < l.conduct) out.push({ type: "CONDUCT", at, more, less });
        }),
      );
    });
    return out;
  }

  /* ---------------- making a student believable ---------------- */

  private readonly costs = new Map<number, number[]>();
  private readonly orders = new Map<number, number[]>();

  /** Lower is more ordinary. */
  costAt(at: number): number[] {
    let c = this.costs.get(at);
    if (c) return c;
    const { field, grid, size } = this.space.axes[at];
    if (field.kind === "status") {
      const ranks = [...new Set(field.values.map((v) => v.conduct ?? 1))].sort((a, b) => a - b);
      c = field.values.map((v, i) => ranks.indexOf(v.conduct ?? 1) + i / 100);
    } else {
      const range = field.max - field.min || 1;
      const usual = isWorkMark(field) ? field.max : field.better === "up" ? field.min + range * 0.8 : field.min;
      const wide = range >= 50;
      c = grid.map((q, i) => {
        const v = toNumber(q);
        const round = !wide ? (Number.isInteger(v) ? 0 : 1) : v % 10 === 0 ? 0 : v % 5 === 0 ? 1 : Number.isInteger(v) ? 2 : 3;
        const extreme = field.better === "up" && !isWorkMark(field) && (i === 0 || i === size - 1) ? 2 : 0;
        return (Math.abs(v - usual) / range) * 10 + round * 1.5 + extreme;
      });
    }
    this.costs.set(at, c);
    return c;
  }

  byOrdinariness(at: number): number[] {
    let o = this.orders.get(at);
    if (!o) {
      const c = this.costAt(at);
      this.orders.set(at, (o = c.map((_, i) => i).sort((a, b) => c[a] - c[b] || a - b)));
    }
    return o;
  }

  /** Move each field to its most ordinary value while the same problem still holds and stays visible. */
  simplify(p: Problem, from: Point, cause: string | null, visible?: number): { x: Point; clash: Clash; cost: number } {
    const x = from.slice();
    const first = this.clash(p, x)!;
    const enough = visible ?? Math.min(first.gap, first.gap >= 10 ? 10 : first.gap / 2);
    const holds = () => {
      const c = this.clash(p, x);
      return c !== null && c.flip === first.flip && c.gap >= enough && (cause === null || this.dropCause(p as Drop, x) === cause);
    };
    for (let pass = 0, changed = true; pass < 4 && changed; pass++) {
      changed = false;
      for (let at = 0; at < x.length; at++) {
        if (p.type === "CONDUCT" && at === p.at) continue;
        const was = x[at];
        for (const i of this.byOrdinariness(at)) {
          x[at] = i;
          if (i === was || holds()) break;
        }
        if (x[at] !== was) changed = true;
      }
    }
    if (p.type === "SPLIT") this.simplifyPairs(x, holds, () => this.clash(p, x)!.gap);
    const cost = x.reduce((n, v, at) => n + (p.type === "CONDUCT" && at === p.at ? 0 : this.costAt(at)[v]), 0);
    return { x, clash: this.clash(p, x)!, cost };
  }

  /** Two readings often differ only through two fields together, so also try changing two at once. */
  private simplifyPairs(x: Point, holds: () => boolean, gap: () => number): void {
    for (let a = 0; a < x.length; a++) {
      for (let b = a + 1; b < x.length; b++) {
        const best = { i: x[a], j: x[b], cost: this.costAt(a)[x[a]] + this.costAt(b)[x[b]], gap: gap() };
        for (const i of this.byOrdinariness(a).slice(0, 24)) {
          for (const j of this.byOrdinariness(b).slice(0, 24)) {
            const cost = this.costAt(a)[i] + this.costAt(b)[j];
            if (cost > best.cost + 1e-9) break;
            x[a] = i;
            x[b] = j;
            if (!holds()) continue;
            const g = gap();
            if (cost < best.cost - 1e-9 || g > best.gap) Object.assign(best, { i, j, cost, gap: g });
          }
        }
        x[a] = best.i;
        x[b] = best.j;
      }
    }
  }
}

/** For two readings. A pass mark that only one of them mentions is not a second result. */
const sameOutcome = (a: Result, b: Result) => cmp(a.value, b.value) === 0 && !passDiffers([a, b]);

/* ------------------------------------------------------------------ */
/* Sides                                                               */
/* ------------------------------------------------------------------ */

/** One side per student and reading, explained by the slower evaluator. */
export function makeSides(
  { fields, scale }: Pick<Policy, "fields" | "scale">,
  rows: { label: string; reading: Reading; student: Student; shownAs?: Student; because?: Span[] }[],
): { sides: Side[]; assumed: string[] } {
  const seen = rows.map((r) => explain(fields, r.reading, r.student));
  const results = seen.map((r): Result => ({ value: r.value, pass: r.passed === undefined ? 0 : r.passed ? 1 : 2 }));
  const texts = printed(results);
  const byPassing = texts.some((t) => t === "Pass" || t === "Fail");
  return {
    sides: rows.map((r, i) => {
      const band = bandOf(results[i], scale);
      const passes = seen[i].passed ?? band?.passes;
      return {
      label: r.label,
      result: texts[i],
      ...(band ? { letter: band.letter } : {}),
      ...(passes === undefined ? {} : { passes }),
      student: r.shownAs ?? r.student,
      spans: r.because?.length ? uniqueSpans(r.because) : uniqueSpans(byPassing ? [...seen[i].spans, ...seen[i].passSpans] : seen[i].spans),
      steps: seen[i].steps,
      };
    }),
    assumed: [...new Set(seen.flatMap((r) => r.assumed))],
  };
}

const INTENDED: Choice = { id: "intended", label: "Yes, that's intended", wanted: null };
const orList = (results: string[]) => {
  const marks = results.filter((r) => r !== NOT_ACCEPTED);
  if (marks.length < results.length) return `get ${marks.join(" or ")} or have the work refused`;
  return `get ${marks.slice(0, -1).join(", ")} or ${marks[marks.length - 1]}`;
};
const KEEP = "Every other student must keep exactly the same result as now.";

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

type Candidate = { problem: Problem; x: Point; clash: Clash };
type Group = { best: Candidate; others: Candidate[] };

export function searchPolicy(
  policy: Policy,
  options: { seed?: number; maxStudents?: number; agreed?: boolean } = {},
): SearchResult {
  const gaps = new Map<string, { why: string; span?: Span }>();
  const onGap = (g: Undecided) => {
    const key = `${g.why}|${g.span?.start ?? ""}|${g.span?.end ?? ""}`;
    if (!gaps.has(key)) gaps.set(key, g.span ? { why: g.why, span: g.span } : { why: g.why });
  };

  const kept = surviving(policy);
  // When no reading matches the policy's own examples, conduct and drops are still worth knowing.
  const readings = kept.length ? kept : policy.readings;
  const s = new Search(policy, readings, onGap);
  const { space, runners } = s;
  const max = Math.max(1, Math.floor(options.maxStudents ?? DEFAULT_MAX_STUDENTS));
  const everyone = space.total <= max;
  const budget = everyone ? Infinity : Math.min(max, SAMPLE_BUDGET);

  const groups = new Map<string, Group>();
  const keep = (key: string, problem: Problem, x: Point, clash: Clash) => {
    const g = groups.get(key);
    if (g && g.others.length >= KEEP_PER_CAUSE && !worse(clash, g.best.clash)) return;
    const c = { problem, x: x.slice(), clash };
    if (!g) groups.set(key, { best: c, others: [] });
    else if (worse(clash, g.best.clash)) {
      if (g.others.length < KEEP_PER_CAUSE) g.others.push(g.best);
      g.best = c;
    } else g.others.push(c);
  };

  const pairs = s.conductPairs();
  const conductAxes = [...new Set(pairs.map((p) => p.at))];
  const firstOf = new Map(conductAxes.map((at) => [at, 0]));
  const drops = space.axes.map((a, at) => ({ at, by: betterStep(a.field) })).filter((d) => d.by !== 0);
  const perStudent = 1 + drops.length + conductAxes.reduce((n, at) => n + space.axes[at].size, 0);

  let low = Infinity;
  let high = -Infinity;
  const exhaustive = walk(space, s.numbers, s.start, { seed: options.seed ?? 1, everyone }, (x) => {
    if (runners[0].size > 0 && runners[0].size + perStudent > budget) return false;
    for (const r of runners) {
      const v = r.at(x);
      if (!decided(v)) continue;
      const n = toNumber(v.value);
      if (n < low) low = n;
      if (n > high) high = n;
    }
    runners.forEach((_, reading) => {
      for (const p of pairs) {
        if (everyone && x[p.at] !== firstOf.get(p.at)) continue; // each group of students once
        const problem: Conduct = { ...p, reading };
        const c = s.clash(problem, x);
        if (c) keep(`CONDUCT|${space.axes[p.at].field.id}|${p.more}|${p.less}`, problem, x, c);
      }
      for (const d of drops) {
        const problem: Drop = { type: "DROP", at: d.at, reading };
        const c = s.clash(problem, x);
        if (c) keep(`DROP|${s.dropCause(problem, x)}`, problem, x, c);
      }
    });
    if (kept.length > 1) {
      for (let i = 0; i < runners.length; i++) {
        for (let j = i + 1; j < runners.length; j++) {
          const problem: Split = { type: "SPLIT", readings: [i, j] };
          const c = s.clash(problem, x);
          if (c) keep(`SPLIT|${readings[i].id}|${readings[j].id}`, problem, x, c);
        }
      }
    }
    return true;
  });
  const tried = runners[0].size;

  /* Turn groups into findings: simplest believable student for each cause. */
  const scale = high > low ? high - low : 1;
  const used = idsIn(readings);
  const harm = (type: Problem["type"], c: Clash, extra = 0) =>
    Math.round(((c.flip ? 100 : 0) + (c.gap / scale) * 100 + (isRefused(c.good.value) ? 20 : 0) + { CONDUCT: 40, SPLIT: 15, DROP: 0 }[type] + extra) * 100) / 100;
  const ready = [...groups].map(([key, g]) => {
    const cause = g.best.problem.type === "DROP" ? key.slice("DROP|".length) : null;
    // A split is a question to the teacher, so the two results must be easy to tell apart.
    const visible = g.best.problem.type === "SPLIT" ? Math.min(5, g.best.clash.gap / 2) : undefined;
    const options_ = [g.best, ...g.others]
      .filter((c) => visible === undefined || (c.clash.gap >= visible && c.clash.flip === g.best.clash.flip))
      .map((c) => ({ key, problem: c.problem, ...s.simplify(c.problem, c.x, cause, visible) }))
      .sort((a, b) => Number(b.clash.flip) - Number(a.clash.flip) || a.cost - b.cost || b.clash.gap - a.clash.gap);
    return options_[0];
  });
  type Ready = (typeof ready)[number];

  const onlyIf = (p: Conduct | Drop, x: Point): string[] =>
    readings.length > 1 && !runners.every((_, reading) => s.clash({ ...p, reading }, x))
      ? [`This happens when the rules are read this way: ${readings[p.reading].label}`]
      : [];
  const notes = kept.length ? [] : ["No reading of these rules matches the policy's own example."];
  const agreed = options.agreed ?? true;
  const findings: Finding[] = [];

  const refuses = JSON.stringify(readings).includes('"op":"not_accepted"');
  const lateAt = space.axes.findIndex(({ field }) => isDaysLate(field) && used.has(field.id));

  /** Two ways to put the order right. Each says who must not pay for it. */
  const conductWishes = (more: string, less: string, x: Point, p: Conduct): Wish[] => {
    const a = person(more);
    const b = person(less);
    const same = lateAt >= 0 ? "the same work on the same day, on any day" : "the same work with everything else the same";
    let further = "";
    if (lateAt >= 0 && x[lateAt] + 1 < space.axes[lateAt].size && s.clash(p, withValue(x, lateAt, x[lateAt] + 1))) {
      further = `, including the ${ordinal(toNumber(space.axes[lateAt].grid[x[lateAt] + 1]))} day and later`;
    }
    const refused = refuses ? ` If the work would be refused from ${a.the}, it is refused from ${b.the} too.` : "";
    return [
      { id: "lower", label: `Lower ${b.short}`,
        wanted: `A student ${b.who} must never get more than a student ${a.who} and handed in ${same}.${refused} Do not change anything for ${a.all}.`.replace(/(with an [a-z]+ absence|marked "[^"]*") and handed in/, "$1 who handed in") },
      { id: "raise", label: `Raise ${a.short}`,
        wanted: `A student ${a.who} must never get less than a student ${b.who} would get for ${same}${further}. Do not lower anyone.` },
    ];
  };

  const dropWishes = (field: NumberField, from: number, to: number, thing: string): Wish[] => {
    const at = (v: number) =>
      isWorkMark(field) ? `whose work earned ${v}`
      : isDaysLate(field) ? (v === 0 ? "who was on time" : `who was ${amount(field, v)} late`)
      : `with ${lower(field.label)} at ${amount(field, v)}`;
    const rule = `${capital(thing)} must never lower the result when everything else is the same.`;
    return [
      { id: "lower", label: `Lower the student ${at(from)}`,
        wanted: `${rule} Fix it by lowering students like the one ${at(from)}, who now get more than they should. Do not change anything for students like the one ${at(to)}.` },
      { id: "raise", label: `Raise the student ${at(to)}`,
        wanted: `${rule} Fix it by raising students like the one ${at(to)}, who now get less than they should. Do not lower anyone.` },
    ];
  };

  /* Conduct: one finding per situation. Pairs already visible in it are the same story. */
  const conductReady = ready
    .filter((r): r is Ready & { problem: Conduct } => r.problem.type === "CONDUCT")
    .map((r) => {
      const field = space.axes[r.problem.at].field as StatusField;
      const less = field.values[r.problem.less];
      return { ...r, field, blame: blame(less.label, less.id), moreConduct: field.values[r.problem.more].conduct ?? 0 };
    })
    .sort((a, b) => b.blame - a.blame || a.moreConduct - b.moreConduct || b.clash.gap - a.clash.gap);
  const told: (typeof conductReady)[number][] = [];
  for (const r of conductReady) {
    const covered = told.some((t) => t.problem.at === r.problem.at && s.clash({ ...r.problem, reading: t.problem.reading }, t.x));
    if (!covered) told.push(r);
  }
  for (const r of told) {
    const { problem: p, x, field } = r;
    const run = runners[p.reading];
    const more = field.values[p.more];
    const less = field.values[p.less];
    const base = run.at(withValue(x, p.at, p.more));
    const lessResult = run.at(withValue(x, p.at, p.less));
    // A third row helps when another situation also beats the responsible student, by a different result.
    const third = field.values
      .map((v, i) => ({ v, i, q: run.at(withValue(x, p.at, i)) }))
      .filter(({ v, i, q }) =>
        i !== p.more && i !== p.less && decided(q) && v.conduct !== undefined && v.conduct > (more.conduct ?? 0) &&
        compareResults(q, base) > 0 && compareResults(q, lessResult) !== 0 &&
        passDiffers([base, lessResult, q]) === r.clash.flip)
      .sort((a, b) =>
        Number(b.v.conduct! >= less.conduct!) - Number(a.v.conduct! >= less.conduct!) ||
        Number(blame(b.v.label, b.v.id) > 0) - Number(blame(a.v.label, a.v.id) > 0) ||
        compareResults(b.q, a.q))[0];
    const rows = [p.more, p.less, ...(third ? [third.i] : [])];
    const { sides, assumed } = makeSides(
      policy,
      rows.map((i) => ({ label: field.values[i].label, reading: readings[p.reading], student: toStudent(space, withValue(x, p.at, i)) })),
    );
    const a = phrase(more.label);
    const b = phrase(less.label);
    const [ga, gb] = printed([base, lessResult]);
    findings.push({
      id: `conduct-${hash(`CONDUCT|${field.id}|${more.id}|${less.id}`)}`,
      type: "CONDUCT",
      headline: `${capital(b.text)} beats ${a.text}. With everything else the same, ${ga === "Fail" ? "it passes instead of failing" : isRefused(base.value) ? `it gets ${gb} and ${a.text} means the work is refused` : `it gets ${gb} instead of ${ga}`}.`,
      situation: `${describe(policy.fields, used, sides[0].student!, field.id)} Only this differs: ${lower(field.label)}.`,
      sides,
      question: `Should ${b.text} ever beat ${a.text}?`,
      choices: [
        {
          id: "no", label: "No",
          wanted: `A student marked "${less.label}" must never get a better result than a student marked "${more.label}" when everything else is the same. ${KEEP}`,
          wishes: conductWishes(more.label, less.label, x, p),
        },
        INTENDED,
      ],
      assumptions: [...notes, ...onlyIf(p, x), ...assumed],
      harm: harm("CONDUCT", r.clash, r.blame === 0 ? -40 : 0),
      agreed,
    });
  }

  for (const r of ready) {
    if (r.problem.type !== "DROP") continue;
    const p = r.problem;
    const field = space.axes[p.at].field as NumberField;
    const before = toStudent(space, r.x);
    const after = toStudent(space, withValue(r.x, p.at, r.x[p.at] + betterStep(field)));
    const from = Number(before[field.id]);
    const to = Number(after[field.id]);
    const name = lower(field.label);
    const side = (v: number) => (isWorkMark(field) ? `Work earns ${v}` : `${capital(field.label)}: ${amount(field, v)}`);
    const { sides, assumed } = makeSides(policy, [
      { label: side(from), reading: readings[p.reading], student: before },
      { label: side(to), reading: readings[p.reading], student: after },
    ]);
    const who = firstName(r.key);
    const change = isWorkMark(field)
      ? `${who}'s work earned ${to} instead of ${from}.`
      : isDaysLate(field)
        ? `${who} handed the work in ${to === 0 ? "on time" : `${amount(field, to)} late`} instead of ${amount(field, from)} late.`
        : `${who}'s ${name} improved from ${amount(field, from)} to ${amount(field, to)}.`;
    const thing = isWorkMark(field) ? "better work"
      : isDaysLate(field) ? "handing work in earlier"
      : field.better === "up" ? `improving ${name}`
      : field.unit === "days" || field.unit === "count" ? `fewer ${name.replace(/^number of /, "")}` : `a lower ${name}`;
    const situation = describe(policy.fields, used, before, field.id);
    findings.push({
      id: `drop-${hash(r.key)}`,
      type: "DROP",
      headline: `${change} ${sides[0].result === "Pass" ? "The result went from a pass to a fail." : sides[1].result === NOT_ACCEPTED ? `The work earned ${sides[0].result} before, and is now refused.` : `The result fell from ${sides[0].result} to ${sides[1].result}.`}`,
      situation: `${situation} Only this differs: ${isWorkMark(field) ? "the mark the work earned" : name}.`,
      sides,
      question: `Should ${thing} ever lower the result?`,
      choices: [
        {
          id: "no", label: "No",
          wishes: dropWishes(field, from, to, thing),
          wanted: `${capital(thing)} must never lower the result when everything else is the same. Right now, ${amount(field, from)} gives ${sides[0].result} but ${amount(field, to)} gives ${sides[1].result}, for example here: ${situation} ${KEEP}`,
        },
        INTENDED,
      ],
      assumptions: [...notes, ...onlyIf(p, r.x), ...assumed],
      harm: harm("DROP", r.clash),
      agreed,
    });
  }

  /* Split: one finding per way of dividing the readings. */
  const separated: number[][] = [];
  const splitReady = ready
    .filter((r): r is Ready & { problem: Split } => r.problem.type === "SPLIT")
    .sort((a, b) => Number(b.clash.flip) - Number(a.clash.flip) || b.clash.gap - a.clash.gap);
  for (const r of splitReady) {
    const [i, j] = r.problem.readings;
    if (separated.some((g) => g[i] >= 0 && g[j] >= 0 && g[i] !== g[j])) continue;
    const results = runners.map((run) => run.at(r.x));
    const different: number[] = []; // first reading for each distinct result
    const group = results.map((q, k) => {
      if (!decided(q)) return -1;
      const same = different.find((d) => sameOutcome(results[d], q));
      if (same === undefined) different.push(k);
      return same ?? k;
    });
    separated.push(group);
    let shown = [...new Set([group[i], group[j], ...different])];
    // When the readings disagree about passing, that is the choice: one row each for pass and fail.
    if (passDiffers(shown.map((k) => results[k]))) shown = [1, 2].map((v) => shown.find((k) => results[k].pass === v)!);
    shown = shown.slice(0, 3).sort((a, b) => a - b);
    const student = toStudent(space, r.x);
    const { sides, assumed } = makeSides(
      policy,
      shown.map((k) => ({ label: readings[k].label, reading: readings[k], student, because: readings[k].because })),
    );
    const situation = describe(policy.fields, used, student);
    const who = firstName(r.key);
    const list = sides.map((q) => q.result);
    findings.push({
      id: `split-${hash(`SPLIT|${shown.map((k) => readings[k].id).join("|")}`)}`,
      type: "SPLIT",
      headline: `Your rules can be read ${sides.length === 2 ? "two" : "three"} ways. ${who} could ${list.includes("Pass") ? "pass or fail" : orList(list)}.`,
      situation,
      sides,
      question: "Which did you mean?",
      choices: sides.map((q, k) => ({
        id: `reading-${k + 1}`,
        label: q.result,
        wanted: `The rules must allow only one reading: ${readings[shown[k]].label}. For example, this student must get ${q.result}. ${situation} ${KEEP}`,
        target: q.result,
      })),
      assumptions: [...notes, ...assumed],
      harm: harm("SPLIT", r.clash),
      agreed,
    });
  }

  findings.sort((a, b) => b.harm - a.harm || (a.id < b.id ? -1 : 1));
  return { findings: findings.slice(0, MAX_FINDINGS), tried, exhaustive, gaps: [...gaps.values()] };
}

function worse(a: Clash, b: Clash): boolean {
  return a.flip !== b.flip ? a.flip : a.gap > b.gap;
}
