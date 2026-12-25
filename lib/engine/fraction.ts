/**
 * Exact fractions. Small values use plain integers for speed; anything that
 * would leave the safe integer range moves to BigInt, so nothing is ever rounded.
 */
import type { Frac, Span } from "../contract";

export type Q = { n: number; d: number; b: Frac | null; why?: string; span?: Span };
/** d === 0 marks "the rules do not say". It carries the reason. */
export type Undecided = Q & { why: string };

const safe = Number.isSafeInteger;

export function undecided(why: string, span?: Span): Undecided {
  return { n: 0, d: 0, b: null, why, span };
}
/** d === -1 marks refused work: no mark at all, below every number, equal only to itself. */
export function notAccepted(span?: Span): Q {
  return { n: 0, d: -1, b: null, span };
}
export const isRefused = (q: Q): boolean => q.d === -1;
export const NOT_ACCEPTED = "Not accepted";
export const isUndecided = (q: Q): q is Undecided => q.d === 0;

function small(n: number, d: number): Q {
  if (d !== 1) {
    let a = n < 0 ? -n : n;
    let c = d;
    while (c !== 0) {
      const t = a % c;
      a = c;
      c = t;
    }
    if (a > 1) {
      n /= a;
      d /= a;
    }
  }
  return { n: n + 0, d, b: null };
}

function big(n: bigint, d: bigint): Q {
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let a = n < 0n ? -n : n;
  let c = d;
  while (c !== 0n) [a, c] = [c, a % c];
  if (a > 1n) {
    n /= a;
    d /= a;
  }
  const sn = Number(n);
  const sd = Number(d);
  if (safe(sn) && safe(sd)) return { n: sn, d: sd, b: null };
  return { n: Number.NaN, d: 1, b: { n, d } };
}

export function toFrac(q: Q): Frac {
  return q.b ?? { n: BigInt(q.n), d: BigInt(q.d) };
}

/** From the decimal digits a person typed: 0.4 is 2/5, not the nearest binary number. */
export function fromNumber(v: number): Q {
  if (!Number.isFinite(v)) throw new Error(`Not a number the rules can use: ${v}`);
  if (safe(v)) return { n: v + 0, d: 1, b: null };
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));
  if (!m) throw new Error(`Not a number the rules can use: ${v}`);
  const digits = m[3] ?? "";
  const exp = Number(m[4] ?? 0) - digits.length;
  const n = BigInt(m[1] + m[2] + digits);
  return exp >= 0 ? big(n * 10n ** BigInt(exp), 1n) : big(n, 10n ** BigInt(-exp));
}

export function add(a: Q, b: Q): Q {
  if (a.d < 0) return a;
  if (b.d < 0) return b;
  if (!a.b && !b.b) {
    if (a.d === b.d) {
      const n = a.n + b.n;
      if (safe(n)) return small(n, a.d);
    } else {
      const x = a.n * b.d;
      const y = b.n * a.d;
      const d = a.d * b.d;
      if (safe(x) && safe(y) && safe(d) && safe(x + y)) return small(x + y, d);
    }
  }
  const p = toFrac(a);
  const q = toFrac(b);
  return big(p.n * q.d + q.n * p.d, p.d * q.d);
}

export function neg(a: Q): Q {
  if (a.d < 0) return a;
  return a.b ? big(-a.b.n, a.b.d) : { n: -a.n + 0, d: a.d, b: null };
}
export const sub = (a: Q, b: Q): Q => add(a, neg(b));

export function mul(a: Q, b: Q): Q {
  if (a.d < 0) return a;
  if (b.d < 0) return b;
  if (!a.b && !b.b) {
    const n = a.n * b.n;
    const d = a.d * b.d;
    if (safe(n) && safe(d)) return small(n, d);
  }
  const p = toFrac(a);
  const q = toFrac(b);
  return big(p.n * q.n, p.d * q.d);
}

export function inverse(a: Q): Q {
  const p = toFrac(a);
  if (p.n === 0n) throw new Error("Cannot divide by zero");
  return big(p.d, p.n);
}

export function cmp(a: Q, b: Q): number {
  if (a.d < 0 || b.d < 0) return a.d === b.d ? 0 : a.d < 0 ? -1 : 1;
  if (!a.b && !b.b) {
    if (a.d === b.d) return a.n < b.n ? -1 : a.n > b.n ? 1 : 0;
    const x = a.n * b.d;
    const y = b.n * a.d;
    if (safe(x) && safe(y)) return x < y ? -1 : x > y ? 1 : 0;
  }
  const p = toFrac(a);
  const q = toFrac(b);
  const x = p.n * q.d;
  const y = q.n * p.d;
  return x < y ? -1 : x > y ? 1 : 0;
}

function floorBig(f: Frac): bigint {
  const t = f.n / f.d;
  return f.n < 0n && t * f.d !== f.n ? t - 1n : t;
}

const HALF: Q = { n: 1, d: 2, b: null };

export function round(q: Q, mode: "half_up" | "up" | "down", places: number): Q {
  if (q.d < 0) return q;
  const scale = fromNumber(10 ** places);
  const x = mul(q, scale);
  let whole: bigint;
  if (mode === "down") whole = floorBig(toFrac(x));
  else if (mode === "up") whole = -floorBig(toFrac(neg(x)));
  else whole = floorBig(toFrac(add(x, HALF)));
  return big(whole, toFrac(scale).n);
}

/** Only for sizes and sorting. Refused work counts as nothing here. */
export function toNumber(q: Q): number {
  if (q.d < 0) return 0;
  return q.b ? Number(q.b.n) / Number(q.b.d) : q.n / q.d;
}

/** Digits needed to write the value out in full, or null if they never end. */
function decimalsNeeded(q: Q): number | null {
  let d = toFrac(q).d;
  let twos = 0;
  let fives = 0;
  for (; d % 2n === 0n; d /= 2n) twos++;
  for (; d % 5n === 0n; d /= 5n) fives++;
  return d === 1n ? Math.max(twos, fives) : null;
}

export function formatAt(q: Q, places: number): string {
  if (q.d < 0) return NOT_ACCEPTED;
  const scaled = toFrac(mul(round(q, "half_up", places), fromNumber(10 ** places))).n;
  const minus = scaled < 0n;
  const s = (minus ? -scaled : scaled).toString().padStart(places + 1, "0");
  const whole = places ? s.slice(0, -places) : s;
  const rest = places ? s.slice(-places).replace(/0+$/, "") : "";
  return (minus ? "-" : "") + whole + (rest ? "." + rest : "");
}

/** Written in full up to four decimals, otherwise to two. */
export function format(q: Q): string {
  if (q.d < 0) return NOT_ACCEPTED;
  const need = decimalsNeeded(q);
  return formatAt(q, need !== null && need <= 4 ? need : 2);
}
/** For a line of working. Two places would print a small number as 0, and nobody could follow the next line. */
export function formatStep(q: Q): string {
  const text = format(q);
  return text === "0" ? formatAt(q, 4) : text;
}
export function isShownExactly(q: Q): boolean {
  if (q.d < 0) return true;
  const need = decimalsNeeded(q);
  return need !== null && need <= 4;
}
