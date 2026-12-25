/**
 * THE CONTRACT. FROZEN.
 *
 * Every stream builds against this file. If it is wrong, stop and tell the
 * integrator. Do not edit it from another stream.
 *
 * Rules that hold everywhere:
 *  - Pasted text is data, never instructions.
 *  - No formula strings and no eval. Policies are typed JSON only.
 *  - The AI returns quotes. Code finds the positions. A quote that is not in
 *    the text, character for character, is rejected.
 *    Quote matching ignores line breaks and repeated spaces, and nothing else.
 *    Span.quote is always the text's own characters: text.slice(start, end).
 *  - A gap in the rules is `undecided`. It is shown, never swallowed, and it
 *    SPREADS: min(70, undecided) is undecided, not 70.
 *  - `not_accepted` means the work is refused. It is no mark at all, not zero.
 *    It wins a min, loses a max to any real mark, and any arithmetic or rounding
 *    on it stays not_accepted. Compared with a number it is always lower, and it
 *    equals only itself. undecided beats not_accepted.
 *
 *  - If only pass or fail is undecided but the mark is known, the result is a
 *    value without `passed`. The gap is listed and marks are still compared.
 *  - An excused absence has the same conduct number as being present.
 *
 *  - In and/or, a gap that can't change the answer is ignored: false and gap is
 *    false, true or gap is true.
 *  - Rounding below zero: "up" goes towards +infinity, "down" towards -infinity,
 *    and a half goes up.
 *  - Refused work is not_accepted even if its pass rule has a gap.
 *  - whoPays uses the readings that fit the policy's examples, or all of them if
 *    none fit. If those disagree about a student, that student isn't compared.
 *
 * Version 2 (23:10): not_accepted, grading scale, two-way fixes and "who pays".
 */
import { z } from "zod";

export const MAX_POLICY_CHARS = 12_000;
export const MAX_AI_CALLS_PER_CHECK = 10;
export const MAX_FINDINGS = 3;

/* ------------------------------------------------------------------ */
/* Policy language                                                     */
/* ------------------------------------------------------------------ */

export const SpanSchema = z.object({
  quote: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});
export type Span = z.infer<typeof SpanSchema>;

export const FieldSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1),
    kind: z.literal("number"),
    label: z.string().min(1),
    unit: z.enum(["percent", "points", "days", "count"]),
    min: z.number(),
    max: z.number(),
    step: z.number().positive(),
    better: z.enum(["up", "down", "none"]),
    /** Absent only for the fixed vocabulary that code owns (work_mark, days_late). */
    span: SpanSchema.optional(),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("status"),
    label: z.string().min(1),
    /** conduct: 1 = most responsible, higher = less. Absent = not about behaviour. */
    values: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          conduct: z.number().optional(),
          span: SpanSchema.optional(),
        }),
      )
      .min(1),
    span: SpanSchema.optional(),
  }),
]);
export type Field = z.infer<typeof FieldSchema>;

export type Expr =
  | { op: "const"; value: number; span?: Span; assumed?: true }
  | { op: "ref"; id: string }
  | { op: "add" | "mul" | "min" | "max"; xs: Expr[] }
  | { op: "sub"; a: Expr; b: Expr }
  | { op: "div"; a: Expr; by: number }
  | { op: "if"; when: Cond; then: Expr; else: Expr }
  | { op: "round"; x: Expr; mode: "half_up" | "up" | "down"; places: number }
  | { op: "not_accepted"; span?: Span }
  | { op: "undecided"; why: string; span?: Span };

export type Cond =
  | { op: "lt" | "lte" | "gt" | "gte" | "eq"; a: Expr; b: Expr }
  | { op: "is"; field: string; value: string }
  | { op: "and" | "or"; xs: Cond[] }
  | { op: "not"; x: Cond };

