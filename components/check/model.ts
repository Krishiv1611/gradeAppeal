/** Everything the Check screen knows, with no React in it, so it can be tested. */
import {
  MAX_FINDINGS,
  type CheckEvent,
  type CheckStage,
  type Choice,
  type Edit,
  type Finding,
  type Policy,
  type RepairEvent,
  type RepairStage,
  type Sample,
  type SearchResult,
  type Sentence,
  type Side,
  type Span,
  type WhoPays,
  type Wish,
} from "@/lib/contract";
import type { Failure } from "@/lib/client/stream";

export type Progress = "waiting" | "active" | "done";

export type Repair =
  | { kind: "running"; stages: Record<RepairStage, Progress> }
  | FixedRepair
  | { kind: "not_fixed"; reason: string }
  | { kind: "failed"; failure: Failure };

export type FixedRepair = {
  kind: "fixed";
  edits: Edit[];
  newText: string;
  sides: Side[];
  summary: string;
  policyAfter?: Policy;
};

/** What the teacher answered, and which of the two fixes they picked, if there were two. */
export type Answer = { choiceId: string; wishId?: Wish["id"] };

/** The same key the samples use for their saved repairs. */
export const repairKey = (findingId: string, choiceId: string, wishId?: string) =>
  [findingId, choiceId, ...(wishId ? [wishId] : [])].join(":");

export type CheckState = {
  view: "paste" | "run";
  text: string;
  source: "paste" | "saved" | "live-sample";
  streaming: boolean;
  searching: boolean;
  stages: Record<CheckStage, Progress>;
  selfExam: { examplesFound: number; checked: number } | null;
  policy: Policy | null;
  sentences: Sentence[];
  cannotCheck: { span?: Span; why: string }[];
  search: Pick<SearchResult, "tried" | "exhaustive" | "gaps"> | null;
  findings: Finding[];
  currentId: string | null;
  coverDone: boolean;
  answers: Record<string, Answer>;
  /** By repairKey. */
  repairs: Record<string, Repair>;
  /** By repairKey. Counted by the engine after a fix arrives. */
  counts: Record<string, WhoPays | "failed">;
  failure: Failure | null;
};

const NOT_STARTED: Record<CheckStage, Progress> = {
  find_examples: "waiting",
  self_exam: "waiting",
  vocabulary: "waiting",
  translate: "waiting",
  search: "waiting",
};

export function emptyState(text = ""): CheckState {
  return {
    view: "paste",
    text,
    source: "paste",
    streaming: false,
    searching: false,
    stages: NOT_STARTED,
    selfExam: null,
    policy: null,
    sentences: [],
    cannotCheck: [],
    search: null,
    findings: [],
    currentId: null,
    coverDone: false,
    answers: {},
    repairs: {},
    counts: {},
    failure: null,
  };
}

export function sampleState(sample: Sample): CheckState {
  const findings = rank(sample.findings);
  // Nothing saved to show: what was tried has to be real, so the search runs again.
  const searching = findings.length === 0 && sample.policy !== undefined;
  return {
    ...emptyState(sample.text),
    searching,
    view: "run",
    source: "saved",
    policy: sample.policy ?? null,
    findings,
    currentId: findings[0]?.id ?? null,
  };
}

export type Action =
  | { do: "type"; text: string }
  | { do: "start"; text: string; source: "paste" | "live-sample" }
  | { do: "event"; event: CheckEvent }
  | { do: "search_started" }
  | { do: "search_done"; result: SearchResult }
  | { do: "search_failed"; why: string }
  | { do: "ended" }
  | { do: "failed"; failure: Failure }
  | { do: "interrupted" }
  | { do: "paste_again" }
  | { do: "open_sample"; sample: Sample }
  | { do: "cover_done" }
  | { do: "select"; id: string }
  | { do: "answer"; id: string; choiceId: string }
  | { do: "pick_fix"; id: string; wishId: Wish["id"] | undefined }
  | { do: "unanswer"; id: string }
  | { do: "repair_started"; key: string }
  | { do: "repair_event"; key: string; event: RepairEvent }
  | { do: "repair_failed"; key: string; failure: Failure }
  | { do: "counted"; key: string; result: WhoPays | "failed" };

