import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  SampleSchema,
  type GradeBand,
  type Outcome,
  type Policy,
  type Sample,
  type Side,
  type Span,
} from "@/lib/contract";
import { evaluateReading } from "@/lib/engine";

export type OpeningResult = {
  /** The digits, printed large. null when the work is refused: that is no mark at all. */
  mark: string | null;
  /** "Not accepted", exactly as the engine words it. Only when there is no mark. */
  refused?: string;
  /** Set when the policy gives a ceiling rather than a mark. */
  qualifier?: "at most";
  /** On the policy's own grading scale. */
  letter?: string;
  passes?: boolean;
  /** The exact words of the policy that cause the result. */
  quotes: string[];
};

/** The result two days late, as saved. Also read by app/opengraph-image.tsx. */
export type OpeningRow = OpeningResult & {
  label: string;
  mark: string;
  /** The same student, one day later. */
  tomorrow?: OpeningResult;
};

/**
 * The three rows, straight from the saved handbook sample. Returns null when
 * the sample is missing, malformed, or no longer shows what the page says it
 * shows. Read once, while the page is prerendered.
 */
export function loadOpeningRows(): OpeningRow[] | null {
  const sample = readSample("handbook");
  const finding = sample?.findings.find((f) => f.type === "CONDUCT" && f.agreed);
  if (!sample || !finding || finding.sides.length !== 3) return null;

  for (const side of finding.sides) {
    const exact = side.spans.every((s) => sample.text.slice(s.start, s.end) === s.quote);
    if (!exact || side.spans.length === 0) return null;
    // The page says "Same perfect homework. Two days late."
    if (side.student?.work_mark !== 100 || side.student.days_late !== 2) return null;
  }

  const today = finding.sides.map((side) => fromSide(side, sample.policy));
  // The page says skipping beats coming to class. Only say it if it is true.
  if (!(Number(today[1].mark) > Number(today[0].mark))) return null;

  const tomorrow = oneDayLater(sample.policy, finding.sides);
  const changes = tomorrow?.some((t, i) => shown(t) !== shown(today[i]));
  return finding.sides.map((side, i) => ({
    label: side.label,
    ...today[i],
    tomorrow: changes ? tomorrow?.[i] : undefined,
  }));
}

/** Another published rule that gives two results. */
export type RealRule = {
  id: Sample["id"];
  title: string;
  situation: string;
  sides: { label: string; result: string; quote: string }[];
  /** What someone could fairly say against our reading. */
  caveat: string;
};

/** The two other real samples. Null unless both still show two results in the policy's exact words. */
export function loadMoreRules(): RealRule[] | null {
  const rules = (["own-example", "uk-policy"] as const).map((id): RealRule | null => {
    const sample = readSample(id);
    const finding = sample?.findings.find((f) => f.agreed);
    if (!sample || finding?.sides.length !== 2 || finding.sides[0].result === finding.sides[1].result) return null;
    const sides = finding.sides.map((side) => {
      const span = side.spans.at(-1);
      if (!span || sample.text.slice(span.start, span.end) !== span.quote) return null;
      // The sample's own page talks to the teacher whose rules they are.
      return { label: side.label.replace(/^Your /, "Its "), result: side.result, quote: span.quote };
    });
    if (!sides.every((side) => side !== null) || !finding.assumptions[0]) return null;
    return { id, title: sample.title, situation: finding.situation, sides, caveat: finding.assumptions[0] };
  });
  return rules.every((rule) => rule !== null) ? rules : null;
}

/** A made-up student: three facts, and what the handbook gives them. */
export type Invented = { facts: string[]; result: string };

const INVENTED: [mark: number, days: number, status: string][] = [
  [100, 1, "came_to_class"],
  [88, 2, "unexcused"],
  [94, 3, "came_to_class"],
  [61, 4, "suspended"],
  [73, 0, "came_to_class"],
  [97, 2, "came_to_class"],
  [90, 5, "unexcused"],
  [82, 2, "suspended"],
  [79, 1, "unexcused"],
  [68, 1, "came_to_class"],
];

