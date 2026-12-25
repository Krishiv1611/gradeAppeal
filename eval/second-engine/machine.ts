/**
 * The second engine: a compiler from the contract's policy language to a small
 * stack machine, plus the machine.
 *
 * Written from lib/contract/index.ts alone. It must never import lib/engine:
 * its only value is that it was written separately.
 *
 * Two things are not numbers (contract, header rules):
 *  - a gap ("undecided") spreads through everything it touches;
 *  - REFUSED ("not_accepted") is no mark at all. It is lower than every number,
 *    equals only itself, wins a min, loses a max to any mark, and arithmetic or
 *    rounding on it stays REFUSED. A gap beats it.
 *
 * Where the contract is silent, the choice is a named `Convention`, so that a
 * disagreement can be traced to an unwritten rule or to an arithmetic bug.
 */
import type { Cond, Expr, Policy, Reading, Span, Student } from "../../lib/contract";
import {
  compare, fromNumber, minus, over, plus, roundTo, times, type NegativeRounding, type Q,
} from "./rational";

export type Convention = {
  /**
   * What and/or do when one part is a gap.
   *  decided_anyway : "false and gap" is false, "true or gap" is true: the gap cannot matter.
   *  left_to_right  : stop at the first part that settles it; a gap met before that wins.
   *  any_gap        : any gap makes the whole condition a gap.
   */
  logic: "decided_anyway" | "left_to_right" | "any_gap";
  negatives: NegativeRounding;
  /**
   * The work is refused and pass or fail is a gap.
   *  refused : refused work has no mark, so whether it passes is never asked.
   *  gap     : "undecided beats not_accepted" is applied to the whole outcome too.
   */
  refusedPassGap: "refused" | "gap";
};

export const DEFAULT: Convention = { logic: "decided_anyway", negatives: "number_line", refusedPassGap: "refused" };

export const REFUSED = Symbol("not accepted");
/** A mark, or no mark at all. */
type Mark = Q | typeof REFUSED;
type Gap = { gap: string; span?: Span };
type Cell = Mark | boolean | Gap;

type Instr =
  | { i: "push"; v: Mark }
  | { i: "gap"; v: Gap }
  | { i: "load"; id: string }
  | { i: "is"; id: string; value: string }
  | { i: "fold"; op: "add" | "mul" | "min" | "max"; n: number }
  | { i: "sub" }
  | { i: "round"; mode: "half_up" | "up" | "down"; places: number }
  | { i: "div"; by: Q }
  | { i: "cmp"; op: "lt" | "lte" | "gt" | "gte" | "eq" }
  | { i: "logic"; op: "and" | "or"; n: number }
  | { i: "not" }
  /** Pop a condition. False: go to `no`. Gap: leave the gap as the answer, go to `end`. */
  | { i: "branch"; no: number; end: number }
  | { i: "jump"; to: number };

export type Program = Instr[];

export function compileExpr(root: Expr): Program {
  const out: Program = [];
  expr(root, out);
  return out;
}
export function compileCond(root: Cond): Program {
  const out: Program = [];
  cond(root, out);
  return out;
}

function expr(e: Expr, out: Program): void {
  switch (e.op) {
    case "const": out.push({ i: "push", v: fromNumber(e.value) }); return;
    case "ref": out.push({ i: "load", id: e.id }); return;
    case "not_accepted": out.push({ i: "push", v: REFUSED }); return;
    case "undecided": out.push({ i: "gap", v: { gap: e.why, span: e.span } }); return;
    case "add": case "mul": case "min": case "max":
      for (const x of e.xs) expr(x, out);
      out.push({ i: "fold", op: e.op, n: e.xs.length });
      return;
    case "sub": expr(e.a, out); expr(e.b, out); out.push({ i: "sub" }); return;
    case "div": expr(e.a, out); out.push({ i: "div", by: fromNumber(e.by) }); return;
    case "round": expr(e.x, out); out.push({ i: "round", mode: e.mode, places: e.places }); return;
    case "if": {
      cond(e.when, out);
      const branch = { i: "branch" as const, no: -1, end: -1 };
      out.push(branch);
      expr(e.then, out);
      const jump = { i: "jump" as const, to: -1 };
      out.push(jump);
      branch.no = out.length;
      expr(e.else, out);
      branch.end = jump.to = out.length;
      return;
    }
  }
}

function cond(c: Cond, out: Program): void {
  switch (c.op) {
    case "is": out.push({ i: "is", id: c.field, value: c.value }); return;
    case "not": cond(c.x, out); out.push({ i: "not" }); return;
    case "and": case "or":
      for (const x of c.xs) cond(x, out);
      out.push({ i: "logic", op: c.op, n: c.xs.length });
      return;
    default: expr(c.a, out); expr(c.b, out); out.push({ i: "cmp", op: c.op });
  }
}

const isGap = (c: Cell): c is Gap => typeof c === "object" && "gap" in c;