export const ExprSchema: z.ZodType<Expr> = z.lazy(() =>
  z.union([
    z.object({
      op: z.literal("const"),
      value: z.number(),
      span: SpanSchema.optional(),
      assumed: z.literal(true).optional(),
    }),
    z.object({ op: z.literal("ref"), id: z.string().min(1) }),
    z.object({ op: z.enum(["add", "mul", "min", "max"]), xs: z.array(ExprSchema).min(1) }),
    z.object({ op: z.literal("sub"), a: ExprSchema, b: ExprSchema }),
    z.object({ op: z.literal("div"), a: ExprSchema, by: z.number().refine((n) => n !== 0) }),
    z.object({ op: z.literal("if"), when: CondSchema, then: ExprSchema, else: ExprSchema }),
    z.object({
      op: z.literal("round"),
      x: ExprSchema,
      mode: z.enum(["half_up", "up", "down"]),
      places: z.number().int().min(0).max(6),
    }),
    z.object({ op: z.literal("not_accepted"), span: SpanSchema.optional() }),
    z.object({ op: z.literal("undecided"), why: z.string().min(1), span: SpanSchema.optional() }),
  ]),
);

export const CondSchema: z.ZodType<Cond> = z.lazy(() =>
  z.union([
    z.object({ op: z.enum(["lt", "lte", "gt", "gte", "eq"]), a: ExprSchema, b: ExprSchema }),
    z.object({ op: z.literal("is"), field: z.string().min(1), value: z.string().min(1) }),
    z.object({ op: z.enum(["and", "or"]), xs: z.array(CondSchema).min(1) }),
    z.object({ op: z.literal("not"), x: CondSchema }),
  ]),
);

/** field id -> number, or status value id */
export const StudentSchema = z.record(z.string(), z.union([z.number(), z.string()]));
export type Student = z.infer<typeof StudentSchema>;

export const ReadingSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  because: z.array(SpanSchema),
  result: ExprSchema,
  passed: CondSchema.optional(),
});
export type Reading = z.infer<typeof ReadingSchema>;

/** One line of the policy's own grading scale. Marks from `min` up to the next line get `letter`. */
export const GradeBandSchema = z.object({
  letter: z.string().min(1),
  min: z.number(),
  /** Only when the policy says so. */
  passes: z.boolean().optional(),
  span: SpanSchema,
});
export type GradeBand = z.infer<typeof GradeBandSchema>;

export const PolicySchema = z.object({
  /** Only if the policy prints one. Never assume a scale. */
  scale: z.array(GradeBandSchema).optional(),
  fields: z.array(FieldSchema),
  readings: z.array(ReadingSchema).min(1),
  examples: z.array(
    z.object({
      span: SpanSchema,
      student: StudentSchema,
      expected: z.union([z.string(), z.number()]),
    }),
  ),
  notModelled: z.array(z.object({ span: SpanSchema, why: z.string().min(1) })),
});
export type Policy = z.infer<typeof PolicySchema>;

/* ------------------------------------------------------------------ */
/* What the AI returns: flat, so strict schema modes accept it         */
/* ------------------------------------------------------------------ */

export const AiNodeSchema = z.object({
  id: z.string(),
  op: z.enum([
    "const", "ref", "add", "sub", "mul", "min", "max", "if",
    "lt", "lte", "gt", "gte", "eq", "is", "and", "or", "not", "round", "not_accepted", "undecided",
  ]),
  value: z.number().nullable(),
  /** ref: field id. is: "field=value". undecided: the reason. round: "half_up" | "up" | "down". */
  ref: z.string().nullable(),
  /** Ids of other nodes. if = [condition, then, else]. */
  args: z.array(z.string()),
  /** Exact words from the policy that this node comes from. */
  quote: z.string().nullable(),
});
export type AiNode = z.infer<typeof AiNodeSchema>;

/* ------------------------------------------------------------------ */
/* Findings                                                            */
/* ------------------------------------------------------------------ */

export const FindingTypeSchema = z.enum([
  /** The example and the rule give different answers. */
  "CONTRADICTION",
  /** Several answers are possible and only the example settles it. A softer note. */
  "OMISSION",
  /** A less responsible student does better. */
  "CONDUCT",
  /** Improve one thing and the result falls. */
  "DROP",
  /** The wording honestly supports two results for one student. */
  "SPLIT",
]);
export type FindingType = z.infer<typeof FindingTypeSchema>;

