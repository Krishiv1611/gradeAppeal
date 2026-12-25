/**
 * Two evaluators over one arithmetic:
 *  compile() is fast and is used by the search;
 *  explain() walks the tree and says how the result came about.
 * evaluate.test.ts checks that they always agree.
 */
import type { Cond, Expr, Field, Outcome, Policy, Reading, Span, Student } from "../contract";
import {
  NOT_ACCEPTED, add, cmp, format, formatStep, fromNumber, inverse, isShownExactly, isUndecided, isRefused, mul, notAccepted, round, sub, toFrac, undecided,
  type Q, type Undecided,
} from "./fraction";

/** In `passed`, the id "result" means the reading's own result, unless a field has that id. */
export const RESULT_ID = "result";

/* ------------------------------------------------------------------ */
/* Fast                                                                */
/* ------------------------------------------------------------------ */

/** One position per field: an index into its values. */
export type Point = number[];
type Truth = 0 | 1 | Undecided;
export type ExprFn = (x: Point) => Q;
export type CondFn = (x: Point) => Truth;

export type Binding = { at: number; kind: "number"; grid: Q[] } | { at: number; kind: "status"; values: Map<string, number> };

export type Compiler = {
  bindings: Map<string, Binding>;
  onGap: (gap: Undecided) => void;
  /** Which way each `if` went in the last run: 0 not reached, 1 then, 2 else. */
  trace: number[];
  /** What each `if` tests, without spans, so the same test written twice counts once. */
  tests: string[];
  result?: { value: Q };
};

const withoutSpans = (c: Cond) => JSON.stringify(c, (k, v) => (k === "span" ? undefined : v));

export function compareOp(op: "lt" | "lte" | "gt" | "gte" | "eq", c: number): boolean {
  switch (op) {
    case "lt": return c < 0;
    case "lte": return c <= 0;
    case "gt": return c > 0;
    case "gte": return c >= 0;
    case "eq": return c === 0;
  }
}

const unknownQuantity = (id: string) => undecided(`The rules use "${id}", but nothing says what it is.`);
const unknownSituation = (id: string) => undecided(`The rules mention a situation, "${id}", that is not listed.`);

export function compileExpr(e: Expr, c: Compiler): ExprFn {
  switch (e.op) {
    case "const": {
      const v = fromNumber(e.value);
      return () => v;
    }
    case "ref": {
      const b = c.bindings.get(e.id);
      if (b?.kind === "number") {
        const { at, grid } = b;
        return (x) => grid[x[at]];
      }
      if (!b && e.id === RESULT_ID && c.result) {
        const box = c.result;
        return () => box.value;
      }
      return gapFn(unknownQuantity(e.id), c);
    }
    case "not_accepted": {
      const v = notAccepted(e.span);
      return () => v;
    }
    case "undecided":
      return gapFn(undecided(e.why, e.span), c);
    case "add":
    case "mul":
    case "min":
    case "max": {
      const fs = e.xs.map((x) => compileExpr(x, c));
      const { op } = e;
      return (x) => {
        let acc = fs[0](x);
        // Keep going after a gap, so that every gap is reached and reported.
        for (let i = 1; i < fs.length; i++) {
          const v = fs[i](x);
          if (acc.d === 0) continue;
          if (v.d === 0) acc = v;
          else if (op === "add") acc = add(acc, v);
          else if (op === "mul") acc = mul(acc, v);
          else if (op === "min") acc = cmp(v, acc) < 0 ? v : acc;
          else acc = cmp(v, acc) > 0 ? v : acc;
        }
        return acc;
      };
    }
    case "sub": {
      const a = compileExpr(e.a, c);
      const b = compileExpr(e.b, c);
      return (x) => {
        const p = a(x);
        const q = b(x);
        return p.d === 0 ? p : q.d === 0 ? q : sub(p, q);
      };
    }
    case "div": {
      const a = compileExpr(e.a, c);
      const by = inverse(fromNumber(e.by));
      return (x) => {
        const p = a(x);
        return p.d === 0 ? p : mul(p, by);
      };
    }
    case "round": {
      const f = compileExpr(e.x, c);
      const { mode, places } = e;
      return (x) => {
        const p = f(x);
        return p.d === 0 ? p : round(p, mode, places);
      };
    }
    case "if": {
      const id = c.tests.length;
      c.tests.push(withoutSpans(e.when));
      c.trace.push(0);
      const when = compileCond(e.when, c);
      const then = compileExpr(e.then, c);
      const other = compileExpr(e.else, c);
      const { trace } = c;
      return (x) => {
        const t = when(x);
        if (t === 1) {
          trace[id] = 1;
          return then(x);
        }
        if (t === 0) {
          trace[id] = 2;
          return other(x);
        }
        return t;
      };
    }
  }
}

