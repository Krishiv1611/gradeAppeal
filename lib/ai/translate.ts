/**
 * Prose to the typed policy language. Vocabulary first, then three
 * translations at once. Code owns `work_mark` and `days_late`, builds the tree from the
 * model's flat list, and decides whether two of them agree by working
 * out many students with both, never by comparing their text.
 */
import { z } from "zod";
import {
  AiNodeSchema,
  PolicySchema,
  type AiNode,
  type Cond,
  type EngineApi,
  type Expr,
  type Field,
  type GradeBand,
  type Outcome,
  type Policy,
  type Reading,
  type Span,
  type Student,
} from "@/lib/contract";
import { AiError, BadOutput, type Ask } from "./client";
import { EVERYONE, translatePrompt, vocabularyPrompt, type Scope } from "./prompts";
import { locate, overlaps, uniqueSpans, type Range, type Source } from "./spans";

export type Evaluate = EngineApi["evaluateReading"];

/** Vocabulary, three translations, one spare for a retry. */
export const TRANSLATE_CALLS = 5;

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

type NumberField = Extract<Field, { kind: "number" }>;

const WORK_MARK: NumberField = {
  id: "work_mark", kind: "number", label: "Marks the work earned", unit: "points",
  min: 0, max: 100, step: 1, better: "up",
};
const DAYS_LATE: NumberField = {
  id: "days_late", kind: "number", label: "Days late", unit: "days",
  min: 0, max: 10, step: 1, better: "down",
};
const OWNED = new Set([WORK_MARK.id, DAYS_LATE.id]);

const VocabularyReply = z.object({
  text_kind: z.enum(["grading_rules", "other_language", "not_rules"]),
  scope: z.enum(["work", "course"]),
  fields: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      min: z.number(),
      max: z.number(),
      step: z.number(),
      better: z.enum(["up", "down", "none"]),
      quote: z.string().nullable(),
    }),
  ),
  status: z
    .object({
      values: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          conduct: z.number().nullable(),
          quote: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
  scale: z
    .array(z.object({ letter: z.string(), min: z.number(), passes: z.boolean().nullable(), quote: z.string() }))
    .nullable(),
});

export type Vocabulary =
  | { kind: "grading_rules"; scope: Scope; fields: Field[]; scale?: GradeBand[] }
  | { kind: "other_language" | "not_rules" };

const ID = /^[a-z][a-z0-9_]{0,39}$/;

function unitOf(label: string, max: number): NumberField["unit"] {
  if (/\b(?:days?)\b/i.test(label)) return "days";
  if (/\bpoints?\b/i.test(label)) return "points";
  if (/%|percent|average|grade|mark|score/i.test(label) || max === 100) return "percent";
  return "count";
}

/**
 * The policy's own grading scale. One bad line drops the whole scale, because
 * a scale with a hole in it gives wrong letters. A scale is never completed.
 */
function readScale(source: Source, lines: z.infer<typeof VocabularyReply>["scale"], last: boolean): GradeBand[] | undefined {
  if (!lines || lines.length === 0) return undefined;
  const refuse = (why: string): undefined => {
    if (!last) throw new BadOutput(why);
    return undefined;
  };
  const lowest = Math.min(...lines.map((l) => l.min));
  const speaksOfPassing = /\b(?:pass|fail)/i.test(source.shown);
  const bands: GradeBand[] = [];
  for (const { letter, min, passes, quote } of lines) {
    const hit = locate(source, quote);
    if (!hit.ok) return hit.reason === "ambiguous" ? undefined : refuse("scale is not in the text");
    const line = { original: hit.span.quote, shown: hit.span.quote };
    // Both the letter and the number must be printed there. "Below 60" is the one line that starts at 0.
    const printed = (words: string) => {
      const at = locate(line, words);
      return at.ok || at.reason === "ambiguous";
    };
    if (!printed(letter) || !(printed(String(min)) || (min === 0 && min === lowest))) return refuse("scale was changed");
    bands.push({
      letter: letter.trim(),
      min,
      ...(passes !== null && speaksOfPassing ? { passes } : {}),
      span: hit.span,
    });
  }
  const unique = (xs: unknown[]) => new Set(xs).size === xs.length;
  if (bands.length < 2 || !unique(bands.map((b) => b.letter)) || !unique(bands.map((b) => b.min))) {
    return refuse("scale does not hold together");
  }
  return bands.sort((a, b) => b.min - a.min);
}