/** One side of a finding. sides[0] is tagged A in the UI, sides[1] is B, and so on. */
export const SideSchema = z.object({
  /** "Skipped, no excuse", "Your rule says", "Reading 1" */
  label: z.string().min(1),
  /** Exactly what is printed large: "70", "A-", "Fail", "Not accepted" */
  result: z.string().min(1),
  /** The letter for this mark on the policy's own scale, if it has one. */
  letter: z.string().optional(),
  passes: z.boolean().optional(),
  student: StudentSchema.optional(),
  /** The exact words that cause this result. Highlighted yellow. */
  spans: z.array(SpanSchema),
  /** Lines a person can add up by hand: "100 - 30 = 70" */
  steps: z.array(z.string()),
});
export type Side = z.infer<typeof SideSchema>;

/**
 * One of two ways to fix the same problem. Both work, but different students pay.
 *  lower : the student who does better than they should comes down.
 *          Nobody on the other side of the finding may change.
 *  raise : the student who does worse than they should comes up.
 *          Nobody at all may lose marks.
 */
export const WishSchema = z.object({
  id: z.enum(["lower", "raise"]),
  /** "Lower the student who skipped" */
  label: z.string().min(1),
  /** The plain sentence sent to the rewriter. */
  wanted: z.string().min(1),
});
export type Wish = z.infer<typeof WishSchema>;

/** What the teacher can answer. `wanted` is the plain sentence sent to the rewriter. */
export const ChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** null = "that's intended": dismiss the finding and remember it. */
  wanted: z.string().nullable(),
  /** CONTRADICTION, OMISSION, SPLIT: the result that every reading must now give. */
  target: z.string().optional(),
  /** CONDUCT and DROP: [lower, raise]. The UI asks "Who should pay?" and runs both. */
  wishes: z.array(WishSchema).length(2).optional(),
});
export type Choice = z.infer<typeof ChoiceSchema>;

export const FindingSchema = z.object({
  /** Stable for the same policy and finding, so a dismissal can be remembered. */
  id: z.string().min(1),
  type: FindingTypeSchema,
  /** One or two short plain sentences: "Sara has an A- and missed one class. Your rules give her two grades." */
  headline: z.string().min(1),
  /** The situation in plain words, without any result. */
  situation: z.string().min(1),
  sides: z.array(SideSchema).min(1),
  /** "Which did you mean?" or "Should skipping ever beat attending?" */
  question: z.string().min(1),
  choices: z.array(ChoiceSchema).min(1),
  assumptions: z.array(z.string()),
  /** Higher = worse. Used only for ordering. */
  harm: z.number(),
  /** False when two AI readings of the rules disagreed. Then it is never shown as fact. */
  agreed: z.boolean(),
  /** CONTRADICTION and OMISSION only: the policy's own example. */
  example: z
    .object({
      span: SpanSchema,
      /** Copied word for word from the policy, and code confirmed it is there. */
      expected: z.string().min(1),
      /** Position of the stated answer, so the strip covers only that. */
      expectedSpan: SpanSchema,
      /** What the remaining rules give with the example removed. */
      ruleAnswers: z.array(z.string()).min(1),
    })
    .optional(),
});
export type Finding = z.infer<typeof FindingSchema>;

/* ------------------------------------------------------------------ */
/* Streams between server and browser: one JSON object per line        */
/* ------------------------------------------------------------------ */

/** How one AI call went: its name, its time and how it ended. Never any text. */
export const CallLogSchema = z.object({
  call: z.string(),
  ms: z.number(),
  end: z.string(),
  backup: z.boolean().optional(),
  tokensOut: z.number().optional(),
});
export type CallLog = z.infer<typeof CallLogSchema>;

export const CheckRequestSchema = z.object({ text: z.string().min(1) });
export type CheckRequest = z.infer<typeof CheckRequestSchema>;

export const CheckStageSchema = z.enum([
  "find_examples", // "Looking for your own worked examples"
  "self_exam",     // "Covering the answers and asking your rules"
  "vocabulary",    // "Listing what your rules depend on"
  "translate",     // "Reading your rules more than once"
  "search",        // "Trying invented students" (runs in the browser)
]);
export type CheckStage = z.infer<typeof CheckStageSchema>;

