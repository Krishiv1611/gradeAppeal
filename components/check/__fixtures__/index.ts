/**
 * FIXTURES. Made up for tests and for /check/states, which does not exist in
 * production. None of this is a result, and no visitor ever sees it.
 */
import type { Affected, CheckEvent, Finding, Policy, RepairEvent, Sample, SearchResult, Span, WhoPays } from "@/lib/contract";
import { emptyState, reduce, repairKey, sampleState, type Action, type CheckState } from "../model";

export function spanOf(text: string, quote: string): Span {
  const start = text.indexOf(quote);
  if (start < 0) throw new Error(`Fixture quote is not in the text: ${quote}`);
  return { quote, start, end: start + quote.length };
}

/* ---------------- a letter-grade course that contradicts itself --------------- */

export const EXAM_TEXT = `Fixture course: Late papers

Papers are due at the start of class. A paper loses one full letter for each day it is late. Weekends count.

Drafts are read each week but aren't graded on their own.

For example, a B paper handed in one day late will receive a B- in the gradebook.

Extensions are given at the instructor's discretion. Please ask before the due date.`;

const EXAMPLE = "For example, a B paper handed in one day late will receive a B- in the gradebook.";
const PER_DAY = "A paper loses one full letter for each day it is late.";

export const CONTRADICTION: Finding = {
  id: "fixture-contradiction",
  type: "CONTRADICTION",
  headline: "A B paper is handed in one day late. Your rules and your own example give different results.",
  situation: "A B paper is handed in one day late.",
  sides: [
    {
      label: "Your rule says",
      result: "C",
      spans: [spanOf(EXAM_TEXT, PER_DAY)],
      steps: ["1 day late", "1 full letter down from B: C"],
    },
    {
      label: "Your example says",
      result: "B-",
      spans: [spanOf(EXAM_TEXT, "one day late will receive a B-")],
      steps: ["The example prints B-."],
    },
  ],
  question: "Which did you mean?",
  choices: [
    { id: "rule", label: "C", wanted: "A B paper one day late gets a C.", target: "C" },
    { id: "example", label: "B-", wanted: "A B paper one day late gets a B-.", target: "B-" },
  ],
  assumptions: ["Counts every calendar day.", "Assumes no extension was given."],
  harm: 90,
  agreed: true,
  example: {
    span: spanOf(EXAM_TEXT, EXAMPLE),
    expected: "B-",
    expectedSpan: spanOf(EXAM_TEXT, "B-"),
    ruleAnswers: ["C"],
  },
};

export const OMISSION: Finding = {
  ...CONTRADICTION,
  id: "fixture-omission",
  type: "OMISSION",
  headline: "Your rules don't say how much a letter is.",
  sides: [
    { ...CONTRADICTION.sides[0], label: "One way to read it" },
    { ...CONTRADICTION.sides[1], label: "Your example, and another way to read it" },
  ],
  harm: 40,
};

export const UNSURE: Finding = {
  ...CONTRADICTION,
  id: "fixture-unsure",
  type: "SPLIT",
  headline: "One reading gives this paper a C. Another gives a B-.",
  sides: [
    { ...CONTRADICTION.sides[0], label: "Reading 1" },
    { ...CONTRADICTION.sides[1], label: "Reading 2" },
  ],
  harm: 60,
  agreed: false,
  example: undefined,
};

export const EXAM_FIX: RepairEvent[] = [
  { type: "stage", stage: "rewrite", status: "start" },
  { type: "stage", stage: "rewrite", status: "done" },
  { type: "stage", stage: "recheck", status: "start" },
  { type: "stage", stage: "recheck", status: "done" },
  {
    type: "fixed",
    edits: [{ old: EXAMPLE, new: "For example, a B paper handed in one day late will receive a C in the gradebook." }],
    newText: EXAM_TEXT.replace("will receive a B-", "will receive a C"),
    sides: [
      { ...CONTRADICTION.sides[0] },
      {
        label: "Your example says",
        result: "C",
        spans: [spanOf(EXAM_TEXT.replace("will receive a B-", "will receive a C"), "one day late will receive a C")],
        steps: ["The example prints C."],
      },
    ],
    summary: "Both now give C. Re-checked.",
  },
  { type: "done", model: "fixture", at: "2026-01-01T00:00:00Z", aiCalls: 0, ms: 0 },
];