function gapFn(gap: Undecided, c: Compiler): (x: Point) => Undecided {
  return () => {
    c.onGap(gap);
    return gap;
  };
}

export function compileCond(e: Cond, c: Compiler): CondFn {
  switch (e.op) {
    case "is": {
      const b = c.bindings.get(e.field);
      if (b?.kind !== "status") return gapFn(unknownQuantity(e.field), c);
      const want = b.values.get(e.value);
      if (want === undefined) return gapFn(unknownSituation(e.value), c);
      const { at } = b;
      return (x) => (x[at] === want ? 1 : 0);
    }
    case "not": {
      const f = compileCond(e.x, c);
      return (x) => {
        const t = f(x);
        return t === 1 ? 0 : t === 0 ? 1 : t;
      };
    }
    case "and":
    case "or": {
      const fs = e.xs.map((x) => compileCond(x, c));
      const stop = e.op === "and" ? 0 : 1;
      const rest = e.op === "and" ? 1 : 0;
      return (x) => {
        let gap: Undecided | null = null;
        for (const f of fs) {
          const t = f(x);
          if (t === stop) return stop;
          if (t !== rest) gap ??= t as Undecided;
        }
        return gap ?? rest;
      };
    }
    default: {
      const a = compileExpr(e.a, c);
      const b = compileExpr(e.b, c);
      const { op } = e;
      return (x) => {
        const p = a(x);
        const q = b(x);
        if (p.d === 0) return p as Undecided;
        if (q.d === 0) return q as Undecided;
        return compareOp(op, cmp(p, q)) ? 1 : 0;
      };
    }
  }
}

/* ------------------------------------------------------------------ */
/* With an explanation                                                 */
/* ------------------------------------------------------------------ */

type Why<T> = { v: T; spans: Span[]; lines: string[] };
type Walk = {
  fields: Map<string, Field>;
  student: Student;
  result?: Q;
  assumed: string[];
  /** Used only when no number in the rules explains the result. */
  situation: Span[];
  notTaken: Span[];
};

const shown = (q: Q) => (cmp(q, { n: 0, d: 1, b: null }) < 0 ? `(${formatStep(q)})` : formatStep(q));
/** "≈" when anything on the line had to be shortened, because then it cannot be redone exactly by hand. */
const equals = (q: Q, ...from: Q[]) => `${[q, ...from].every(isShownExactly) ? "=" : "≈"} ${formatStep(q)}`;

