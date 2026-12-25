/** The same invented students under the old and the new rules: who gains, who loses, and by how much. */
import type { Affected, Policy, Student, WhoPays } from "../contract";
import { cmp, format, isRefused, sub, toNumber, undecided, type Q } from "./fraction";
import type { Point } from "./evaluate";
import { matchFields } from "./match";
import { readingsOf } from "./repair";
import { Search } from "./search";
import { Runner, compareResults, decided, edges, idsIn, random, toStudent, type Result, type Space } from "./space";
import { passDiffers } from "./words";

const NO_ANSWER = "The rules do not say";
export const STUDENTS = 2000;
const PER_DOT = 20;
type Options = { seed?: number; students?: number };

/**
 * Depends only on the old rules, so both fixes meet the same students.
 * All of them when there are few enough. Otherwise up to one in ten are the ordinary
 * student and those at the edges of the old rules, so that the clearest cases are
 * always counted. The rest are spread evenly over all possible students.
 */
function pickPoints(s: Search, { seed = 1, students = STUDENTS }: Options): Point[] {
  const n = Math.max(1, Math.floor(students));
  const { axes, total } = s.space;
  if (total <= n) return evenly(s.space, total, seed);
  const seen = new Set<string>();
  const out: Point[] = [];
  const take = (x: Point): boolean => {
    const key = x.join(",");
    if (seen.has(key)) return false;
    seen.add(key);
    out.push(x);
    return true;
  };
  for (const x of corners(s).slice(0, Math.max(1, Math.floor(n / 10)))) take(x);
  for (const x of evenly(s.space, n - out.length, seed)) {
    // Someone already counted: take the next student in the list instead.
    while (!take(x.slice())) for (let i = 0; i < x.length && (x[i] = (x[i] + 1) % axes[i].size) === 0; i++);
  }
  return out;
}

/** The ordinary student in every situation, then with one field at an edge, then two. Most ordinary first. */
function corners(s: Search): Point[] {
  const { axes } = s.space;
  const situations = axes.flatMap((a, i) => (a.field.kind === "status" ? [i] : []));
  const numbers = axes.flatMap((a, i) => (a.field.kind === "number" ? [i] : []));
  const near = axes.map((a) => edges(a, s.numbers));
  let bases: Point[] = [s.start.slice()];
  for (const i of situations) {
    bases = bases.flatMap((x) => [...axes[i].field.kind === "status" ? s.byOrdinariness(i) : []].map((v) => x.map((o, k) => (k === i ? v : o)))).slice(0, 64);
  }
  const cost = (x: Point) => x.reduce((n, v, at) => n + s.costAt(at)[v], 0);
  const sorted = (list: Point[]) => list.map((x) => ({ x, c: cost(x) })).sort((a, b) => a.c - b.c).map(({ x }) => x);
  const change = (list: Point[], from: (x: Point) => number[]) =>
    list.flatMap((x) => from(x).flatMap((i) => near[i].filter((v) => v !== s.start[i]).map((v) => x.map((o, k) => (k === i ? v : o)))));
  const one = change(bases, () => numbers);
  const two = change(one, (x) => {
    const moved = numbers.find((i) => x[i] !== s.start[i])!;
    return numbers.filter((i) => i > moved);
  });
  return [...bases, ...sorted(one), ...sorted(two)];
}

/** One student from each equal slice of the whole list or, when that is far too long, an even spread over every field. */
function evenly(space: Space, n: number, seed: number): Point[] {
  const { axes, total } = space;
  // Slowest first: situations, then short ranges, so every combination of those gets its share.
  const order = axes.map((_, i) => i).sort((a, b) =>
    Number(axes[a].field.kind === "number") - Number(axes[b].field.kind === "number") || axes[a].size - axes[b].size || a - b);
  const decode = (at: number): Point => {
    const x: Point = axes.map(() => 0);
    for (let k = order.length - 1; k >= 0; k--) {
      const { size } = axes[order[k]];
      x[order[k]] = at % size;
      at = Math.floor(at / size);
    }
    return x;
  };
  if (total === n) return Array.from({ length: total }, (_, i) => decode(i));
  const next = random(seed);
  if (total <= n * 200) {
    const shift = next();
    const wide = total / n >= 20;
    return Array.from({ length: n }, (_, i) => decode(Math.min(total - 1, Math.floor(((i + (wide ? next() : shift)) * total) / n))));
  }
  const columns = axes.map(({ size }) => {
    const slots = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    return slots.map((v) => Math.floor(((v + 0.5) * size) / n));
  });
  return Array.from({ length: n }, (_, i) => columns.map((c) => c[i]));
}

/** The students whoPays counts, in the same order. */
export function whoPaysStudents(before: Policy, options: Options = {}): Student[] {
  const s = new Search(before, readingsOf(before));
  return pickPoints(s, options).map((x) => toStudent(s.space, x));
}

/** One result for all honest readings. If they disagree, the rules do not say. */
function together(runners: Runner[], x: Point): Result {
  const [a, ...rest] = runners.map((r) => r.at(x));
  const agree = rest.every((b) => decided(a) === decided(b) && (!decided(a) || (cmp(a.value, b.value) === 0 && !passDiffers([a, b]))));
  return agree ? a : { value: undecided("The rules can be read in more than one way."), pass: 0 };
}

