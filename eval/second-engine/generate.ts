/** Random valid policies and students for test C. Deterministic for a seed. */
import type { Cond, Expr, Field, Policy, Reading, Span, Student } from "../../lib/contract";
import { compilePolicy } from "./machine";
import { valuesOf } from "./checker";
import { lowest } from "./rational";

export type Rng = { next(): number; int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T; chance(p: number): boolean };

/** mulberry32 */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(next() * xs.length)],
    chance: (p) => next() < p,
  };
}

const CONDUCT_SETS = [
  [["present", "Attended", 1], ["excused", "Absent, told the teacher", 2], ["unexcused", "Absent, no word", 3]],
  [["on_time", "Handed in on time", 1], ["skipped", "Never handed in", 2]],
  [["sat", "Sat the exam", 1], ["note", "Missed with a note", 1], ["no_note", "Missed with no note", 2]],
  [["major", "Major", undefined], ["minor", "Minor", undefined]],
] as const;

/** Every constant gets its own words in an invented text, so all spans are real. */
class Text {
  body = "";
  span(words: string): Span {
    const start = this.body.length;
    this.body += `${words}. `;
    return { quote: words, start, end: start + words.length };
  }
}

export type Generated = { policy: Policy; text: string; style: "syllabus" | "arbitrary" };

export function makePolicy(r: Rng, index: number): Generated {
  const text = new Text();
  const style = index % 2 ? "arbitrary" : "syllabus";
  // Half of the policies are small enough to try every student.
  const small = r.chance(0.5);
  const fields: Field[] = [];
  const marks = r.int(1, small ? 2 : 4);
  for (let i = 0; i < marks; i++) {
    const step = small ? r.pick([5, 10, 20]) : r.pick([0.5, 1, 1, 5]);
    fields.push({
      id: i === 0 ? "work_mark" : `mark_${i + 1}`, kind: "number", label: i === 0 ? "Mark for the work" : `Mark ${i + 1}`,
      unit: r.pick(["percent", "points"]), min: 0, max: 100, step, better: r.chance(0.92) ? "up" : "none",
      ...(i === 0 ? {} : { span: text.span(`mark number ${i + 1}`) }),
    });
  }
  if (r.chance(0.6)) {
    fields.push({ id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: r.int(3, 10), step: 1, better: "down" });
  }
  if (!small && r.chance(0.3)) {
    fields.push({ id: "absences", kind: "number", label: "Absences", unit: "count", min: 0, max: r.int(5, 20), step: 1, better: "down", span: text.span("times absent") });
  }
  if (r.chance(0.7)) {
    fields.push({
      id: "status", kind: "status", label: "What happened", span: text.span("what the student did"),
      values: r.pick(CONDUCT_SETS).map(([id, label, conduct]) => ({
        id, label, ...(conduct === undefined ? {} : { conduct }), span: text.span(label.toLowerCase()),
      })),
    });
  }

  const g = new Shapes(r, fields, text);
  const first: Reading = {
    id: "r1", label: "Reading 1", because: [],
    result: style === "syllabus" ? g.syllabus() : g.expr(r.int(2, 5)),
  };
  if (r.chance(0.5)) first.passed = style === "syllabus" ? g.passMark(first.result) : g.cond(r.int(1, 3));
  const readings = [first];
  if (r.chance(0.35)) {
    const { expr, changed } = nudge(r, first.result);
    const second: Reading = { ...first, id: "r2", label: "Reading 2", because: [], result: changed ? expr : g.expr(2) };
    if (first.passed && style === "syllabus") second.passed = g.passMark(second.result);
    readings.push(second);
  }
  for (const x of readings) if (r.chance(0.5)) x.because = [text.span(`the words behind ${x.label.toLowerCase()} ${x.id}`)];

  const policy: Policy = { fields, readings, examples: [], notModelled: [] };
  if (r.chance(0.3)) {
    // An example that the first reading satisfies, worked out by the second engine.
    const student = randomStudent(r, policy);
    const a = compilePolicy(policy)[0](student);
    if (a.kind === "value") {
      const v = lowest(a.value);
      const n = Number(v.p) / Number(v.q);
      const exact = String(n);
      if (/^-?\d+(\.\d{1,3})?$/.test(exact)) {
        policy.examples.push({ span: text.span(`for example this student gets ${exact}`), student, expected: r.chance(0.5) ? exact : n });
      }
    }
  }
  if (r.chance(0.15)) policy.notModelled.push({ span: text.span("the teacher may decide otherwise"), why: "This depends on the teacher's judgement." });
  return { policy, text: text.body, style };
}

class Shapes {
  constructor(private r: Rng, private fields: Field[], private text: Text) {}

  private numbers = () => this.fields.filter((f) => f.kind === "number");
  private has = (id: string) => this.fields.some((f) => f.id === id);