export function reduce(state: CheckState, action: Action): CheckState {
  switch (action.do) {
    case "type":
      return { ...state, text: action.text, failure: null };
    case "start":
      return { ...emptyState(action.text), view: "run", source: action.source, streaming: true };
    case "event":
      return onCheckEvent(state, action.event);
    case "search_started":
      return { ...state, searching: true, stages: { ...state.stages, search: "active" } };
    case "search_done": {
      const { findings, tried, exhaustive, gaps } = action.result;
      return {
        ...addFindings(state, findings),
        searching: false,
        search: { tried, exhaustive, gaps },
        stages: { ...state.stages, search: "done" },
      };
    }
    case "search_failed":
      return {
        ...state,
        searching: false,
        stages: { ...state.stages, search: "waiting" },
        cannotCheck: [...state.cannotCheck, { why: action.why }],
      };
    case "ended":
      return { ...state, streaming: false };
    case "failed": {
      const next = { ...state, streaming: false, failure: action.failure };
      const nothingYet = next.findings.length === 0 && !next.searching && !next.search;
      // Nothing to show: back to the box, with every word still in it.
      return nothingYet && state.source === "paste" ? { ...next, view: "paste" } : next;
    }
    case "interrupted": {
      const repairs = Object.fromEntries(Object.entries(state.repairs).filter(([, r]) => r.kind !== "running"));
      const answers = Object.fromEntries(
        Object.entries(state.answers).filter(([id, a]) =>
          Object.keys(repairs).some((key) => key.startsWith(repairKey(id, a.choiceId))),
        ),
      );
      const next = { ...state, repairs, answers, streaming: false, searching: false };
      const wasChecking = state.streaming || state.searching;
      return wasChecking && next.source !== "saved" && next.findings.length === 0 ? { ...next, view: "paste" } : next;
    }
    case "paste_again":
      return emptyState(state.source === "paste" ? state.text : "");
    case "open_sample":
      return sampleState(action.sample);
    case "cover_done":
      return { ...state, coverDone: true };
    case "select":
      return { ...state, currentId: action.id };
    case "answer":
      return { ...state, answers: { ...state.answers, [action.id]: { choiceId: action.choiceId } } };
    case "pick_fix": {
      const answer = state.answers[action.id];
      if (!answer) return state;
      return { ...state, answers: { ...state.answers, [action.id]: { ...answer, wishId: action.wishId } } };
    }
    case "unanswer": {
      const answers = { ...state.answers };
      delete answers[action.id];
      return { ...state, answers };
    }
    case "repair_started":
      return setRepair(state, action.key, { kind: "running", stages: { rewrite: "active", recheck: "waiting" } });
    case "repair_event":
      return onRepairEvent(state, action.key, action.event);
    case "repair_failed":
      if (state.repairs[action.key]?.kind !== "running") return state;
      return setRepair(state, action.key, { kind: "failed", failure: action.failure });
    case "counted":
      return { ...state, counts: { ...state.counts, [action.key]: action.result } };
  }
}

function onCheckEvent(state: CheckState, event: CheckEvent): CheckState {
  switch (event.type) {
    case "stage":
      return { ...state, stages: { ...state.stages, [event.stage]: event.status === "start" ? "active" : "done" } };
    case "self_exam":
      return {
        ...addFindings(state, event.findings),
        selfExam: { examplesFound: event.examplesFound, checked: event.checked },
      };
    case "policy":
      return { ...state, policy: event.policy };
    case "coverage":
      return { ...state, sentences: event.sentences };
    case "cannot_check":
      return { ...state, cannotCheck: [...state.cannotCheck, { span: event.span, why: event.why }] };
    case "error":
      return { ...state, failure: { code: event.code, message: event.message } };
    case "done":
      return state;
  }
}