/** `met` collects every gap that was touched, even one that did not matter in the end. */
export function run(program: Program, student: Student, how: Convention, met?: Set<string>): Cell {
  const stack: Cell[] = [];
  let at = 0;
  while (at < program.length) {
    const op = program[at++];
    switch (op.i) {
      case "push": stack.push(op.v); break;
      case "gap": met?.add(op.v.gap); stack.push(op.v); break;
      case "load": {
        const v = student[op.id];
        if (typeof v !== "number") throw new Error(`Student has no number for "${op.id}"`);
        stack.push(fromNumber(v));
        break;
      }
      case "is": {
        const v = student[op.id];
        if (typeof v !== "string") throw new Error(`Student has no status for "${op.id}"`);
        stack.push(v === op.value);
        break;
      }
      case "jump": at = op.to; break;
      case "branch": {
        const c = stack.pop()!;
        if (isGap(c)) { stack.push(c); at = op.end; }
        else if (c === false) at = op.no;
        break;
      }
      case "not": {
        const c = stack.pop()!;
        stack.push(isGap(c) ? c : !c);
        break;
      }
      case "logic": stack.push(logic(op.op, stack.splice(-op.n), how.logic)); break;
      default: {
        // Everything left is arithmetic: one gap among the operands is a gap.
        const args = stack.splice(op.i === "fold" ? -op.n : op.i === "sub" || op.i === "cmp" ? -2 : -1);
        const gap = args.find(isGap);
        stack.push(gap ?? arithmetic(op, args as Mark[], how));
      }
    }
  }
  if (stack.length !== 1) throw new Error("Second engine: stack not empty at the end");
  return stack[0];
}

function logic(op: "and" | "or", parts: Cell[], how: Convention["logic"]): Cell {
  const settles = op === "or"; // true settles an or, false settles an and
  const gap = parts.find(isGap);
  if (how === "any_gap" && gap) return gap;
  if (how === "left_to_right") return parts.find((c) => isGap(c) || c === settles) ?? !settles;
  return parts.includes(settles) ? settles : (gap ?? !settles);
}

/** Order of two marks. Refused work is below every number and level only with itself. */
export function rank(a: Mark, b: Mark): -1 | 0 | 1 {
  if (a === REFUSED || b === REFUSED) return a === b ? 0 : a === REFUSED ? -1 : 1;
  return compare(a, b);
}

function arithmetic(
  op: Extract<Instr, { i: "fold" | "sub" | "round" | "div" | "cmp" }>, v: Mark[], how: Convention,
): Mark | boolean {
  if (op.i === "cmp") {
    const s = rank(v[0], v[1]);
    return op.op === "eq" ? s === 0 : op.op === "lt" ? s < 0 : op.op === "lte" ? s <= 0 : op.op === "gt" ? s > 0 : s >= 0;
  }
  if (op.i === "fold" && (op.op === "min" || op.op === "max")) {
    return v.reduce((a, b) => ((rank(a, b) <= 0) === (op.op === "min") ? a : b));
  }
  if (v.includes(REFUSED)) return REFUSED;
  const q = v as Q[];
  switch (op.i) {
    case "sub": return minus(q[0], q[1]);
    case "div": return over(q[0], op.by);
    case "round": return roundTo(q[0], op.mode, op.places, how.negatives);
    case "fold": return q.reduce(op.op === "add" ? plus : times);
  }
}

export type Answer =
  | { kind: "value"; value: Q; passed?: boolean; /** Why pass or fail is unknown. */ passGap?: string }
  | { kind: "not_accepted" }
  | { kind: "undecided"; why: string };

export type Compiled = (student: Student, how?: Convention) => Answer;

export function compileReading(reading: Reading): Compiled {
  const result = compileExpr(reading.result);
  const passed = reading.passed && compileCond(reading.passed);
  return (student, how = DEFAULT) => {
    const value = run(result, student, how);
    if (isGap(value)) return { kind: "undecided", why: value.gap };
    if (typeof value === "boolean") throw new Error("Result is not a number");
    if (value === REFUSED) {
      if (how.refusedPassGap === "gap" && passed) {
        const p = run(passed, student, how);
        if (isGap(p)) return { kind: "undecided", why: p.gap };
      }
      return { kind: "not_accepted" };
    }
    if (!passed) return { kind: "value", value };
    const p = run(passed, student, how);
    // Contract: the mark is known and only pass or fail is not, so it is a value without `passed`.
    if (isGap(p)) return { kind: "value", value, passGap: p.gap };
    return { kind: "value", value, passed: p as boolean };
  };
}

/** Every gap this student touches in a reading's result or pass rule. */
export function gapsMet(reading: Reading, student: Student): Set<string> {
  const met = new Set<string>();
  run(compileExpr(reading.result), student, DEFAULT, met);
  if (reading.passed) run(compileCond(reading.passed), student, DEFAULT, met);
  return met;
}

/** Every reading, with `how` as the convention unless a call names another. */
export const compilePolicy = (policy: Policy, how = DEFAULT): Compiled[] => policy.readings.map((r) => {
  const f = compileReading(r);
  return (student, other = how) => f(student, other);
});

/** Every combination of conventions other than the default, simplest change first. */
export const ALTERNATIVES: Convention[] = (["decided_anyway", "left_to_right", "any_gap"] as const)
  .flatMap((logic) => (["number_line", "magnitude"] as const)
    .flatMap((negatives) => (["refused", "gap"] as const)
      .map((refusedPassGap): Convention => ({ logic, negatives, refusedPassGap }))))
  .map((c) => ({ c, changed: Object.keys(c).filter((k) => c[k as keyof Convention] !== DEFAULT[k as keyof Convention]).length }))
  .filter((x) => x.changed > 0)
  .sort((a, b) => a.changed - b.changed)
  .map((x) => x.c);