  num(value: number): Expr {
    return this.r.chance(0.1) ? { op: "const", value, assumed: true }
      : { op: "const", value, span: this.text.span(`the number ${value} in place ${this.text.body.length}`) };
  }
  private any(): number {
    const r = this.r;
    return r.pick([r.int(0, 100), r.int(0, 10), r.int(1, 99) / 100, r.int(0, 200) / 2, r.int(-20, 0), r.int(1, 999) / 1000]);
  }
  private refused(): Expr {
    return this.r.chance(0.8) ? { op: "not_accepted", span: this.text.span(`not accepted ${this.text.body.length}`) } : { op: "not_accepted" };
  }
  private gap(): Expr {
    const why = this.r.pick(["The rules do not say what happens here.", "This is left to the teacher.", "No rule covers this case."]);
    return this.r.chance(0.7) ? { op: "undecided", why, span: this.text.span(`unclear words ${this.text.body.length}`) } : { op: "undecided", why };
  }

  /* ---- shapes that look like real grading rules ---- */

  syllabus(): Expr {
    const r = this.r;
    const marks = this.numbers().filter((f) => f.id === "work_mark" || f.id.startsWith("mark_"));
    const parts = marks.map((f) => this.adjust({ op: "ref", id: f.id }, f.id === "work_mark"));
    let total: Expr = parts[0];
    if (parts.length > 1) {
      const cuts = r.pick([[50, 50], [30, 70], [40, 60], [25, 75], [15, 85]]);
      const share = parts.length === 2 ? cuts : parts.length === 3 ? [20, 30, 50] : [10, 20, 30, 40];
      total = { op: "add", xs: parts.map((x, i) => ({ op: "mul", xs: [this.num(share[i] / 100), x] })) };
    }
    if (this.has("absences")) {
      total = { op: "sub", a: total, b: { op: "mul", xs: [this.num(r.int(1, 3)),
        { op: "max", xs: [this.num(0), { op: "sub", a: { op: "ref", id: "absences" }, b: this.num(r.int(1, 4)) }] }] } };
    }
    if (r.chance(0.25)) total = { op: "if", when: { op: "lt", a: total, b: this.num(r.int(8, 14) * 5) }, then: { op: "add", xs: [total, this.num(r.int(3, 12))] }, else: total };
    if (r.chance(0.35)) total = { op: "round", x: total, mode: r.pick(["half_up", "up", "down"]), places: r.pick([0, 0, 1]) };
    if (r.chance(0.5)) total = { op: "max", xs: [this.num(0), { op: "min", xs: [this.num(100), total] }] };
    return total;
  }

  private adjust(x: Expr, isWork: boolean): Expr {
    const r = this.r;
    let out = x;
    if (isWork && this.has("days_late")) {
      const late: Expr = { op: "ref", id: "days_late" };
      const per = r.pick([2, 5, 10, 12.5]);
      const loss = r.pick<() => Expr>([
        () => ({ op: "sub", a: x, b: { op: "mul", xs: [this.num(per), late] } }),
        () => ({ op: "mul", xs: [x, { op: "sub", a: this.num(1), b: { op: "div", a: { op: "mul", xs: [this.num(per), late] }, by: 100 } }] }),
        () => ({ op: "if", when: { op: "gt", a: late, b: this.num(r.int(1, 4)) }, then: r.chance(0.2) ? this.gap() : r.chance(0.4) ? this.refused() : this.num(r.pick([0, 40, 50])), else: { op: "sub", a: x, b: { op: "mul", xs: [this.num(per), late] } } }),
      ])();
      out = { op: "max", xs: [this.num(0), loss] };
    }
    const status = this.fields.find((f) => f.kind === "status");
    if (isWork && status?.kind === "status") {
      for (const v of status.values.slice(1)) {
        const when: Cond = { op: "is", field: status.id, value: v.id };
        const then = r.pick<() => Expr>([() => this.num(0), () => this.num(r.int(8, 15) * 5), () => ({ op: "sub", a: out, b: this.num(r.int(5, 30)) }), () => this.gap(), () => this.refused(), () => out])();
        out = { op: "if", when, then, else: out };
      }
    }
    return out;
  }

  passMark(result: Expr): Cond {
    const r = this.r;
    const overall: Cond = { op: "gte", a: result, b: this.num(r.int(8, 14) * 5) };
    if (r.chance(0.6)) return overall;
    const hurdle: Cond = { op: r.pick(["gte", "gt"]), a: { op: "ref", id: "work_mark" }, b: r.chance(0.2) ? this.gap() : this.num(r.int(6, 10) * 5) };
    return { op: r.chance(0.8) ? "and" : "or", xs: r.chance(0.5) ? [overall, hurdle] : [hurdle, overall] };
  }

  /* ---- any tree the language allows ---- */