/* --------------------------- skipping beats attending -------------------------- */

export const LATE_TEXT = `Fixture handbook: Make-up work

Students shall receive a zero for any assignment not made up within the allotted time. The grade for late work after an unexcused absence shall be 70 percent of the original score. Make-up work from absences due to suspension does not incur a penalty.

Seventy (70) is the maximum grade for work submitted one day late. Fifty (50) is the maximum grade for work that is submitted two days late. Make-up of daily assignments is at teacher discretion.`;

export const CONDUCT: Finding = {
  id: "fixture-conduct",
  type: "CONDUCT",
  headline: "Skipping class beat coming to class.",
  situation: "Three students hand in the same perfect homework, two days late.",
  sides: [
    {
      label: "Came to class",
      result: "at most 50",
      spans: [spanOf(LATE_TEXT, "Fifty (50) is the maximum grade for work that is submitted two days late.")],
      steps: ["Work earns 100", "Two days late: 50 at most", "The smaller of 100 and 50 = 50"],
    },
    {
      label: "Skipped, no excuse",
      result: "70",
      spans: [spanOf(LATE_TEXT, "The grade for late work after an unexcused absence shall be 70 percent of the original score.")],
      steps: ["Work earns 100", "70 percent of 100 = 70"],
    },
    {
      label: "Suspended",
      result: "100",
      spans: [spanOf(LATE_TEXT, "Make-up work from absences due to suspension does not incur a penalty.")],
      steps: ["Work earns 100", "No penalty = 100"],
    },
  ],
  question: "Should skipping ever beat attending?",
  choices: [
    {
      id: "no",
      label: "No",
      wanted: "Skipping without an excuse must never earn more than attending.",
      wishes: [
        { id: "lower", label: "Lower the student who skipped", wanted: "Lower the student who skipped." },
        { id: "raise", label: "Raise the student who came", wanted: "Raise the student who came." },
      ],
    },
    { id: "intended", label: "Yes, that's intended", wanted: null },
  ],
  assumptions: ["the work earns 100", "the teacher accepts the make-up work", "the make-up window is open", "there was no prior arrangement"],
  harm: 100,
  agreed: true,
};

const OLD_LATE = "The grade for late work after an unexcused absence shall be 70 percent of the original score.";
const NEW_LATE =
  "The grade for late work after an unexcused absence shall be 70 percent of the original score, and never more than the maximum grade for work submitted equally late by a student who attended.";

export const LATE_FIX: RepairEvent[] = [
  ...EXAM_FIX.slice(0, 4),
  {
    type: "fixed",
    edits: [{ old: OLD_LATE, new: NEW_LATE }],
    newText: LATE_TEXT.replace(OLD_LATE, NEW_LATE),
    sides: [
      CONDUCT.sides[0],
      {
        label: "Skipped, no excuse",
        result: "50",
        spans: [spanOf(LATE_TEXT.replace(OLD_LATE, NEW_LATE), NEW_LATE)],
        steps: ["70 percent of 100 = 70", "Never more than the late maximum: 50", "The smaller of 70 and 50 = 50"],
      },
    ],
    summary: "Skipping no longer beats attending. Re-checked.",
  },
];

/** Made-up counts. The app never ships these: real ones come from the engine. */
const crowd = (lose: number, gain: number, unknown = 0): Affected[] =>
  Array.from({ length: 100 }, (_, i) => {
    const student = { work_mark: i, days_late: 1 + (i % 3), attendance: "skipped" };
    if (i < lose) return { student, before: "56", after: "50", effect: "lose" };
    if (i < lose + gain) return { student, before: "50", after: "56", effect: "gain" };
    if (i < 100 - unknown) return { student, before: "50", after: "50", effect: "same" };
    return { student, before: "50", after: "The rules do not say", effect: "unknown" };
  });
