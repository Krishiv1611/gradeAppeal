/** What the rules give one student the visitor has made up. Code only, no AI. */
import { evaluateReading } from "@/lib/engine";
import type { Field, Outcome, Policy, Span, Student } from "@/lib/contract";

/** The quantities the rules really look at. Moving any other one would do nothing. */
export function usedFields(policy: Policy): Field[] {
  const used = new Set<string>();
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== "object") return;
    if ("op" in x && x.op === "ref" && "id" in x) used.add(String(x.id));
    if ("op" in x && x.op === "is" && "field" in x) used.add(String(x.field));
    Object.values(x).forEach(walk);
  };
  walk(policy.readings.map((r) => [r.result, r.passed]));
  return policy.fields.filter((f) => used.has(f.id));
}

export type Try = {
  /** Every different result the readings give, usually one. */
  results: { text: string; letter?: string }[];
  /** The exact words behind them. */
  spans: Span[];
  steps: string[];
};

const words = (o: Outcome) => (o.kind === "undecided" ? "The rules don't say" : o.text);

export function tryStudent(policy: Policy, student: Student): Try {
  const outcomes = policy.readings.map((r) => evaluateReading(policy, r, student));
  const seen = new Map<string, Outcome>();
  for (const o of outcomes) if (!seen.has(words(o))) seen.set(words(o), o);
  const kept = [...seen.values()];
  const spans = kept.flatMap((o) => (o.kind === "undecided" ? (o.span ? [o.span] : []) : o.spans));
  return {
    results: kept.map((o) => {
      const letter = o.kind === "value" ? letterFor(policy, Number(o.value.n) / Number(o.value.d)) : undefined;
      return { text: words(o), ...(letter ? { letter } : {}) };
    }),
    spans: spans.filter((s, i) => spans.findIndex((t) => t.start === s.start && t.end === s.end) === i),
    steps: kept.length === 1 && kept[0]?.kind !== "undecided" ? (kept[0]?.steps ?? []) : [],
  };
}

/** Only from a scale the policy prints. Never a usual one. */
function letterFor(policy: Policy, mark: number): string | undefined {
  return [...(policy.scale ?? [])].sort((a, b) => b.min - a.min).find((band) => mark >= band.min)?.letter;
}
