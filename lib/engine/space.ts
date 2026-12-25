/** Every student the declared ranges allow, and a repeatable way to walk through them. */
import type { Cond, Expr, Field, Reading, Student } from "../contract";
import {
  compileCond, compileExpr, type Binding, type Compiler, type CondFn, type ExprFn, type Point,
} from "./evaluate";
import { add, cmp, fromNumber, inverse, mul, round, sub, toNumber, isRefused, isUndecided, type Q, type Undecided } from "./fraction";

const MAX_GRID = 100_001;

export type Axis = { field: Field; size: number; grid: Q[] };
export type Space = { axes: Axis[]; total: number };

export function makeSpace(fields: Field[]): Space {
  const axes = fields.map((field): Axis => {
    if (field.kind === "status") return { field, size: field.values.length, grid: [] };
    const min = fromNumber(field.min);
    const max = fromNumber(field.max);
    const step = fromNumber(field.step);
    if (cmp(min, max) > 0) throw new Error(`"${field.label}" has a lowest value above its highest value.`);
    if ((field.max - field.min) / field.step > MAX_GRID) throw new Error(`"${field.label}" has too many possible values to try.`);
    const grid: Q[] = [];
    for (let v = min; cmp(v, max) < 0; v = add(v, step)) grid.push(v);
    grid.push(max);
    return { field, size: grid.length, grid };
  });
  return { axes, total: axes.reduce((n, a) => n * a.size, 1) };
}

export function toStudent(space: Space, x: Point): Student {
  const s: Student = {};
  space.axes.forEach((a, i) => {
    s[a.field.id] = a.field.kind === "status" ? a.field.values[x[i]].id : toNumber(a.grid[x[i]]);
  });
  return s;
}

export function toPoint(space: Space, s: Student): Point | null {
  const x: Point = [];
  for (const { field, grid } of space.axes) {
    const v = s[field.id];
    let i = -1;
    if (field.kind === "status") i = field.values.findIndex((o) => o.id === v);
    else if (typeof v === "number") {
      const q = fromNumber(v);
      i = grid.findIndex((g) => cmp(g, q) === 0);
    }
    if (i < 0) return null;
    x.push(i);
  }
  return x;
}

export function identityBindings(space: Space): Map<string, Binding> {
  return new Map(
    space.axes.map((a, at) => [
      a.field.id,
      a.field.kind === "number"
        ? { at, kind: "number" as const, grid: a.grid }
        : { at, kind: "status" as const, values: new Map(a.field.values.map((v, i) => [v.id, i])) },
    ]),
  );
}

/* ------------------------------------------------------------------ */
/* Results, remembered                                                 */
/* ------------------------------------------------------------------ */

/** pass: 0 the rules have no pass mark, 1 pass, 2 fail, 3 the rules do not say. */
export type Result = { value: Q; pass: 0 | 1 | 2 | 3 };

/** Pass or fail first, then the number. Positive when a is the better result. */
export function compareResults(a: Result, b: Result): number {
  if (a.pass !== b.pass && (a.pass === 1 || a.pass === 2) && (b.pass === 1 || b.pass === 2)) return a.pass === 1 ? 1 : -1;
  return cmp(a.value, b.value);
}
export const decided = (r: Result) => r.value.d !== 0;
export const sameResult = (a: Result, b: Result) =>
  decided(a) && decided(b) ? a.pass === b.pass && cmp(a.value, b.value) === 0 : decided(a) === decided(b);

export class Runner {
  readonly compiler: Compiler;
  private readonly fn: ExprFn;
  private readonly passFn: CondFn | null;
  private readonly box = { value: fromNumber(0) };
  private readonly weights: number[] = [];
  private readonly exactKeys: boolean;
  private readonly memo = new Map<number | string, Result>();

  constructor(space: Space, readonly reading: Reading, bindings: Map<string, Binding>, onGap: (g: Undecided) => void = () => {}) {
    this.compiler = { bindings, onGap, trace: [], tests: [], result: this.box };
    this.fn = compileExpr(reading.result, this.compiler);
    this.passFn = reading.passed ? compileCond(reading.passed, this.compiler) : null;
    let w = 1;
    for (const a of space.axes) {
      this.weights.push(w);
      w *= a.size;
    }
    this.exactKeys = Number.isSafeInteger(w);
  }

  get size() {
    return this.memo.size;
  }

  at(x: Point): Result {
    let key: number | string = 0;
    if (this.exactKeys) for (let i = 0; i < x.length; i++) key = (key as number) + x[i] * this.weights[i];
    else key = x.join(",");
    let r = this.memo.get(key);
    if (!r) this.memo.set(key, (r = this.run(x)));
    return r;
  }