function walkExpr(e: Expr, w: Walk): Why<Q> {
  switch (e.op) {
    case "const": {
      const v = fromNumber(e.value);
      if (e.assumed) w.assumed.push(`Assumes ${format(v)} for a number the rules do not state.`);
      return { v, spans: e.span ? [e.span] : [], lines: [] };
    }
    case "undecided":
      return { v: undecided(e.why, e.span), spans: [], lines: [] };
    case "not_accepted":
      return { v: notAccepted(e.span), spans: e.span ? [e.span] : [], lines: [] };
    case "ref": {
      const f = w.fields.get(e.id);
      if (!f && e.id === RESULT_ID && w.result) return { v: w.result, spans: [], lines: [] };
      if (f?.kind !== "number") return { v: unknownQuantity(e.id), spans: [], lines: [] };
      const v = w.student[e.id];
      if (typeof v !== "number") {
        return { v: undecided(`No value is given for "${f.label}".`, f.span), spans: [], lines: [] };
      }
      return { v: fromNumber(v), spans: [], lines: [] };
    }
    case "add":
    case "mul":
    case "min":
    case "max": {
      const parts = e.xs.map((x) => walkExpr(x, w));
      const lines = parts.flatMap((p) => p.lines);
      const gap = parts.find((p) => isUndecided(p.v));
      if (gap) return { v: gap.v, spans: [], lines };
      if (parts.length === 1) return parts[0];
      const refused = parts.find((p) => isRefused(p.v));
      if (refused && e.op !== "max") return refused;
      if (e.op === "add" || e.op === "mul") {
        const v = parts.map((p) => p.v).reduce(e.op === "add" ? add : mul);
        const sign = e.op === "add" ? " + " : " × ";
        lines.push(`${parts.map((p) => shown(p.v)).join(sign)} ${equals(v, ...parts.map((p) => p.v))}`);
        return { v, spans: parts.flatMap((p) => p.spans), lines };
      }
      const lower = e.op === "min";
      const winner = parts.reduce((a, b) => ((lower ? cmp(b.v, a.v) < 0 : cmp(b.v, a.v) > 0) ? b : a));
      const names = parts.map((p) => formatStep(p.v));
      const list = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      const word = parts.length === 2 ? (lower ? "lower" : "higher") : lower ? "lowest" : "highest";
      lines.push(`The ${word} of ${list} is ${formatStep(winner.v)}`);
      return { v: winner.v, spans: winner.spans, lines };
    }
    case "sub": {
      const a = walkExpr(e.a, w);
      const b = walkExpr(e.b, w);
      const lines = [...a.lines, ...b.lines];
      if (isUndecided(a.v)) return { v: a.v, spans: [], lines };
      if (isUndecided(b.v)) return { v: b.v, spans: [], lines };
      if (isRefused(a.v)) return a;
      if (isRefused(b.v)) return b;
      const v = sub(a.v, b.v);
      lines.push(`${shown(a.v)} - ${shown(b.v)} ${equals(v, a.v, b.v)}`);
      return { v, spans: [...a.spans, ...b.spans], lines };
    }
    case "div": {
      const a = walkExpr(e.a, w);
      if (isUndecided(a.v) || isRefused(a.v)) return a;
      const by = fromNumber(e.by);
      const v = mul(a.v, inverse(by));
      return { v, spans: a.spans, lines: [...a.lines, `${shown(a.v)} ÷ ${shown(by)} ${equals(v, a.v, by)}`] };
    }
    case "round": {
      const a = walkExpr(e.x, w);
      if (isUndecided(a.v) || isRefused(a.v)) return a;
      const v = round(a.v, e.mode, e.places);
      if (cmp(v, a.v) === 0) return a;
      const how = e.mode === "up" ? "rounded up" : e.mode === "down" ? "rounded down" : "rounded";
      return { v, spans: a.spans, lines: [...a.lines, `${format(a.v)} ${how} is ${format(v)}`] };
    }
    case "if": {
      const when = walkCond(e.when, w);
      if (typeof when.v !== "boolean") return { v: when.v, spans: [], lines: when.lines };
      const taken = walkExpr(when.v ? e.then : e.else, w);
      const lines = [...when.lines, ...taken.lines];
      if (when.v) return { v: taken.v, spans: [...when.spans, ...taken.spans], lines };
      // The words of a branch that was not taken did not cause this result.
      w.notTaken.push(...when.spans);
      return { v: taken.v, spans: taken.spans, lines };
    }
  }
}

const TRUE_WORDS = { lt: "less than", lte: "at most", gt: "more than", gte: "at least", eq: "equal to" };
const FALSE_WORDS = { lt: "at least", lte: "more than", gt: "at most", gte: "less than", eq: "not equal to" };