/** The students are made up. Their marks are not: the calculator works each one out from the saved rules. */
export function loadInvented(): Invented[] {
  const policy = readSample("handbook")?.policy;
  const reasons = policy?.fields.find((field) => field.kind === "status");
  if (!policy || reasons?.kind !== "status") return [];
  return INVENTED.flatMap(([mark, days, status]) => {
    const why = reasons.values.find((value) => value.id === status)?.label;
    const outcome = evaluateReading(policy, policy.readings[0], { work_mark: mark, days_late: days, status });
    if (!why || outcome.kind === "undecided") return [];
    const late = days === 0 ? "On time" : `${days} ${days === 1 ? "day" : "days"} late`;
    return [{ facts: [`Earned ${mark}`, late, why], result: outcome.text }];
  });
}

function readSample(id: Sample["id"]): Sample | null {
  try {
    const file = join(process.cwd(), "evidence", "samples", `${id}.json`);
    const parsed = SampleSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Runs the same students through the same rules, one day later. null if the rules don't settle it. */
function oneDayLater(policy: Policy | undefined, sides: Side[]): OpeningResult[] | null {
  if (!policy) return null;
  const run = (side: Side, extraDays: number) =>
    evaluateReading(policy, policy.readings[0], {
      ...side.student,
      days_late: Number(side.student?.days_late) + extraDays,
    });

  const results: OpeningResult[] = [];
  for (const side of sides) {
    // The engine must first agree with the saved result for today.
    const today = run(side, 0);
    const later = run(side, 1);
    if (today.kind !== "value" || today.text !== side.result.replace(AT_MOST, "")) return null;
    if (later.kind === "undecided" || later.spans.length === 0) return null;
    results.push(fromOutcome(policy, later));
  }
  return results;
}

const AT_MOST = /^at most\s+/i;
/** The school's own words for a ceiling: "Fifty (50) is the maximum grade for ..." */
const CEILING = /\b(maximum|at most|no (?:more|higher) than|not (?:to )?exceed)\b/i;

function qualifierFor(spans: Span[]): "at most" | undefined {
  return spans.some((s) => CEILING.test(s.quote)) ? "at most" : undefined;
}

function fromSide(side: Side, policy: Policy | undefined) {
  const mark = side.result.replace(AT_MOST, "");
  const band = bandFor(policy, Number(mark));
  return {
    mark,
    qualifier: AT_MOST.test(side.result) ? "at most" : qualifierFor(side.spans),
    letter: side.letter ?? band?.letter,
    passes: side.passes ?? band?.passes,
    quotes: quotesOf(side.spans),
  };
}

function fromOutcome(
  policy: Policy,
  outcome: Exclude<Outcome, { kind: "undecided" }>,
): OpeningResult {
  const quotes = quotesOf(outcome.spans);
  if (outcome.kind === "not_accepted") return { mark: null, refused: outcome.text, quotes };

  const band = bandFor(policy, Number(outcome.value.n) / Number(outcome.value.d));
  return {
    mark: outcome.text,
    qualifier: qualifierFor(outcome.spans),
    letter: band?.letter,
    passes: band?.passes,
    quotes,
  };
}

/** The line of the policy's own scale that a mark falls on. */
function bandFor(policy: Policy | undefined, value: number): GradeBand | undefined {
  return policy?.scale
    ?.filter((b) => value >= b.min)
    .reduce<GradeBand | undefined>((best, b) => (best && best.min > b.min ? best : b), undefined);
}

/** Words inside a longer quote are already shown by it. */
function quotesOf(spans: Span[]): string[] {
  return spans
    .filter((s) => !spans.some((o) => o !== s && o.start <= s.start && o.end >= s.end))
    .map((s) => s.quote);
}

const shown = (r: OpeningResult) => `${r.mark ?? r.refused} ${r.letter ?? ""}`;