  private run(x: Point): Result {
    const value = this.fn(x);
    // Refused work is no mark at all, so it neither passes nor fails.
    if (!this.passFn || isUndecided(value) || isRefused(value)) return { value, pass: 0 };
    this.box.value = value;
    const p = this.passFn(x);
    return { value, pass: p === 1 ? 1 : p === 0 ? 2 : 3 };
  }

  /** Which way each `if` went for this student. */
  traceAt(x: Point): number[] {
    this.compiler.trace.fill(0);
    this.run(x);
    return this.compiler.trace.slice();
  }
}

/* ------------------------------------------------------------------ */
/* Which students to try                                               */
/* ------------------------------------------------------------------ */

export function numbersIn(readings: Reading[]): number[] {
  const out = new Set<number>();
  const cond = (c: Cond): void => {
    if (c.op === "is") return;
    if (c.op === "not") return cond(c.x);
    if (c.op === "and" || c.op === "or") return c.xs.forEach(cond);
    if ("a" in c) {
      expr(c.a);
      expr(c.b);
    }
  };
  const expr = (e: Expr): void => {
    switch (e.op) {
      case "const": out.add(e.value); return;
      case "add": case "mul": case "min": case "max": return e.xs.forEach(expr);
      case "sub": expr(e.a); return expr(e.b);
      case "div": return expr(e.a);
      case "round": return expr(e.x);
      case "if": cond(e.when); expr(e.then); return expr(e.else);
    }
  };
  for (const r of readings) {
    expr(r.result);
    if (r.passed) cond(r.passed);
  }
  return [...out];
}

/** Ids the rules really use. */
export function idsIn(readings: Reading[]): Set<string> {
  const out = new Set<string>();
  JSON.stringify(readings.map((r) => [r.result, r.passed]), (_k, v) => {
    if (v && typeof v === "object") {
      if (v.op === "ref") out.add(v.id);
      if (v.op === "is") out.add(v.field);
    }
    return v;
  });
  return out;
}

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Positions of the ends of the range, and one step either side of every number in the rules. */
export function edges(axis: Axis, numbers: number[]): number[] {
  if (axis.field.kind === "status") return [...Array(axis.size).keys()];
  const picks = new Set([0, axis.size - 1]);
  const min = axis.grid[0];
  if (axis.size < 2) return [0];
  const perStep = inverse(sub(axis.grid[1], min));
  for (const v of numbers) {
    const at = toNumber(round(mul(sub(fromNumber(v), min), perStep), "down", 0));
    for (const i of [at - 1, at, at + 1, at + 2]) if (i >= 0 && i < axis.size) picks.add(i);
  }
  return [...picks].sort((a, b) => a - b);
}

/**
 * Calls visit for each student until it returns false.
 * Returns true only when every student in the ranges was visited.
 */
export function walk(
  space: Space,
  numbers: number[],
  start: Point,
  options: { seed: number; everyone: boolean },
  visit: (x: Point) => boolean,
): boolean {
  const { axes } = space;
  if (options.everyone) {
    const x = axes.map(() => 0);
    for (;;) {
      if (!visit(x)) return false;
      let i = 0;
      while (i < x.length && ++x[i] === axes[i].size) x[i++] = 0;
      if (i === x.length) return true;
    }
  }

  const next = random(options.seed);
  const near = axes.map((a) => edges(a, numbers));
  const pick = (i: number) => (next() < 0.65 ? near[i][Math.floor(next() * near[i].length)] : Math.floor(next() * axes[i].size));
  /** Someone who does about as well everywhere. Rules on averages only show their edges to such students. */
  const steady = (level: number, wobble: number): Point =>
    axes.map(({ field, size }, i) => {
      if (field.kind === "status") return wobble ? pick(i) : start[i];
      if (field.better === "none") return wobble ? pick(i) : start[i];
      const l = Math.min(1, Math.max(0, level + (next() - 0.5) * wobble));
      return Math.round((field.better === "up" ? l : 1 - l) * (size - 1));
    });
  const someone = () => (next() < 0.4 ? steady(next(), 0.3) : axes.map((_, i) => pick(i)));
  const scan = (base: Point): boolean => {
    for (let i = 0; i < axes.length; i++) {
      if (axes[i].field.kind === "status") continue;
      const x = base.slice();
      const stride = Math.max(1, Math.ceil(axes[i].size / 2000));
      for (let k = 0; k < axes[i].size; k += stride) {
        x[i] = k;
        if (!visit(x)) return false;
      }
    }
    return true;
  };

  if (!scan(start)) return false;
  for (let level = 20; level >= 10; level--) if (!scan(steady(level / 20, 0))) return false;
  for (let lap = 0; lap < 40; lap++) {
    for (let k = 0; k < 250; k++) if (!visit(someone())) return false;
    if (!scan(someone())) return false;
  }
  return false;
}