function walkCond(c: Cond, w: Walk): Why<boolean | Undecided> {
  switch (c.op) {
    case "is": {
      const f = w.fields.get(c.field);
      if (f?.kind !== "status") return { v: unknownQuantity(c.field), spans: [], lines: [] };
      if (!f.values.some((v) => v.id === c.value)) return { v: unknownSituation(c.value), spans: [], lines: [] };
      const has = f.values.find((v) => v.id === w.student[c.field]);
      if (!has) return { v: undecided(`No situation is given for "${f.label}".`, f.span), spans: [], lines: [] };
      const words = has.span ?? f.span;
      if (words) w.situation.push(words);
      return { v: has.id === c.value, spans: [], lines: [] };
    }
    case "not": {
      const x = walkCond(c.x, w);
      return { ...x, v: typeof x.v === "boolean" ? !x.v : x.v };
    }
    case "and":
    case "or": {
      const stop = c.op === "or";
      const seen: Why<boolean | Undecided>[] = [];
      for (const x of c.xs) {
        const r = walkCond(x, w);
        if (r.v === stop) return r; // this one alone settled it
        seen.push(r);
      }
      const gap = seen.find((r) => typeof r.v !== "boolean");
      return { v: gap ? gap.v : !stop, spans: seen.flatMap((r) => r.spans), lines: seen.flatMap((r) => r.lines) };
    }
    default: {
      const a = walkExpr(c.a, w);
      const b = walkExpr(c.b, w);
      const lines = [...a.lines, ...b.lines];
      if (isUndecided(a.v)) return { v: a.v, spans: [], lines };
      if (isUndecided(b.v)) return { v: b.v, spans: [], lines };
      const v = compareOp(c.op, cmp(a.v, b.v));
      const name = (e: Expr, q: Q) => {
        const f = e.op === "ref" ? w.fields.get(e.id) : undefined;
        return f ? `${f.label} (${format(q)})` : format(q);
      };
      lines.push(`${name(c.a, a.v)} is ${(v ? TRUE_WORDS : FALSE_WORDS)[c.op]} ${name(c.b, b.v)}`);
      return { v, spans: [...a.spans, ...b.spans], lines };
    }
  }
}

export function uniqueSpans(spans: Span[]): Span[] {
  const seen = new Map<string, Span>();
  for (const s of spans) seen.set(`${s.start}:${s.end}`, s);
  return [...seen.values()].sort((a, b) => a.start - b.start || a.end - b.end);
}

export type Explained = {
  value: Q;
  passed?: boolean;
  steps: string[];
  spans: Span[];
  /** Words behind pass or fail. Separate, because they did not cause the number. */
  passSpans: Span[];
  assumed: string[];
};

export function explain(fields: Field[], reading: Reading, student: Student): Explained {
  const w: Walk = {
    fields: new Map(fields.map((f) => [f.id, f])),
    student, assumed: [], situation: [], notTaken: [],
  };
  const r = walkExpr(reading.result, w);
  const out: Explained = { value: r.v, steps: [], spans: [], passSpans: [], assumed: [] };
  if (isUndecided(r.v)) return out;

  const steps = [...r.lines];
  if (isRefused(r.v)) steps.push("The work is not accepted, so there is no mark");
  else if (r.lines.length === 0 || !/[=≈]|^The (low|high)|rounded/.test(steps[steps.length - 1])) steps.push(`The result is ${format(r.v)}`);
  out.spans = uniqueSpans(r.spans.length ? r.spans : w.situation.length ? w.situation : w.notTaken);

  if (reading.passed && !isRefused(r.v)) {
    w.result = r.v;
    const p = walkCond(reading.passed, w);
    if (typeof p.v === "boolean") {
      out.passed = p.v;
      const last = p.lines.pop();
      steps.push(...p.lines, `${last ? `${last}, so this` : "This"} is a ${p.v ? "pass" : "fail"}`);
      out.passSpans = uniqueSpans(p.spans);
    } else {
      steps.push(`The rules do not say whether this passes: ${p.v.why}`);
    }
  }
  out.steps = [...new Set(steps)];
  out.assumed = [...new Set(w.assumed)];
  return out;
}

export function evaluateReading(policy: Policy, reading: Reading, student: Student): Outcome {
  const r = explain(policy.fields, reading, student);
  if (isUndecided(r.value)) {
    const { why, span } = r.value;
    return span ? { kind: "undecided", why, span } : { kind: "undecided", why };
  }
  if (isRefused(r.value)) return { kind: "not_accepted", text: NOT_ACCEPTED, steps: r.steps, spans: r.spans };
  const out: Outcome = { kind: "value", value: toFrac(r.value), text: format(r.value), steps: r.steps, spans: r.spans };
  if (r.passed !== undefined) out.passed = r.passed;
  return out;
}