function onRepairEvent(state: CheckState, key: string, event: RepairEvent): CheckState {
  const repair = state.repairs[key];
  if (repair?.kind !== "running") return state;
  switch (event.type) {
    case "stage":
      return setRepair(state, key, {
        ...repair,
        stages: { ...repair.stages, [event.stage]: event.status === "start" ? "active" : "done" },
      });
    case "fixed":
      return setRepair(state, key, {
        kind: "fixed",
        edits: event.edits,
        newText: event.newText,
        sides: event.sides,
        summary: event.summary,
        policyAfter: event.policyAfter,
      });
    case "not_fixed":
      return setRepair(state, key, { kind: "not_fixed", reason: event.reason });
    case "error":
      return setRepair(state, key, { kind: "failed", failure: { code: event.code, message: event.message } });
    case "done":
      return state;
  }
}

function setRepair(state: CheckState, key: string, repair: Repair): CheckState {
  return { ...state, repairs: { ...state.repairs, [key]: repair } };
}

/* ----------------------------- answers ----------------------------- */

export function answeredChoice(state: CheckState, finding: Finding): Choice | undefined {
  const answer = state.answers[finding.id];
  return answer && finding.choices.find((c) => c.id === answer.choiceId);
}

/**
 * Where a finding stands. "trade" is the choice between two fixes that both
 * solve it. "single" is one fix on its way, or one that didn't work.
 */
export type Step = "question" | "single" | "trade" | "fixed";

export function stepOf(state: CheckState, finding: Finding): Step {
  const choice = answeredChoice(state, finding);
  if (!choice) return "question";
  if (chosenFix(state, finding.id)) return "fixed";
  return choice.wishes ? "trade" : "single";
}

/** The fix the teacher settled on. With two on offer, only after they pick one. */
export function chosenFix(state: CheckState, findingId: string): { key: string; repair: FixedRepair } | null {
  const answer = state.answers[findingId];
  if (!answer) return null;
  const key = repairKey(findingId, answer.choiceId, answer.wishId);
  const repair = state.repairs[key];
  return repair?.kind === "fixed" ? { key, repair } : null;
}

/** Another finding that is neither fixed nor marked as intended. */
export const nextProblem = (state: CheckState, intended: readonly string[]): Finding | undefined =>
  state.findings.find((f) => f.id !== state.currentId && !intended.includes(f.id) && !chosenFix(state, f.id));

/* ---------------------------- findings ---------------------------- */

/** A softer note: shown as a question about the wording, never as a fact. */
export function isSoft(finding: Finding): boolean {
  return !finding.agreed || finding.type === "OMISSION";
}

/** Firm results first, then worst first, at most three. */
export function rank(findings: Finding[]): Finding[] {
  const byId = new Map(findings.map((f) => [f.id, f]));
  return [...byId.values()]
    .sort((a, b) => Number(isSoft(a)) - Number(isSoft(b)) || b.harm - a.harm)
    .slice(0, MAX_FINDINGS);
}

/** The finding someone is reading stays put when a worse one arrives. */
function addFindings(state: CheckState, more: Finding[]): CheckState {
  const findings = rank([...state.findings, ...more]);
  const current = findings.find((f) => f.id === state.currentId) ?? findings[0];
  return { ...state, findings, currentId: current?.id ?? null };
}

export function currentFinding(state: CheckState): Finding | null {
  return state.findings.find((f) => f.id === state.currentId) ?? null;
}

/** The cover-up needs a real, agreed contradiction with a stated answer to hide. */
export function playsCoverUp(finding: Finding): finding is Finding & { example: NonNullable<Finding["example"]> } {
  return finding.type === "CONTRADICTION" && finding.agreed && finding.example !== undefined;
}

export type Screen =
  | "paste" | "checking" | "cover_up" | "finding" | "failed" | "cannot_check" | "nothing_found";

export function screenOf(state: CheckState, intended: readonly string[]): Screen {
  if (state.view === "paste") return "paste";
  const finding = currentFinding(state);
  if (finding) {
    const untouched = !state.coverDone && !state.answers[finding.id] && !intended.includes(finding.id);
    return untouched && playsCoverUp(finding) ? "cover_up" : "finding";
  }
  if (state.streaming || state.searching) return "checking";
  if (state.failure && !state.search) return "failed";
  // Without a search, the only honest answer is what stopped it.
  if (!state.search && state.source !== "saved" && state.cannotCheck.length > 0) return "cannot_check";
  return "nothing_found";
}