/** The old scale in a rewritten text, if every line of it is still printed word for word. */
export function carryScale(source: Source, scale: GradeBand[] | undefined): GradeBand[] | undefined {
  const bands = scale?.flatMap((band) => {
    const hit = locate(source, band.span.quote);
    return hit.ok ? [{ ...band, span: hit.span }] : [];
  });
  return bands && bands.length === scale?.length ? bands : undefined;
}

export async function readVocabulary(source: Source, ask: Ask): Promise<Vocabulary> {
  return ask({
    ...vocabularyPrompt(source.shown),
    parse: (raw, last): Vocabulary => {
      const reply = VocabularyReply.parse(raw);
      if (reply.text_kind !== "grading_rules") return { kind: reply.text_kind };

      // The span if the words are there once. Invented words are refused, then dropped.
      const spanOf = (quote: string | null): { span?: Span } => {
        if (quote === null) return {};
        const hit = locate(source, quote);
        if (hit.ok) return { span: hit.span };
        if (hit.reason !== "ambiguous" && !last) throw new BadOutput("quote is not in the text");
        return {};
      };

      if (reply.fields.length > 7) throw new BadOutput("too many quantities");
      const fields: Field[] = [];
      const listed = new Set(reply.fields.map((f) => f.id));
      if (reply.scope === "work" || listed.has(WORK_MARK.id)) fields.push(WORK_MARK);
      if (listed.has(DAYS_LATE.id)) fields.push(DAYS_LATE);
      for (const f of reply.fields) {
        if (OWNED.has(f.id)) continue;
        const { id, min, max, step, better } = f;
        const label = f.label.trim();
        if (!ID.test(id) || id === "status" || label === "") throw new BadOutput("bad quantity");
        if (!(min < max) || !(step > 0) || step > max - min) {
          if (last) continue;
          throw new BadOutput("bad range");
        }
        fields.push({ id, kind: "number", label, unit: unitOf(label, max), min, max, step, better, ...spanOf(f.quote) });
      }
      const values = reply.status?.values ?? [];
      if (values.some((v) => !ID.test(v.id) || v.label.trim() === "")) throw new BadOutput("bad status");
      // Being excused is not worse behaviour than being there. Code decides that, not the model.
      const best = Math.min(...values.flatMap((v) => v.conduct ?? []));
      const isExcused = (v: { id: string; label: string }) =>
        [v.id.replace(/_/g, " "), v.label].some((s) => /\bexcused\b/i.test(s)) &&
        ![v.id.replace(/_/g, " "), v.label].some((s) => /\b(?:un-?|not |un )excused\b|\bno(?:t| )\w* ?excuse/i.test(s));
      if (values.length > 1) {
        fields.push({
          id: "status",
          kind: "status",
          label: "Situation",
          values: values.map((v) => ({
            id: v.id,
            label: v.label.trim(),
            ...(v.conduct === null ? {} : { conduct: isExcused(v) ? best : v.conduct }),
            ...spanOf(v.quote),
          })),
        });
      }
      const ids = [...fields.map((f) => f.id), ...values.map((v) => `status=${v.id}`)];
      if (new Set(ids).size !== ids.length) throw new BadOutput("duplicate id");
      const scale = readScale(source, reply.scale, last);
      return { kind: "grading_rules", scope: reply.scope, fields, ...(scale ? { scale } : {}) };
    },
  });
}

/* ------------------------------------------------------------------ */
/* Flat list to tree                                                   */
/* ------------------------------------------------------------------ */

const MAX_TREE_NODES = 3_000;
const CONDITIONS = new Set<AiNode["op"]>(["lt", "lte", "gt", "gte", "eq", "is", "and", "or", "not"]);

