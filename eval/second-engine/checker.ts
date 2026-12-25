/**
 * Brute force: the three problems, straight from their definitions in the plan
 * (section 6), with no cleverness. Used in two ways:
 *  1. to confirm that a finding's own students really show the problem;
 *  2. on small policies, to try every student and see which problems exist.
 *
 * Must never import lib/engine.
 */
import type { Field, Finding, FindingType, Policy, Student } from "../../lib/contract";
import { ALTERNATIVES, compilePolicy, DEFAULT, type Answer, type Compiled, type Convention } from "./machine";
import { compare, fromNumber, minus, over, plus, show, times, type Q } from "./rational";

type NumberField = Extract<Field, { kind: "number" }>;
type StatusField = Extract<Field, { kind: "status" }>;

/** Values min, min+step, ... up to max, computed in decimal so 0.1 steps stay exact. */
export function gridOf(f: NumberField): number[] {
  const out: number[] = [];
  const places = Math.max(...[f.min, f.step].map((x) => (String(x).split(".")[1] ?? "").length));
  for (let k = 0; ; k++) {
    const v = Number((f.min + k * f.step).toFixed(places));
    if (v > f.max) return out;
    out.push(v);
  }
}

export const valuesOf = (f: Field): (number | string)[] =>
  f.kind === "number" ? gridOf(f) : f.values.map((v) => v.id);

export const countStudents = (p: Policy) => p.fields.reduce((n, f) => n * valuesOf(f).length, 1);

export function* everyStudent(p: Policy): Generator<Student> {
  const axes = p.fields.map((f) => ({ id: f.id, values: valuesOf(f) }));
  const at = axes.map(() => 0);
  for (;;) {
    yield Object.fromEntries(axes.map((a, i) => [a.id, a.values[at[i]]]));
    let i = axes.length - 1;
    while (i >= 0 && ++at[i] === axes[i].values.length) at[i--] = 0;
    if (i < 0) return;
  }
}

/** -1: a is worse than b. Pass or fail first, then the number. null: cannot be compared. */
export function order(a: Answer, b: Answer): -1 | 0 | 1 | null {
  if (a.kind === "undecided" || b.kind === "undecided") return null;
  // Refused work is worse than any mark, even a failing one, and level with refused work.
  if (a.kind === "not_accepted" || b.kind === "not_accepted") return a.kind === b.kind ? 0 : a.kind === "not_accepted" ? -1 : 1;
  if (a.passed !== undefined && b.passed !== undefined && a.passed !== b.passed) return a.passed ? 1 : -1;
  return compare(a.value, b.value);
}

/** An unknown pass or fail cannot differ from anything: the contract says marks are still compared. */
export const sameAnswer = (a: Answer, b: Answer) => (a.kind === "undecided" ? b.kind === "undecided" : order(a, b) === 0);

export const printAnswer = (a: Answer) =>
  a.kind === "not_accepted" ? "not accepted" : a.kind === "undecided" ? `undecided (${a.why})`
    : show(a.value) + (a.passed === undefined ? "" : a.passed ? " pass" : " fail");

/** Does the reading give the answer the policy's own example states? */
function agreesWithExample(a: Answer, expected: string | number): boolean | null {
  if (a.kind === "undecided") return null;
  const text = String(expected).trim();
  const refused = /^not accepted$/i.test(text);
  if (a.kind === "not_accepted" || refused) return refused === (a.kind === "not_accepted");
  if (/^pass(ed)?$/i.test(text)) return a.passed ?? null;
  if (/^fail(ed)?$/i.test(text)) return a.passed === undefined ? null : !a.passed;
  const m = /^(-?\d+(?:\.\d+)?)\s*(?:%|percent|points)?$/i.exec(text);
  return m ? compare(a.value, fromNumber(Number(m[1]))) === 0 : null;
}

/** Readings that no example rules out. A reading that cannot be compared is kept. */
export function survivors(p: Policy, compiled = compilePolicy(p)): number[] {
  return p.readings.map((_, i) => i).filter((i) =>
    p.examples.every((ex) => {
      try { return agreesWithExample(compiled[i](ex.student), ex.expected) !== false; }
      catch { return true; } // the example does not state every field
    }));
}