type Row = { x: Point; was: Result; is: Result; effect: Affected["effect"] };

const print = (r: Result, other: Result) => {
  if (!decided(r)) return NO_ANSWER;
  const mark = format(r.value);
  // The same mark can still pass before and fail after.
  return decided(other) && passDiffers([r, other]) && !isRefused(r.value) ? `${mark} (${r.pass === 1 ? "pass" : "fail"})` : mark;
};

export function whoPays(before: Policy, after: Policy, options: Options = {}): WhoPays {
  const oldReadings = readingsOf(before);
  const newReadings = readingsOf(after);
  const s = new Search(before, oldReadings);
  const { space, runners: olds } = s;
  const match = matchFields(space, before, after, idsIn(oldReadings), idsIn(after.readings));
  if (typeof match === "string") throw new Error(match);
  const news = newReadings.map((r) => new Runner(space, r, match.bindings));

  const look = (x: Point): Row => {
    const was = together(olds, x);
    const is = together(news, x);
    const c = decided(was) && decided(is) ? compareResults(is, was) : null;
    return { x, was, is, effect: c === null ? "unknown" : c > 0 ? "gain" : c < 0 ? "lose" : "same" };
  };
  const show = ({ x, was, is, effect }: Row): Affected => ({ student: toStudent(space, x), before: print(was, is), after: print(is, was), effect });

  const rows = pickPoints(s, options).map(look);
  const groups = { lose: [] as Row[], gain: [] as Row[], same: [] as Row[], unknown: [] as Row[] };
  for (const r of rows) groups[r.effect].push(r);

  const bothMarks = (r: Row) => !isRefused(r.was.value) && !isRefused(r.is.value);
  const largest = (list: Row[], change: (r: Row) => Q): string | null => {
    let best: Q | null = null;
    for (const r of list) {
      if (!bothMarks(r)) continue;
      const c = change(r);
      if (c.n !== 0 && (!best || cmp(c, best) > 0)) best = c;
    }
    if (!best || cmp(best, { n: 0, d: 1, b: null }) <= 0) return null;
    return format(best) === "0" ? "less than 0.01" : format(best);
  };

  const size = (r: Row) => (bothMarks(r) ? Math.abs(toNumber(r.is.value) - toNumber(r.was.value)) : Infinity);
  /** The most ordinary of the counted students whose change is easy to see. */
  const simplest = (list: Row[]): Affected | undefined => {
    if (!list.length) return undefined;
    const top = list.reduce((m, r) => (bothMarks(r) ? Math.max(m, size(r)) : m), 0);
    const cost = (x: Point) => x.reduce((n, v, at) => n + s.costAt(at)[v], 0);
    const clear = list.filter((r) => size(r) >= Math.min(10, top / 2));
    return show(clear.reduce((a, b) => (cost(b.x) < cost(a.x) ? b : a)));
  };

  const kinds = ["lose", "gain", "same", "unknown"] as const;
  const dotCount = Math.max(1, Math.round(rows.length / PER_DOT));
  const shares = apportion(kinds.map((k) => groups[k].length), dotCount);
  const dots = kinds.flatMap((k, i) =>
    Array.from({ length: shares[i] }, (_, j) => show(groups[k][Math.floor(((j + 0.5) * groups[k].length) / shares[i])])));

  const out: WhoPays = {
    students: rows.length,
    changed: groups.gain.length + groups.lose.length,
    gain: groups.gain.length,
    lose: groups.lose.length,
    largestGain: largest(groups.gain, (r) => sub(r.is.value, r.was.value)),
    largestLoss: largest(groups.lose, (r) => sub(r.was.value, r.is.value)),
    nowRefused: rows.filter((r) => decided(r.was) && decided(r.is) && !isRefused(r.was.value) && isRefused(r.is.value)).length,
    nowAccepted: rows.filter((r) => decided(r.was) && decided(r.is) && isRefused(r.was.value) && !isRefused(r.is.value)).length,
    notCompared: groups.unknown.length,
    dots,
  };
  const gain = simplest(groups.gain);
  const loss = simplest(groups.lose);
  if (gain) out.simplestGain = gain;
  if (loss) out.simplestLoss = loss;
  return out;
}

/** Shares in proportion. A group that exists always gets a dot, so nobody who loses is hidden. */
function apportion(counts: number[], dots: number): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  const exact = counts.map((c) => (c * dots) / total);
  const out = exact.map((e, i) => (counts[i] ? Math.max(1, Math.floor(e)) : 0));
  let left = dots - out.reduce((a, b) => a + b, 0);
  const byRest = exact.map((_, i) => i).sort((a, b) => exact[b] - Math.floor(exact[b]) - (exact[a] - Math.floor(exact[a])) || a - b);
  for (const i of byRest) {
    if (left <= 0 || exact[i] < 1) continue;
    out[i]++;
    left--;
  }
  const biggest = () => out.indexOf(Math.max(...out));
  for (; left > 0; left--) out[biggest()]++;
  for (; left < 0 && out[biggest()] > 1; left++) out[biggest()]--;
  return out;
}
