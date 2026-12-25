/**
 * Exact arithmetic for the second engine. Written without looking at lib/engine.
 *
 * Fractions are kept as they fall out of the arithmetic (not reduced) and are
 * compared by cross-multiplying. They are only reduced for printing.
 */
export type Q = { readonly p: bigint; readonly q: bigint }; // q > 0

export const ZERO: Q = { p: 0n, q: 1n };

const abs = (x: bigint) => (x < 0n ? -x : x);

/** The decimal a person typed: 0.1 is one tenth, not the nearest binary float. */
export function fromNumber(x: number): Q {
  if (!Number.isFinite(x)) throw new Error(`Not a finite number: ${x}`);
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) throw new Error(`Cannot read number: ${x}`);
  const digits = BigInt(m[2] + (m[3] ?? ""));
  const shift = Number(m[4] ?? "0") - (m[3] ?? "").length;
  const signed = m[1] ? -digits : digits;
  return shift >= 0
    ? { p: signed * 10n ** BigInt(shift), q: 1n }
    : { p: signed, q: 10n ** BigInt(-shift) };
}

export const plus = (a: Q, b: Q): Q => ({ p: a.p * b.q + b.p * a.q, q: a.q * b.q });
export const minus = (a: Q, b: Q): Q => ({ p: a.p * b.q - b.p * a.q, q: a.q * b.q });
export const times = (a: Q, b: Q): Q => ({ p: a.p * b.p, q: a.q * b.q });
export function over(a: Q, b: Q): Q {
  if (b.p === 0n) throw new Error("Division by zero");
  return b.p > 0n ? { p: a.p * b.q, q: a.q * b.p } : { p: -a.p * b.q, q: a.q * -b.p };
}
export function compare(a: Q, b: Q): -1 | 0 | 1 {
  const l = a.p * b.q;
  const r = b.p * a.q;
  return l < r ? -1 : l > r ? 1 : 0;
}

/** Largest whole number not above p/q. BigInt division truncates, so fix negatives. */
function floorDiv(p: bigint, q: bigint): bigint {
  const t = p / q;
  return p % q !== 0n && p < 0n ? t - 1n : t;
}

/**
 * The contract does not say what rounding does below zero.
 *  number_line : up = towards +infinity, down = towards -infinity, half goes up.
 *  magnitude   : up = away from zero, down = towards zero, half goes away from zero.
 * For results of zero or more the two are identical.
 */
export type NegativeRounding = "number_line" | "magnitude";

export function roundTo(
  x: Q, mode: "half_up" | "up" | "down", places: number, negatives: NegativeRounding,
): Q {
  const scale = 10n ** BigInt(places);
  const flip = negatives === "magnitude" && x.p < 0n;
  const p = (flip ? -x.p : x.p) * scale;
  let whole: bigint;
  if (mode === "down") whole = floorDiv(p, x.q);
  else if (mode === "up") whole = -floorDiv(-p, x.q);
  else whole = floorDiv(2n * p + x.q, 2n * x.q);
  return { p: flip ? -whole : whole, q: scale };
}

export function lowest(x: Q): Q {
  let a = abs(x.p);
  let b = x.q;
  while (b) [a, b] = [b, a % b];
  return a === 0n ? ZERO : { p: x.p / a, q: x.q / a };
}

/** "165/2" or "70" */
export function show(x: Q): string {
  const r = lowest(x);
  return r.q === 1n ? `${r.p}` : `${r.p}/${r.q}`;
}