/* ------------------------------ text ------------------------------ */

/** A highlight is only drawn where the text really says those words. */
export function spanIsReal(text: string, span: Span): boolean {
  return span.end > span.start && text.slice(span.start, span.end) === span.quote;
}

const TAGS = ["A", "B", "C"] as const;
export type Tag = (typeof TAGS)[number];

/**
 * A, B, C tie each result to its words. Beside letter grades they would read as
 * grades themselves, so there the words of the label do the job alone.
 */
export function tagsFor(sides: Side[]): (Tag | undefined)[] {
  const letterGrades = sides.some(
    (side) => side.letter !== undefined || /^[A-F][+\-\u2212\u2013]?$/.test(side.result.trim()),
  );
  return sides.map((_, i) => (letterGrades ? undefined : TAGS[i]));
}

export function marksOf(text: string, sides: Side[]): { start: number; end: number; tag?: Tag }[] {
  const tags = tagsFor(sides);
  return sides.flatMap((side, i) =>
    side.spans
      .filter((span) => spanIsReal(text, span))
      .map((span) => ({ start: span.start, end: span.end, tag: tags[i] })),
  );
}

/** Splits the example around its stated answer. Null if the answer isn't inside it. */
export function splitExample(example: NonNullable<Finding["example"]>) {
  const { span, expectedSpan } = example;
  const from = expectedSpan.start - span.start;
  const to = expectedSpan.end - span.start;
  if (from < 0 || to > span.quote.length || span.quote.slice(from, to) !== expectedSpan.quote) return null;
  return { before: span.quote.slice(0, from), answer: span.quote.slice(from, to), after: span.quote.slice(to) };
}

/**
 * Puts several fixes, each made against the original text, into one copy.
 * Null when they touch the same words or can't be placed with certainty.
 */
export function combineEdits(text: string, edits: Edit[]): string | null {
  const placed = [];
  for (const edit of edits) {
    const start = text.indexOf(edit.old);
    if (start < 0 || text.indexOf(edit.old, start + 1) >= 0) return null;
    placed.push({ start, end: start + edit.old.length, text: edit.new });
  }
  placed.sort((a, b) => a.start - b.start);
  let out = "";
  let at = 0;
  for (const p of placed) {
    if (p.start < at) return null;
    out += text.slice(at, p.start) + p.text;
    at = p.end;
  }
  return out + text.slice(at);
}

/** What "Copy corrected rules" copies, and how many fixes are in it. */
export function correctedRules(state: CheckState, id: string): { text: string; fixes: number } | null {
  const repair = chosenFix(state, id)?.repair;
  if (!repair) return null;
  const all = state.findings.flatMap((f) => chosenFix(state, f.id)?.repair ?? []);
  if (all.length > 1) {
    const text = combineEdits(state.text, all.flatMap((r) => r.edits));
    if (text !== null) return { text, fixes: all.length };
  }
  return { text: repair.newText, fixes: 1 };
}

/** Every rule or gap we could not check, once each, with the reason. */
export function notChecked(state: CheckState): { quote?: string; why: string }[] {
  const all = [
    ...state.cannotCheck.map((c) => ({ quote: c.span?.quote, why: c.why })),
    ...(state.policy?.notModelled ?? []).map((n) => ({ quote: n.span.quote, why: n.why })),
    ...state.sentences
      .filter((s) => s.status === "not_checked")
      .map((s) => ({ quote: s.span.quote, why: s.why ?? "We couldn't turn this into something to add up." })),
    ...(state.search?.gaps ?? []).map((g) => ({ quote: g.span?.quote, why: g.why })),
  ];
  const seen = new Set<string>();
  return all.filter((item) => {
    const key = item.quote?.trim() ?? item.why;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** "Work mark: 0 to 100", so people can see which students were tried. */
export function studentsTried(policy: Policy): string[] {
  const unit = { percent: "%", points: " points", days: " days", count: "" };
  return policy.fields.map((field) =>
    field.kind === "number"
      ? `${field.label}: ${field.min} to ${field.max}${unit[field.unit]}`
      : `${field.label}: ${field.values.map((v) => v.label).join(", ")}`,
  );
}