/* ------------------------------ the definitions ------------------------------ */

/** `worse` is less responsible and does better. Everything but one status is equal. */
export function isConduct(p: Policy, f: Compiled, good: Student, worse: Student): boolean {
  const field = onlyDifference(p, good, worse);
  if (field?.kind !== "status") return false;
  const rank = (s: Student) => field.values.find((v) => v.id === s[field.id])?.conduct;
  const a = rank(good);
  const b = rank(worse);
  return a !== undefined && b !== undefined && b > a && order(f(worse), f(good)) === 1;
}

/** `after` is `before` moved one step the better way in one number, and it does worse. */
export function isDrop(p: Policy, f: Compiled, before: Student, after: Student): boolean {
  const field = onlyDifference(p, before, after);
  if (field?.kind !== "number" || field.better === "none") return false;
  const grid = gridOf(field);
  const from = grid.indexOf(before[field.id] as number);
  const to = grid.indexOf(after[field.id] as number);
  if (from < 0 || to < 0 || to - from !== (field.better === "up" ? 1 : -1)) return false;
  return order(f(after), f(before)) === -1;
}

export function isSplit(fs: Compiled[], s: Student): boolean {
  const known = fs.map((f) => f(s)).filter((a) => a.kind !== "undecided");
  // Every pair: "fail", "unknown" and "pass" with one mark differ only between the first and the last.
  return known.some((a, i) => known.slice(i + 1).some((b) => !sameAnswer(a, b)));
}

function onlyDifference(p: Policy, a: Student, b: Student): Field | undefined {
  const d = p.fields.filter((f) => a[f.id] !== b[f.id]);
  return d.length === 1 ? d[0] : undefined;
}

/* ------------------------------ try everyone ------------------------------ */

export type Exists = Partial<Record<FindingType, { reading?: number; students: Student[]; answers: string[] }>>;

/** One witness for each kind of problem that exists anywhere in the policy. */
export function bruteForce(p: Policy): Exists {
  const fs = compilePolicy(p);
  const alive = survivors(p, fs);
  const found: Exists = {};
  const numbers = p.fields.filter((f): f is NumberField => f.kind === "number" && f.better !== "none");
  const statuses = p.fields.filter((f): f is StatusField => f.kind === "status");
  const grids = new Map(numbers.map((f) => [f.id, gridOf(f)]));

  for (const s of everyStudent(p)) {
    if (!found.SPLIT && alive.length > 1 && isSplit(alive.map((i) => fs[i]), s)) {
      found.SPLIT = { students: [s], answers: alive.map((i) => printAnswer(fs[i](s))) };
    }
    for (const reading of alive) {
      const f = fs[reading];
      if (!found.CONDUCT) for (const field of statuses) for (const v of field.values) {
        const other = { ...s, [field.id]: v.id };
        if (isConduct(p, f, s, other)) {
          found.CONDUCT = { reading, students: [s, other], answers: [printAnswer(f(s)), printAnswer(f(other))] };
        }
      }
      if (!found.DROP) for (const field of numbers) {
        const grid = grids.get(field.id)!;
        const to = grid[grid.indexOf(s[field.id] as number) + (field.better === "up" ? 1 : -1)];
        if (to === undefined) continue;
        const other = { ...s, [field.id]: to };
        if (isDrop(p, f, s, other)) {
          found.DROP = { reading, students: [s, other], answers: [printAnswer(f(s)), printAnswer(f(other))] };
        }
      }
    }
    if (found.SPLIT && found.CONDUCT && found.DROP) break;
  }
  return found;
}

/* ------------------------------ check one finding ------------------------------ */