/** 0.3333 stands for a third: the contract's flat list has no divide, and fractions must be exact. */
function constant(value: number, extra: { span?: Span; assumed?: true }): Expr {
  if (!Number.isInteger(value) && /\.\d{4,}/.test(String(value))) {
    for (const by of [3, 6, 7, 9, 11, 12]) {
      const top = Math.round(value * by);
      if (top !== 0 && Math.abs(value - top / by) < 6e-5) {
        return { op: "div", a: { op: "const", value: top, ...extra }, by };
      }
    }
  }
  return { op: "const", value, ...extra };
}

/** 0.01 or 100 in a product is how percent works. That is not assumed about the policy. */
function plain(e: Expr, arithmetic: number[]): Expr {
  return e.op === "const" && e.assumed && arithmetic.includes(e.value) ? { op: "const", value: e.value } : e;
}

/** Builds trees from the model's list. Throws BadOutput on anything that doesn't fit. */
export class TreeBuilder {
  /** Every quoted cause that a built tree really uses. */
  readonly used: Span[] = [];
  private readonly nodes = new Map<string, AiNode>();
  private built = 0;

  constructor(
    list: AiNode[],
    private readonly source: Source,
    private readonly fields: Field[],
    /** On the last try a bad quote on a non-number is dropped instead of refused. */
    private readonly last: boolean,
  ) {
    for (const node of list) {
      if (node.id === "" || this.nodes.has(node.id)) throw new BadOutput("duplicate node id");
      this.nodes.set(node.id, node);
    }
  }

  expr(id: string, path: string[] = [], near?: Range): Expr {
    const { node, args, span, inside } = this.open(id, path, near);
    const next = [...path, id];
    const sub = (i: number) => this.expr(args[i] ?? "", next, inside);
    switch (node.op) {
      case "const": {
        this.arity(node, 0);
        if (node.value === null) throw new BadOutput("number is missing");
        const quoted = node.quote !== null && node.quote.trim() !== "";
        // A number either comes from the text or is marked as assumed.
        return constant(node.value, span ? { span } : quoted ? {} : { assumed: true });
      }
      case "ref":
        this.arity(node, 0);
        if (!this.fields.some((f) => f.kind === "number" && f.id === node.ref)) throw new BadOutput("unknown quantity");
        return { op: "ref", id: node.ref as string };
      case "add":
      case "mul":
      case "min":
      case "max":
        if (args.length < 1) throw new BadOutput("wrong number of parts");
        return { op: node.op, xs: args.map((_, i) => (node.op === "mul" ? plain(sub(i), [0.01, 1, 100]) : sub(i))) };
      case "sub":
        this.arity(node, 2);
        return { op: "sub", a: plain(sub(0), [1]), b: sub(1) };
      case "if":
        this.arity(node, 3);
        return { op: "if", when: this.cond(args[0] ?? "", next, inside), then: sub(1), else: sub(2) };
      case "round": {
        this.arity(node, 1);
        const mode = z.enum(["half_up", "up", "down"]).safeParse(node.ref);
        const places = z.number().int().min(0).max(6).safeParse(node.value ?? 0);
        if (!mode.success || !places.success) throw new BadOutput("bad rounding");
        return { op: "round", x: sub(0), mode: mode.data, places: places.data };
      }
      case "not_accepted":
        this.arity(node, 0);
        // Refusing work is a strong claim. The rules must say it.
        if (!node.quote?.trim()) throw new BadOutput("a refusal without its words");
        return { op: "not_accepted", ...(span ? { span } : {}) };
      case "undecided":
        return {
          op: "undecided",
          why: node.ref?.trim().slice(0, 200) || "The rules don't say.",
          ...(span ? { span } : {}),
        };
      default:
        throw new BadOutput("a condition where a number belongs");
    }
  }