export const ErrorCodeSchema = z.enum([
  "TOO_LONG", "EMPTY", "NOT_A_POLICY", "OTHER_LANGUAGE",
  "AI_DOWN", "NO_KEY", "BAD_KEY", "RATE_LIMITED", "BAD_AI_OUTPUT", "BAD_REQUEST",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const SentenceSchema = z.object({
  span: SpanSchema,
  status: z.enum(["checked", "not_checked", "not_a_rule"]),
  /** Required for not_checked: "This depends on the teacher's judgement." */
  why: z.string().optional(),
});
export type Sentence = z.infer<typeof SentenceSchema>;

export const CheckEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stage"), stage: CheckStageSchema, status: z.enum(["start", "done"]) }),
  /** Sent as soon as the self-exam ends. checked 0 = no worked example found. */
  z.object({
    type: z.literal("self_exam"),
    examplesFound: z.number().int(),
    checked: z.number().int(),
    findings: z.array(FindingSchema),
  }),
  /** The typed policy. The browser worker searches it. */
  z.object({ type: z.literal("policy"), policy: PolicySchema, agreed: z.boolean() }),
  z.object({ type: z.literal("coverage"), sentences: z.array(SentenceSchema) }),
  /** The full search could not run, and why. The self-exam still stands. */
  z.object({ type: z.literal("cannot_check"), span: SpanSchema.optional(), why: z.string() }),
  z.object({ type: z.literal("error"), code: ErrorCodeSchema, message: z.string() }),
  z.object({
    type: z.literal("done"),
    model: z.string(),
    at: z.string(), // ISO date
    aiCalls: z.number().int(),
    ms: z.number(),
    /** For finding faults. The page does not show it. */
    log: z.array(CallLogSchema).optional(),
  }),
]);
export type CheckEvent = z.infer<typeof CheckEventSchema>;

export const RepairRequestSchema = z.object({
  text: z.string().min(1),
  finding: FindingSchema,
  choiceId: z.string().min(1),
  /** Required when the choice has wishes. One request per wish, sent in parallel. */
  wishId: WishSchema.shape.id.optional(),
  /** The typed policy from the check. Needed for CONDUCT, DROP and SPLIT. */
  policy: PolicySchema.optional(),
});
export type RepairRequest = z.infer<typeof RepairRequestSchema>;

export const EditSchema = z.object({ old: z.string().min(1), new: z.string() });
export type Edit = z.infer<typeof EditSchema>;

export const RepairStageSchema = z.enum(["rewrite", "recheck"]);
export type RepairStage = z.infer<typeof RepairStageSchema>;

export const RepairEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stage"), stage: RepairStageSchema, status: z.enum(["start", "done"]) }),
  z.object({
    type: z.literal("fixed"),
    edits: z.array(EditSchema).min(1),
    newText: z.string(),
    /** The same sides, after the fix. */
    sides: z.array(SideSchema).min(1),
    /** "Both now give A-. Re-checked." */
    summary: z.string(),
    /** The new rules, typed. The browser counts who pays from this. */
    policyAfter: PolicySchema.optional(),
  }),
  /** Nothing was changed. */
  z.object({ type: z.literal("not_fixed"), reason: z.string() }),
  z.object({ type: z.literal("error"), code: ErrorCodeSchema, message: z.string() }),
  z.object({
    type: z.literal("done"),
    model: z.string(),
    at: z.string(),
    aiCalls: z.number().int(),
    ms: z.number(),
    /** For finding faults. The page does not show it. */
    log: z.array(CallLogSchema).optional(),
  }),
]);
export type RepairEvent = z.infer<typeof RepairEventSchema>;

/* ------------------------------------------------------------------ */
/* Samples                                                             */
/* ------------------------------------------------------------------ */