/** Is the printed result this answer? "82.5", "70", "Pass", "Fail", or both together. */
export function printedMatches(printed: string, a: Answer): boolean {
  if (a.kind === "not_accepted") return /^not accepted$/i.test(printed.trim());
  if (a.kind !== "value") return false;
  const under = /^less than (\d+(?:\.\d+)?)$/i.exec(printed.trim());
  if (under) return a.value.p > 0n && compare(a.value, fromNumber(Number(under[1]))) < 0;
  const word = /\b(pass|fail)/i.exec(printed)?.[1].toLowerCase();
  if (word && a.passed !== (word === "pass")) return false;
  const m = /-?\d+(?:\.\d+)?/.exec(printed.replace(/\u2212/g, "-"));
  if (!m) return word !== undefined;
  const shown = fromNumber(Number(m[0]));
  if (compare(shown, a.value) === 0) return true;
  // A result with more than three decimals may be shown shortened, with trailing zeros dropped: -65.00375 as "-65".
  // Allow one unit in the last printed place, and never more than 0.01.
  const places = (m[0].split(".")[1] ?? "").length;
  const unit: Q = { p: 1n, q: 10n ** BigInt(Math.max(2, places)) };
  const gap: Q = { p: shown.p * a.value.q - a.value.p * shown.q, q: shown.q * a.value.q };
  const size: Q = { p: gap.p < 0n ? -gap.p : gap.p, q: gap.q };
  return !shortEnough(a.value) && compare(size, unit) < 0;
}

const shortEnough = (x: Q) => (x.p * 1000n) % x.q === 0n;

export type Verdict = { ok: true } | { ok: false; why: string; /** Confirmed once this unwritten convention is changed. */ okIf?: Convention };

/** Re-derive a finding from its students alone. Labels and wording are not trusted. */
export function checkFinding(p: Policy, finding: Finding): Verdict {
  const first = checkUnder(p, finding, DEFAULT);
  if (first.ok) return first;
  const okIf = ALTERNATIVES.find((how) => checkUnder(p, finding, how).ok);
  return okIf ? { ...first, okIf } : first;
}

function checkUnder(p: Policy, finding: Finding, how: Convention): Verdict {
  const no = (why: string): Verdict => ({ ok: false, why });
  const fs = compilePolicy(p, how);
  const alive = survivors(p, fs);
  const students = finding.sides.map((s) => s.student);
  if (students.some((s) => !s)) return no("a side has no student");
  const people = students as Student[];
  for (const s of people) for (const f of p.fields) {
    if (!valuesOf(f).includes(s[f.id])) return no(`student value ${f.id}=${s[f.id]} is outside the declared values`);
  }

  if (finding.type === "SPLIT") {
    const s = people[0];
    if (people.some((o) => p.fields.some((f) => o[f.id] !== s[f.id]))) return no("a SPLIT must use one student");
    if (!isSplit(alive.map((i) => fs[i]), s)) return no("no two surviving readings give this student different results");
    const answers = alive.map((i) => fs[i](s));
    const bad = finding.sides.find((side) => !answers.some((a) => printedMatches(side.result, a)));
    return bad ? no(`no surviving reading gives "${bad.result}"`) : { ok: true };
  }

  if (finding.type === "CONDUCT" || finding.type === "DROP") {
    // The contract allows more than two sides and does not fix their order. Some pair must show the
    // problem, every side must print what the rules give, and the pair must not print the same thing.
    if (people.length < 2 || (finding.type === "DROP" && people.length > 2)) return no(`${people.length} students for a ${finding.type}`);
    const test = finding.type === "CONDUCT" ? isConduct : isDrop;
    const pairs = people.flatMap((_, i) => people.map((_, j) => [i, j] as const)).filter(([i, j]) => i !== j);
    if (pairs.some(([i, j]) => !onlyDifference(p, people[i], people[j]))) return no("two sides differ in more than one thing");
    const shows = alive.filter((r) => pairs.some(([i, j]) => test(p, fs[r], people[i], people[j])));
    const given = (r: number) => people.map((s) => printAnswer(fs[r](s))).join(" vs ");
    if (!shows.length) return no(`under no surviving reading do these students show a ${finding.type}: ${alive.map(given).join("; ")}`);
    const printed = shows.filter((r) => finding.sides.every((side, k) => printedMatches(side.result, fs[r](people[k]))));
    if (!printed.length) return no(`printed results ${finding.sides.map((x) => x.result).join(" / ")} are not what the rules give: ${shows.map(given).join("; ")}`);
    const visible = printed.some((r) => pairs.some(([i, j]) => test(p, fs[r], people[i], people[j]) && finding.sides[i].result !== finding.sides[j].result));
    return visible ? { ok: true } : no(`both sides print "${finding.sides[0].result}", so nobody can see the problem`);
  }
  return no(`searchPolicy should not return ${finding.type}`);
}