  cond(id: string, path: string[] = [], near?: Range): Cond {
    const { node, args, inside } = this.open(id, path, near);
    const next = [...path, id];
    if (!CONDITIONS.has(node.op)) throw new BadOutput("a number where a condition belongs");
    switch (node.op) {
      case "lt":
      case "lte":
      case "gt":
      case "gte":
      case "eq":
        this.arity(node, 2);
        // "More than 0 days late" is what late means, not something assumed.
        return {
          op: node.op,
          a: plain(this.expr(args[0] ?? "", next, inside), [0]),
          b: plain(this.expr(args[1] ?? "", next, inside), [0]),
        };
      case "and":
      case "or":
        if (args.length < 1) throw new BadOutput("wrong number of parts");
        return { op: node.op, xs: args.map((a) => this.cond(a, next, inside)) };
      case "not":
        this.arity(node, 1);
        return { op: "not", x: this.cond(args[0] ?? "", next, inside) };
      default: {
        this.arity(node, 0);
        const [field = "", value = "", ...rest] = (node.ref ?? "").split("=").map((s) => s.trim());
        const known = this.fields.some((f) => f.kind === "status" && f.id === field && f.values.some((v) => v.id === value));
        if (!known || rest.length > 0) throw new BadOutput("unknown situation");
        return { op: "is", field, value };
      }
    }
  }

  private open(id: string, path: string[], near?: Range) {
    const node = this.nodes.get(id);
    if (!node) throw new BadOutput("a part is missing");
    if (path.includes(id)) throw new BadOutput("the parts go in a circle");
    this.built += 1;
    if (this.built > MAX_TREE_NODES || path.length > 60) throw new BadOutput("too big");
    const span = this.quoted(node, near);
    if (span) this.used.push(span);
    return { node, args: node.args, span, inside: span ?? near };
  }

  /** Words that occur twice are placed only if the parent's words settle which one is meant. */
  private quoted(node: AiNode, near?: Range): Span | undefined {
    if (node.quote === null || node.quote.trim() === "") return undefined;
    const hit = locate(this.source, node.quote);
    if (hit.ok) return hit.span;
    if (hit.reason === "ambiguous") {
      const inside = near && locate(this.source, node.quote, { within: near });
      return inside?.ok ? inside.span : undefined;
    }
    if (!this.last || node.op === "const" || node.op === "not_accepted") throw new BadOutput("quote is not in the text");
    return undefined;
  }

  private arity(node: AiNode, n: number): void {
    if (node.args.length !== n) throw new BadOutput("wrong number of parts");
  }
}

/* ------------------------------------------------------------------ */
/* One translation                                                     */
/* ------------------------------------------------------------------ */

const TranslationReply = z.object({
  nodes: z.array(AiNodeSchema).max(400),
  readings: z
    .array(
      z.object({
        label: z.string(),
        because: z.array(z.string()),
        roots: z.array(z.object({ status: z.string(), node: z.string() })),
        passed: z.string().nullable(),
      }),
    )
    .min(1)
    .max(4),
  examples: z.array(
    z.object({
      quote: z.string(),
      values: z.array(z.object({ id: z.string(), value: z.string() })),
      expected: z.string(),
    }),
  ),
  not_modelled: z.array(z.object({ quote: z.string(), why: z.string() })),
});
type TranslationReply = z.infer<typeof TranslationReply>;

export type Translation = {
  policy: Policy;
  /** Words the reading really uses, for the coverage list. */
  evidence: Span[];
};

/** A worked example as a typed student, or null if any part doesn't fit the vocabulary. */
function typedExample(source: Source, fields: Field[], item: TranslationReply["examples"][number]) {
  const hit = locate(source, item.quote);
  if (!hit.ok) return null;
  const printed = locate(source, item.expected, { within: hit.span });
  if (!printed.ok && printed.reason !== "ambiguous") return null;
  const student: Student = {};
  for (const field of fields) {
    const raw = item.values.find((v) => v.id === field.id)?.value.trim();
    if (!raw) return null;
    if (field.kind === "status") {
      if (!field.values.some((v) => v.id === raw)) return null;
      student[field.id] = raw;
    } else {
      const n = Number(raw.replace(/%$/, ""));
      if (!Number.isFinite(n) || n < field.min || n > field.max) return null;
      student[field.id] = n;
    }
  }
  const n = Number(item.expected.trim().replace(/\s*(?:%|points?|marks?)$/i, ""));
  if (item.expected.trim() === "" || !Number.isFinite(n)) return null;
  return { span: hit.span, student, expected: n };
}