  expr(depth: number): Expr {
    const r = this.r;
    if (depth <= 0 || r.chance(0.12)) {
      return r.chance(0.6) ? { op: "ref", id: r.pick(this.numbers()).id } : r.chance(0.08) ? this.gap() : r.chance(0.06) ? this.refused() : this.num(this.any());
    }
    const down = () => this.expr(depth - 1);
    switch (r.int(0, 8)) {
      case 0: case 1: return { op: r.pick(["add", "min", "max"]), xs: Array.from({ length: r.int(1, 4) }, down) };
      case 2: return { op: "mul", xs: [down(), this.num(this.any())] };
      case 3: return { op: "mul", xs: [down(), down()] };
      case 4: return { op: "sub", a: down(), b: down() };
      case 5: return { op: "div", a: down(), by: r.pick([2, 3, 4, 7, 10, 100, 0.5, 1.25, -2]) };
      case 6: return { op: "round", x: down(), mode: r.pick(["half_up", "up", "down"]), places: r.int(0, 3) };
      default: return { op: "if", when: this.cond(Math.min(2, depth - 1)), then: down(), else: down() };
    }
  }

  cond(depth: number): Cond {
    const r = this.r;
    const status = this.fields.find((f) => f.kind === "status");
    if (depth <= 0 || r.chance(0.35)) {
      if (status?.kind === "status" && r.chance(0.4)) return { op: "is", field: status.id, value: r.pick(status.values).id };
      const f = r.pick(this.numbers());
      const at = r.pick(valuesOf(f)) as number; // on the grid, so equality really happens
      return { op: r.pick(["lt", "lte", "gt", "gte", "eq"]), a: r.chance(0.8) ? { op: "ref", id: f.id } : this.expr(1), b: r.chance(0.95) ? this.num(at) : this.gap() };
    }
    if (r.chance(0.25)) return { op: "not", x: this.cond(depth - 1) };
    return { op: r.pick(["and", "or"]), xs: Array.from({ length: r.int(1, 3) }, () => this.cond(depth - 1)) };
  }
}

/** A second reading: the same rule with one number or one boundary changed. */
export function nudge(r: Rng, root: Expr): { expr: Expr; changed: boolean } {
  const copy = structuredClone(root);
  const spots: (() => void)[] = [];
  const e = (x: Expr): void => {
    switch (x.op) {
      case "const": spots.push(() => { x.value = Number((x.value + r.pick([-5, 1, 5, 10])).toFixed(3)); }); return;
      case "add": case "mul": case "min": case "max": x.xs.forEach(e); return;
      case "sub": e(x.a); e(x.b); return;
      case "div": e(x.a); return;
      case "round": e(x.x); spots.push(() => { x.mode = x.mode === "down" ? "up" : "down"; }); return;
      case "if": c(x.when); e(x.then); e(x.else); return;
    }
  };
  const c = (x: Cond): void => {
    switch (x.op) {
      case "and": case "or": x.xs.forEach(c); return;
      case "not": c(x.x); return;
      case "is": return;
      default: {
        e(x.a); e(x.b);
        const swap = { lt: "lte", lte: "lt", gt: "gte", gte: "gt", eq: "eq" } as const;
        spots.push(() => { x.op = swap[x.op]; });
      }
    }
  };
  e(copy);
  if (!spots.length) return { expr: copy, changed: false };
  r.pick(spots)();
  return { expr: copy, changed: true };
}

export function randomStudent(r: Rng, p: Policy): Student {
  return Object.fromEntries(p.fields.map((f) => [f.id, r.pick(valuesOf(f))]));
}

/** Random students, plus students sitting on and just beside every number in the rules. */
export function studentsFor(r: Rng, p: Policy, count: number): Student[] {
  const numbers = new Set<number>();
  JSON.stringify(p.readings, (k, v) => { if (k === "value" && typeof v === "number") numbers.add(v); return v; });
  const edges = new Map(p.fields.map((f) => {
    if (f.kind !== "number") return [f.id, valuesOf(f)];
    const near = gridNear(valuesOf(f) as number[], [...numbers, f.min, f.max]);
    return [f.id, near];
  }));
  return Array.from({ length: count }, (_, i) =>
    i % 2 ? randomStudent(r, p) : Object.fromEntries(p.fields.map((f) => [f.id, r.pick(edges.get(f.id)!)])));
}

function gridNear(grid: number[], targets: number[]): number[] {
  const out = new Set<number>();
  for (const t of targets) {
    if (t < grid[0] || t > grid[grid.length - 1]) continue;
    let k = grid.findIndex((v) => v >= t);
    if (k < 0) k = grid.length - 1;
    for (const j of [k - 1, k, k + 1]) if (grid[j] !== undefined) out.add(grid[j]);
  }
  return [...out];
}