/* ------------------------------ the sums it prints ------------------------------ */

/** shortened_input: right only because a number in the sum was itself printed shortened, as in 3333.33 x 0.1425 = 475. */
export type StepCheck = "right" | "shortened_input" | "wrong" | "not_a_sum";

/**
 * "Lines a person can add up by hand", added up. Reads "5 x 1 = 5",
 * "The higher of 0 and 47.5 is 47.5" and "52.5 rounded up is 53".
 * A result with decimals may be shortened, so it may be off by one in its last place.
 */
export function checkStep(line: string): StepCheck {
  const num = "\\(?-?\\d+(?:\\.\\d+)?\\)?";
  const read = (s: string) => fromNumber(Number(s.replace(/[()]/g, "")));
  const text = line.replace(/\u2212/g, "-").replace(/%/g, "").trim();
  let inputs: string[];
  let right: string;
  let work: (v: Q[]) => Q;
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^(${num}(?: [-+\u00d7\u00f7] ${num})+) [=\u2248] (${num})$`).exec(text))) {
    right = m[2];
    const t = m[1].split(" ");
    inputs = t.filter((_, i) => i % 2 === 0);
    const signs = t.filter((_, i) => i % 2 === 1);
    if (signs.some((o, i) => o === "\u00f7" && read(inputs[i + 1]).p === 0n)) return "wrong";
    work = (v) => {
      const sums: Q[] = [v[0]];
      signs.forEach((o, i) => {
        if (o === "+") sums.push(v[i + 1]);
        else if (o === "-") sums.push(minus(fromNumber(0), v[i + 1]));
        else sums.push((o === "\u00d7" ? times : over)(sums.pop()!, v[i + 1]));
      });
      return sums.reduce(plus);
    };
  } else if ((m = new RegExp(`^The (higher|highest|lower|lowest) of (.+) (?:is|\u2248|is about) (${num})$`).exec(text))) {
    right = m[3];
    const sign = m[1].startsWith("h") ? 1 : -1;
    inputs = m[2].split(/, | and /);
    if (inputs.some((x) => !new RegExp(`^${num}$`).test(x))) return "not_a_sum";
    work = (v) => v.reduce((a, b) => (compare(a, b) === sign ? a : b));
  } else return "not_a_sum";

  const decimals = (x: string) => (x.replace(/[()]/g, "").split(".")[1] ?? "").length;
  const unit = (places: number): Q => ({ p: 1n, q: 10n ** BigInt(places) });
  const said = read(right);
  // With "about equal", numbers are cut to two or three places and trailing zeros are dropped, so 62.9 may be 62.904.
  const about = text.includes("\u2248") || text.includes("is about");
  const slack = about ? unit(2) : decimals(right) ? unit(decimals(right)) : fromNumber(0);
  const values = inputs.map(read);
  const exact = work(values);
  if (compare(exact, said) === 0) return "right";
  if ((about || decimals(right)) && compare(exact, minus(said, slack)) > 0 && compare(exact, plus(said, slack)) < 0) return "right";

  // Try every input with two or more decimals one unit lower and higher. Is the printed result in between?
  let options: Q[][] = [[]];
  inputs.forEach((x, i) => {
    const u = unit(about ? Math.max(2, decimals(x)) : decimals(x));
    const near = decimals(x) >= (about ? 1 : 2) ? [minus(values[i], u), values[i], plus(values[i], u)] : [values[i]];
    options = options.flatMap((o) => near.map((n) => [...o, n]));
  });
  const reach = options.flatMap((o) => { try { return [work(o)]; } catch { return []; } });
  return reach.some((x) => compare(x, plus(said, slack)) <= 0) && reach.some((x) => compare(x, minus(said, slack)) >= 0) ? "shortened_input" : "wrong";
}