export const PAYS_LOWER: WhoPays = {
  students: 2000, changed: 440, gain: 0, lose: 440, largestGain: null, largestLoss: "20",
  nowRefused: 60, nowAccepted: 0, notCompared: 100, dots: crowd(22, 0, 5),
};
export const PAYS_RAISE: WhoPays = {
  students: 2000, changed: 620, gain: 620, lose: 0, largestGain: "20", largestLoss: null,
  nowRefused: 0, nowAccepted: 0, notCompared: 0, dots: crowd(0, 31),
};

export const POLICY: Policy = {
  fields: [
    { id: "work_mark", kind: "number", label: "Work mark", unit: "points", min: 0, max: 100, step: 1, better: "up" },
    { id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: 3, step: 1, better: "down" },
    {
      id: "attendance",
      kind: "status",
      label: "Attendance",
      values: [
        { id: "came", label: "came to class", conduct: 1 },
        { id: "skipped", label: "skipped, no excuse", conduct: 2 },
        { id: "suspended", label: "suspended", conduct: 3 },
      ],
    },
  ],
  readings: [{ id: "r1", label: "Reading 1", because: [], result: { op: "ref", id: "work_mark" } }],
  examples: [],
  notModelled: [],
};

export const SAMPLE: Sample = {
  id: "handbook",
  title: "FIXTURE, not a real result",
  sourceUrl: "https://example.test/",
  provenance: { kind: "hand_encoded", at: "2026-01-01", note: "Fixture" },
  text: LATE_TEXT,
  policy: POLICY,
  findings: [CONDUCT],
  repairs: { "fixture-conduct:no:lower": LATE_FIX, "fixture-conduct:no:raise": LATE_FIX },
};

export const NOTHING: SearchResult = {
  findings: [],
  tried: 1234,
  exhaustive: false,
  gaps: [
    {
      why: "This depends on the teacher's judgement.",
      span: spanOf(LATE_TEXT, "Make-up of daily assignments is at teacher discretion."),
    },
  ],
};

/* ----------------------------------- states ----------------------------------- */

const run = (state: CheckState, ...actions: Action[]) => actions.reduce(reduce, state);
const event = (e: CheckEvent): Action => ({ do: "event", event: e });
const stage = (name: Extract<CheckEvent, { type: "stage" }>["stage"], status: "start" | "done") =>
  event({ type: "stage", stage: name, status });

const started = (text: string) => run(emptyState(), { do: "start", text, source: "paste" });
const examined = (examplesFound: number, findings: Finding[]) =>
  event({ type: "self_exam", examplesFound, checked: examplesFound, findings });

const checking = run(
  started(EXAM_TEXT),
  stage("find_examples", "start"), stage("find_examples", "done"), stage("self_exam", "start"),
);
const contradiction = run(
  checking, stage("self_exam", "done"), stage("vocabulary", "start"), examined(1, [CONTRADICTION]),
);
const finished = run(
  contradiction,
  event({ type: "policy", policy: POLICY, agreed: true }),
  { do: "search_started" }, { do: "search_done", result: { ...NOTHING, findings: [UNSURE], gaps: [] } },
  { do: "ended" }, { do: "cover_done" },
);
const soft = (finding: Finding) => run(started(EXAM_TEXT), examined(1, [finding]), { do: "ended" });
const failed = (code: Extract<Action, { do: "failed" }>["failure"]["code"], text = LATE_TEXT) =>
  run(started(text), { do: "failed", failure: { code } });
const repairing = (state: CheckState, id: string, choiceId: string) =>
  run(state, { do: "answer", id, choiceId }, { do: "repair_started", key: repairKey(id, choiceId) });
const play = (state: CheckState, id: string, events: RepairEvent[], key = repairKey(id, "rule")) =>
  run(state, ...events.map((e): Action => ({ do: "repair_event", key, event: e })));