function buildPolicy(source: Source, fields: Field[], reply: TranslationReply, last: boolean): Translation {
  const status = fields.find((f) => f.kind === "status");
  const wanted = status ? status.values.map((v) => v.id) : [EVERYONE];
  const trees = new TreeBuilder(reply.nodes, source, fields, last);
  const evidence: Span[] = fields.flatMap((f) => [
    ...(f.span ? [f.span] : []),
    ...(f.kind === "status" ? f.values.flatMap((v) => (v.span ? [v.span] : [])) : []),
  ]);

  const readings = reply.readings.map((r, index): Reading => {
    const roots = new Map(r.roots.map((x) => [x.status, x.node]));
    if (roots.size !== r.roots.length || roots.size !== wanted.length || wanted.some((w) => !roots.has(w))) {
      throw new BadOutput("a situation has no result, or two");
    }
    const parts = wanted.map((id) => ({ id, result: trees.expr(roots.get(id) ?? "") }));
    const final = parts[parts.length - 1];
    if (!final) throw new BadOutput("no result");
    const result = parts.slice(0, -1).reduceRight<Expr>(
      (otherwise, p) => ({ op: "if", when: { op: "is", field: "status", value: p.id }, then: p.result, else: otherwise }),
      final.result,
    );
    const because = r.because.flatMap((quote) => {
      const hit = locate(source, quote);
      if (hit.ok) return [hit.span];
      if (hit.reason === "missing" && !last) throw new BadOutput("quote is not in the text");
      return [];
    });
    return {
      id: `reading-${index + 1}`,
      label: r.label.trim().slice(0, 120) || `Reading ${index + 1}`,
      because: uniqueSpans(because),
      result,
      ...(r.passed === null ? {} : { passed: trees.cond(r.passed) }),
    };
  });
  evidence.push(...trees.used, ...readings.flatMap((r) => r.because));

  const policy = PolicySchema.parse({
    fields,
    readings,
    examples: reply.examples.flatMap((e) => typedExample(source, fields, e) ?? []),
    notModelled: reply.not_modelled.flatMap((n) => {
      const hit = locate(source, n.quote);
      return hit.ok ? [{ span: hit.span, why: n.why.trim().slice(0, 200) || "Left out of this reading." }] : [];
    }),
  });
  return { policy, evidence: uniqueSpans(evidence) };
}

export async function translateOnce(
  source: Source,
  scope: Scope,
  fields: Field[],
  ask: Ask,
  signal?: AbortSignal,
): Promise<Translation> {
  return ask({
    signal,
    ...translatePrompt(source.shown, scope, fields),
    parse: (raw, last) => buildPolicy(source, fields, TranslationReply.parse(raw), last),
  });
}

/* ------------------------------------------------------------------ */
/* Agreement                                                           */
/* ------------------------------------------------------------------ */

function numbersIn(x: unknown, out: Set<number>): Set<number> {
  if (Array.isArray(x)) x.forEach((y) => numbersIn(y, out));
  else if (x && typeof x === "object") {
    if ("op" in x && x.op === "const" && "value" in x && typeof x.value === "number") out.add(x.value);
    Object.values(x).forEach((y) => numbersIn(y, out));
  }
  return out;
}