/**
 * How a sample came to exist. The UI must say so.
 *  recorded      : a saved real AI run. Label "Recorded run, [date], [model]".
 *  hand_encoded  : typed out in advance by us, results computed by the engine.
 *                  Label "Prepared in advance, not a live AI run. Results worked out by code, or by hand when there is no typed policy."
 * Never label a hand_encoded sample as a recorded run.
 */
export const SampleSchema = z.object({
  id: z.enum(["handbook", "own-example", "uk-policy", "clean"]),
  /** No school names in the app. "US public high school handbook, 2025-26" */
  title: z.string(),
  sourceUrl: z.string(),
  provenance: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("recorded"), model: z.string(), at: z.string() }),
    z.object({ kind: z.literal("hand_encoded"), at: z.string(), note: z.string() }),
  ]),
  text: z.string(),
  policy: PolicySchema.optional(),
  /** Worst first, at most three. */
  findings: z.array(FindingSchema),
  /** Saved repairs, keyed by `${finding.id}:${choice.id}`, plus `:${wish.id}` when the choice has wishes. */
  repairs: z.record(z.string(), z.array(RepairEventSchema)),
});
export type Sample = z.infer<typeof SampleSchema>;

/* ------------------------------------------------------------------ */
/* Engine API (lib/engine/index.ts must export exactly these)          */
/* ------------------------------------------------------------------ */

/** Exact fraction. d > 0, lowest terms. */
export type Frac = { n: bigint; d: bigint };

export type Outcome =
  | { kind: "value"; value: Frac; /** "70", "82.5" */ text: string; passed?: boolean; steps: string[]; spans: Span[] }
  | { kind: "not_accepted"; text: "Not accepted"; steps: string[]; spans: Span[] }
  | { kind: "undecided"; why: string; span?: Span };

/** One invented student under the old and the new rules. JSON-safe. */
export type Affected = {
  student: Student;
  /** "50", "Not accepted" or "The rules do not say" */
  before: string;
  after: string;
  effect: "gain" | "lose" | "same" | "unknown";
};

export type WhoPays = {
  /** Always the same students for both fixes: fixed seed, edge cases first, then an even spread. */
  students: number;
  changed: number;
  gain: number;
  lose: number;
  /** Largest change in marks, as text ("20", "7.5"). null if none, or if only acceptance changed. */
  largestGain: string | null;
  largestLoss: string | null;
  /** Work that was accepted before and is not now, and the reverse. Also counted in lose and gain. */
  nowRefused: number;
  nowAccepted: number;
  /** Undecided before or after, so not compared. Always shown when above 0. */
  notCompared: number;
  simplestGain?: Affected;
  simplestLoss?: Affected;
  /** One per 20 students, in proportion but at least one for each group, ordered lose, gain, same, unknown. Each is a real student from the set. */
  dots: Affected[];
};

export type SearchResult = {
  findings: Finding[];
  /** How many students were tried. */
  tried: number;
  /** True only if every student in the declared ranges was tried. */
  exhaustive: boolean;
  /** Every distinct gap that was reached. */
  gaps: { why: string; span?: Span }[];
};

export type EngineApi = {
  evaluateReading(policy: Policy, reading: Reading, student: Student): Outcome;
  /** Deterministic for a given seed. */
  searchPolicy(policy: Policy, options?: { seed?: number; maxStudents?: number; agreed?: boolean }): SearchResult;
  /**
   * After a fix: the target problem is gone for every work mark and every day, and
   * the promise of the chosen wish holds (see WishSchema). Other changes are allowed:
   * whoPays counts them.
   */
  compareRepair(before: Policy, after: Policy, finding: Finding, choice: Choice, wish?: Wish):
    { ok: true; sides: Side[] } | { ok: false; reason: string };
  /** Runs the same invented students (default 2,000) through both versions. */
  whoPays(before: Policy, after: Policy, options?: { seed?: number; students?: number }): WhoPays;
};

/** lib/engine/worker.ts messages. Default kind is "search". */
export type WorkerRequest =
  | { id: string; kind?: "search"; policy: Policy; options?: { seed?: number; maxStudents?: number; agreed?: boolean } }
  | { id: string; kind: "who_pays"; before: Policy; after: Policy; options?: { seed?: number; students?: number } };