const conduct = sampleState(SAMPLE);
const LOWER = repairKey(CONDUCT.id, "no", "lower");
const RAISE = repairKey(CONDUCT.id, "no", "raise");
const offered = run(
  conduct, { do: "answer", id: CONDUCT.id, choiceId: "no" },
  { do: "repair_started", key: LOWER }, { do: "repair_started", key: RAISE },
);
const lowerDone = run(play(offered, CONDUCT.id, LATE_FIX, LOWER), { do: "counted", key: LOWER, result: PAYS_LOWER });
const bothDone = run(play(lowerDone, CONDUCT.id, LATE_FIX, RAISE), { do: "counted", key: RAISE, result: PAYS_RAISE });
const refused: Finding = {
  ...CONDUCT,
  headline: "Skipping class beats coming to class, three days late.",
  sides: [{ ...CONDUCT.sides[0], result: "Not accepted", steps: ["Three days late: not accepted"] }, ...CONDUCT.sides.slice(1)],
};
const searched = run(
  started(LATE_TEXT), examined(0, []),
  event({ type: "policy", policy: POLICY, agreed: true }),
  { do: "search_started" }, { do: "search_done", result: NOTHING }, { do: "ended" },
);

export const STATES: Record<string, { state: CheckState; sample?: Sample; held?: boolean }> = {
  paste: { state: emptyState() },
  checking: { state: checking },
  "checking-no-example": { state: run(started(LATE_TEXT), examined(0, []), stage("translate", "start")) },
  "cover-down": { state: contradiction, held: true },
  "cover-lifts": { state: contradiction },
  contradiction: { state: finished },
  "contradiction-still-checking": { state: run(contradiction, { do: "cover_done" }) },
  "contradiction-stopped-short": {
    state: run(contradiction, { do: "cover_done" }, { do: "failed", failure: { code: "AI_DOWN" } }),
  },
  conduct: { state: conduct, sample: SAMPLE },
  omission: { state: soft(OMISSION) },
  "readings-disagreed": { state: soft(UNSURE) },
  rewriting: { state: repairing(finished, CONTRADICTION.id, "rule") },
  rechecking: { state: play(repairing(finished, CONTRADICTION.id, "rule"), CONTRADICTION.id, EXAM_FIX.slice(0, 3)) },
  fixed: { state: play(repairing(finished, CONTRADICTION.id, "rule"), CONTRADICTION.id, EXAM_FIX) },
  "not-accepted": { state: { ...conduct, findings: [refused] }, sample: SAMPLE },
  "trade-running": { state: offered, sample: SAMPLE },
  "trade-first-one-in": { state: lowerDone, sample: SAMPLE },
  trade: { state: bothDone, sample: SAMPLE },
  "trade-one-failed": {
    state: play(lowerDone, CONDUCT.id, [{ type: "not_fixed", reason: "" }], RAISE), sample: SAMPLE,
  },
  "trade-neither": {
    state: play(play(offered, CONDUCT.id, [{ type: "not_fixed", reason: "" }], LOWER), CONDUCT.id, [{ type: "not_fixed", reason: "" }], RAISE),
    sample: SAMPLE,
  },
  "trade-chosen": { state: run(bothDone, { do: "pick_fix", id: CONDUCT.id, wishId: "lower" }), sample: SAMPLE },
  "not-fixed": {
    state: play(repairing(finished, CONTRADICTION.id, "rule"), CONTRADICTION.id, [
      { type: "not_fixed", reason: "The fresh reader still got B- from the new wording." },
    ]),
  },
  "fix-no-key": {
    state: run(
      offered,
      { do: "repair_failed", key: LOWER, failure: { code: "NO_KEY" } },
      { do: "repair_failed", key: RAISE, failure: { code: "NO_KEY" } },
    ),
    sample: { ...SAMPLE, repairs: {} },
  },
  "nothing-found": { state: searched },
  "cannot-check": {
    state: run(
      started(LATE_TEXT), examined(0, []),
      event({ type: "cannot_check", span: spanOf(LATE_TEXT, "Make-up of daily assignments is at teacher discretion."), why: "This depends on the teacher's judgement." }),
      { do: "ended" },
    ),
  },
  "ai-down": { state: failed("AI_DOWN") },
  "limit-reached": { state: failed("RATE_LIMITED") },
  "no-key": { state: failed("NO_KEY") },
  offline: { state: failed("NETWORK") },
  "too-long": { state: failed("TOO_LONG", LATE_TEXT.repeat(30)) },
  "not-a-policy": { state: failed("NOT_A_POLICY", "Two cups of flour, one cup of sugar.") },
  "other-language": { state: failed("OTHER_LANGUAGE", "La nota final es el promedio de los trabajos.") },
};