function randomFrom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Values either side of every number in the rules, the ends, and a spread. Same list every time. */
export function sampleStudents(policies: Policy[], limit = 1_200): Student[] {
  const fields = policies[0]?.fields ?? [];
  const constants = [...numbersIn(policies.map((p) => p.readings), new Set())];
  const options = fields.map((f): (number | string)[] => {
    if (f.kind === "status") return f.values.map((v) => v.id);
    const last = Math.floor((f.max - f.min) / f.step + 1e-9);
    const snap = (x: number) => Math.min(last, Math.max(0, Math.round((x - f.min) / f.step)));
    const steps = new Set([0, 1, last - 1, last, ...[0.25, 0.5, 0.7, 0.85].map((q) => Math.round(last * q))].filter((k) => k >= 0));
    for (const c of constants) for (const d of [-1, 0, 1]) if (c >= f.min && c <= f.max) steps.add(snap(c + d * f.step));
    return [...steps].sort((a, b) => a - b).map((k) => Number((f.min + k * f.step).toFixed(6)));
  });
  const total = options.reduce((n, o) => n * o.length, 1);
  const pick = (indexes: number[]): Student =>
    Object.fromEntries(fields.map((f, i) => [f.id, options[i]?.[indexes[i] ?? 0] ?? 0]));
  if (total <= limit) {
    return Array.from({ length: total }, (_, n) => {
      let rest = n;
      return pick(options.map((o) => { const i = rest % o.length; rest = Math.floor(rest / o.length); return i; }));
    });
  }
  const random = randomFrom(20251226);
  return Array.from({ length: limit }, () => pick(options.map((o) => Math.floor(random() * o.length))));
}

const outcomeKey = (o: Outcome) =>
  o.kind !== "value" ? o.kind : `${o.value.n}/${o.value.d}|${o.passed ?? "-"}`;

const outcomes = (policy: Policy, student: Student, evaluate: Evaluate) =>
  [...new Set(policy.readings.map((r) => outcomeKey(evaluate(policy, r, student))))].sort().join(" ");

export function sameOnManyStudents(a: Policy, b: Policy, evaluate: Evaluate): boolean {
  return sampleStudents([a, b]).every((s) => outcomes(a, s, evaluate) === outcomes(b, s, evaluate));
}

/** The reason, if no student in the sample gets any result at all. */
export function neverDecided(policy: Policy, evaluate: Evaluate): { why: string; span?: Span } | null {
  let gap: { why: string; span?: Span } | null = null;
  for (const student of sampleStudents([policy], 300)) {
    for (const reading of policy.readings) {
      const o = evaluate(policy, reading, student);
      if (o.kind !== "undecided") return null;
      gap ??= { why: o.why, ...(o.span ? { span: o.span } : {}) };
    }
  }
  return gap;
}

/* ------------------------------------------------------------------ */
/* Three at once, until two agree                                      */
/* ------------------------------------------------------------------ */

export type AgreedTranslation = Translation & { agreed: boolean };

/**
 * Three independent translations. As soon as two of them give every student the
 * same results, that pair is the reading and the third is dropped. If no two
 * agree, the first one is returned and marked as not agreed.
 */
export async function translateAgreed(
  source: Source,
  scope: Scope,
  fields: Field[],
  ask: Ask,
  evaluate: Evaluate,
): Promise<AgreedTranslation> {
  const enough = new AbortController();
  const arrived: Translation[] = [];
  const failures: unknown[] = [];
  const pair = await new Promise<[Translation, Translation] | null>((resolve) => {
    let left = 3;
    const settled = () => {
      left -= 1;
      if (left === 0) resolve(null);
    };
    for (let i = 0; i < 3; i += 1) {
      translateOnce(source, scope, fields, ask, enough.signal)
        .then((next) => {
          const twin = arrived.find((t) => sameOnManyStudents(t.policy, next.policy, evaluate));
          arrived.push(next);
          if (twin) resolve([twin, next]);
        })
        .catch((error: unknown) => failures.push(error))
        .finally(settled);
    }
  });
  enough.abort();

  const [first] = pair ?? arrived;
  if (!first) {
    const known = failures.find((f) => f instanceof AiError);
    throw known ?? new AiError("BAD_AI_OUTPUT", "The reading failed.");
  }
  // One reading alone, or readings that differ, can't confirm anything.
  if (!pair) return { ...first, agreed: false };
  const seen = first.policy.notModelled;
  return {
    policy: {
      ...first.policy,
      notModelled: [
        ...seen,
        ...pair[1].policy.notModelled.filter((n) => !seen.some((m) => overlaps(m.span, n.span))),
      ],
    },
    evidence: uniqueSpans([...first.evidence, ...pair[1].evidence]),
    agreed: true,
  };
}
