/**
 * Builds the samples: npx tsx evidence/samples/build.ts
 *
 * The policy text is copied from the source; the policy is a hand encoding.
 * Every span position is found by code, and every number shown for the handbook
 * comes from searchPolicy. Nothing here calls an AI. The two handbook fixes were
 * written by us, and nothing is saved unless both pass compareRepair.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PolicySchema,
  SampleSchema,
  type Cond,
  type Edit,
  type EngineApi,
  type Expr,
  type Finding,
  type Policy,
  type Sample,
  type Span,
  type Student,
  type Wish,
} from "../../lib/contract";
import { judge } from "../../lib/ai/self-exam";
import * as engineModule from "../../lib/engine";

const here = dirname(fileURLToPath(import.meta.url));
const AT = "2026-12-25";
const engine: EngineApi = engineModule;

const textOf = (name: string) => readFileSync(join(here, `${name}.txt`), "utf8").replace(/\r\n/g, "\n").trimEnd();

function search(name: string, policy: Policy) {
  const found = engine.searchPolicy(policy, { seed: 1, agreed: true });
  console.log(`${name}: ${found.tried} students tried, exhaustive: ${found.exhaustive}, gaps: ${found.gaps.length}`);
  return found;
}

/** The exact position of a quote. It must be in the text exactly once. */
function spanIn(text: string, quote: string): Span {
  const start = text.indexOf(quote);
  if (start < 0) throw new Error(`Not in the text: ${quote}`);
  if (text.indexOf(quote, start + 1) >= 0) throw new Error(`Appears more than once: ${quote}`);
  return { quote, start, end: start + quote.length };
}

/** Fails if any span anywhere in the value does not match the text. Returns how many it checked. */
function checkSpans(text: string, value: unknown): number {
  if (value === null || typeof value !== "object") return 0;
  const v = value as Record<string, unknown>;
  let n = 0;
  if (typeof v.quote === "string" && typeof v.start === "number" && typeof v.end === "number") {
    if (text.slice(v.start, v.end) !== v.quote) throw new Error(`Bad span: ${JSON.stringify(v)}`);
    n = 1;
  }
  return Object.values(v).reduce<number>((sum, x) => sum + checkSpans(text, x), n);
}

function save(sample: Sample) {
  const parsed = SampleSchema.parse(sample);
  // Repairs hold positions in their own new text, and were checked against it.
  if (parsed.text.includes("\r")) throw new Error("Text must use LF line endings");
  const spans = checkSpans(parsed.text, { ...parsed, repairs: {} });
  writeFileSync(join(here, `${sample.id}.json`), JSON.stringify(parsed, null, 2) + "\n");
  console.log(`${sample.id}.json: ${parsed.findings.length} finding(s), ${spans} spans checked`);
}

/* ------------------------------------------------------------------ */
/* Handbook                                                            */
/* ------------------------------------------------------------------ */

const work: Expr = { op: "ref", id: "work_mark" };
const late: Expr = { op: "ref", id: "days_late" };

/** The original rules, or one of the two fixes we prepared. */
type Version = "original" | "lower" | "raise";

const ON_TIME = "on or before the assignment deadline or due date";
const SEVENTY = "Seventy (70) is the maximum grade for work submitted one day late.";
const FIFTY = "Fifty (50) is the maximum grade for work that is submitted two days late.";
const REFUSED =
  "Work will not be accepted late starting the third day unless prior arrangements have been made with the teacher.";
const SKIPPED = "The grade for late work after an unexcused absence shall be 70 percent of the original score.";

const SKIPPED_70 = "The grade for late work after an unexcused absence shall be 70 percent of the original score";
const SKIPPED_50 = "never more than fifty (50) for work submitted two days late";
const SKIPPED_REFUSED =
  "This work will not be accepted starting the third day after the due date, even if make-up time remains.";
const SEVENTY_LATER = "Seventy (70) is also the maximum grade for work submitted two or more days late.";

/** Written by us. Each is the smallest change of wording that works. */
const HANDBOOK_FIXES: Record<Wish["id"], { edits: Edit[]; summary: string }> = {
  lower: {
    edits: [{ old: SKIPPED, new: `${SKIPPED_70}, and ${SKIPPED_50}. ${SKIPPED_REFUSED}` }],
    summary: "Coming to class and skipping now both get 50. Skipping never gets more. Checked by code for every mark and every day.",
  },
  raise: {
    edits: [{ old: `${FIFTY} ${REFUSED}`, new: SEVENTY_LATER }],
    summary: "Coming to class and skipping now both get 70. Skipping never gets more. Checked by code for every mark and every day.",
  },
};

function handbookPolicy(text: string, version: Version): Policy {
  const h = (quote: string) => spanIn(text, quote);
  const day = (value: number, quote: string): Expr => ({ op: "const", value, span: h(quote) });
  const lateBy = (value: number, quote: string): Cond => ({ op: "eq", a: late, b: day(value, quote) });
  const onTime: Cond = { op: "lte", a: late, b: day(0, ON_TIME) };
  const atMost = (mark: Expr, value: number, quote: string): Expr => ({
    op: "min",
    xs: [mark, { op: "const", value, span: h(quote) }],
  });

  const upToOneDay = (later: Expr): Expr => ({
    op: "if",
    when: lateBy(1, SEVENTY),
    then: atMost(work, 70, SEVENTY),
    else: { op: "if", when: onTime, then: work, else: later },
  });
  const cameToClass: Expr =
    version === "raise"
      ? upToOneDay(atMost(work, 70, SEVENTY_LATER))
      : {
          op: "if",
          when: lateBy(2, FIFTY),
          then: atMost(work, 50, FIFTY),
          else: upToOneDay({ op: "not_accepted", span: h(REFUSED) }),
        };

  const seventyPercent: Expr = {
    op: "mul",
    xs: [work, { op: "const", value: 0.7, span: h(version === "lower" ? SKIPPED_70 : SKIPPED) }],
  };
  const skippedLate: Expr =
    version === "lower"
      ? {
          op: "if",
          when: lateBy(2, SKIPPED_50),
          then: atMost(seventyPercent, 50, SKIPPED_50),
          else: {
            op: "if",
            when: { op: "gte", a: late, b: day(3, SKIPPED_REFUSED) },
            then: { op: "not_accepted", span: h(SKIPPED_REFUSED) },
            else: seventyPercent,
          },
        }
      : seventyPercent;
  const skipped: Expr = { op: "if", when: onTime, then: work, else: skippedLate };

  /** "- 0" carries the exact words that remove the penalty, so they can be highlighted. */
  const suspended: Expr = {
    op: "sub",
    a: work,
    b: {
      op: "const",
      value: 0,
      span: h(
        "Make-up work from absences due to suspension do not incur a penalty as long as completed within the allotted time allowed.",
      ),
    },
  };

  return PolicySchema.parse({
    /** Page 21. The same page says 70 or greater meets the passing standard, and below 70 is failing. */
    scale: [
      { letter: "A", min: 90, passes: true, span: h("90 – 100 A") },
      { letter: "B", min: 80, passes: true, span: h("80 – 89 B") },
      { letter: "C", min: 70, passes: true, span: h("70 – 79 C") },
      { letter: "F", min: 0, passes: false, span: h("Below 70 F") },
    ],
    fields: [
      {
        id: "work_mark", kind: "number", label: "Mark the work earned", unit: "percent",
        min: 0, max: 100, step: 1, better: "up",
      },
      {
        id: "days_late", kind: "number", label: "Days after the original due date", unit: "days",
        min: 0, max: 10, step: 1, better: "down",
      },
      {
        id: "status", kind: "status", label: "Why it was late",
        values: [
          {
            id: "came_to_class", label: "Came to class", conduct: 1,
            span: h("students that attend class but did not submit the assignment on or before the assignment deadline or due date"),
          },
          { id: "unexcused", label: "Skipped, no excuse", conduct: 2, span: h("late work after an unexcused absence") },
          { id: "suspended", label: "Suspended", conduct: 3, span: h("absences due to suspension") },
        ],
      },
    ],
    readings: [
      {
        id: "as_written",
        label: "As written",
        because: [
          h("Late assignments apply to students that attend class"),
          h(SKIPPED_70),
          h("absences due to suspension do not incur a penalty"),
        ],
        result: {
          op: "if",
          when: { op: "is", field: "status", value: "came_to_class" },
          then: cameToClass,
          else: { op: "if", when: { op: "is", field: "status", value: "unexcused" }, then: skipped, else: suspended },
        },
      },
    ],
    examples: [],
    notModelled: [
      {
        span: h("Make up work of daily assignments will be at teacher discretion as long as the minimum number of required grades is still met."),
        why: "This depends on the teacher's judgement. We assume the teacher accepts the work.",
      },
      {
        span: h("Students shall receive a zero for any assignment or test not made up within the allotted time."),
        why: "We assume the make-up window is still open.",
      },
      {
        span: h("A student will be allowed at least three calendar days from the day the student returns to campus for each day of absence to make up missed class work or assignments."),
        why: "The window depends on how many days were missed. We assume it is still open.",
      },
      {
        span: h("Teachers may assign a penalty to any project turned in after the due date in accordance with previously established guidelines approved by the principal and disseminated to students."),
        why: "This is about projects, and the guidelines are not in this text. We only checked ordinary homework.",
      },
      {
        span: h("The allotted time to make up work for excessive unexcused absences will be at the discretion of the principal."),
        why: "This depends on the principal's judgement. We assume one ordinary unexcused absence.",
      },
      {
        span: h("Any extenuating circumstances or delay in completing the missed work must be approved by the principal or designee."),
        why: "This depends on the principal's judgement.",
      },
    ],
  });
}

const handbookText = textOf("handbook");
const handbook = handbookPolicy(handbookText, "original");

const HANDBOOK_ASSUMPTION =
  "Assumes the work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement.";

function handbookFindings(): Finding[] {
  return search("handbook", handbook).findings.map((f) => ({
    ...f,
    assumptions: [HANDBOOK_ASSUMPTION, ...f.assumptions.filter((a) => a !== HANDBOOK_ASSUMPTION)],
  }));
}

/** Each old text must be there exactly once, as the app requires of a live rewrite too. */
function applyEdits(text: string, edits: Edit[]): string {
  return edits.reduce((t, e) => {
    const at = spanIn(t, e.old);
    return t.slice(0, at.start) + e.new + t.slice(at.end);
  }, text);
}

/** Not accepted is worse than any mark. Anything undecided stops the build. */
function markOf(policy: Policy, student: Student): number {
  const o = engine.evaluateReading(policy, policy.readings[0], student);
  if (o.kind === "undecided") throw new Error(`Undecided: ${o.why}`);
  return o.kind === "not_accepted" ? -1 : Number(o.value.n) / Number(o.value.d);
}

/** A second check, apart from compareRepair: every whole mark on every day. */
function checkEveryStudent(after: Policy, wish: Wish["id"]) {
  for (let days_late = 0; days_late <= 10; days_late++) {
    for (let work_mark = 0; work_mark <= 100; work_mark++) {
      const pair = (p: Policy) =>
        ["came_to_class", "unexcused", "suspended"].map((status) => markOf(p, { work_mark, days_late, status }));
      const [came0, skipped0, suspended0] = pair(handbook);
      const [came1, skipped1, suspended1] = pair(after);
      const ok =
        skipped1 <= came1 &&
        suspended1 === suspended0 &&
        (wish === "lower" ? came1 === came0 && skipped1 <= skipped0 : came1 >= came0 && skipped1 === skipped0);
      if (!ok) throw new Error(`The ${wish} fix breaks at mark ${work_mark}, ${days_late} days late`);
    }
  }
}

function handbookRepairs(findings: Finding[]): Sample["repairs"] {
  const repairs: Sample["repairs"] = {};
  for (const finding of findings) {
    for (const choice of finding.choices) {
      for (const wish of choice.wishes ?? []) {
        const { edits, summary } = HANDBOOK_FIXES[wish.id];
        const newText = applyEdits(handbookText, edits);
        const policyAfter = handbookPolicy(newText, wish.id);
        checkSpans(newText, policyAfter);
        checkEveryStudent(policyAfter, wish.id);
        const checked = engine.compareRepair(handbook, policyAfter, finding, choice, wish);
        if (!checked.ok) throw new Error(`The ${wish.id} fix did not pass: ${checked.reason}`);
        checkSpans(newText, checked.sides);
        const { dots, ...paid } = engine.whoPays(handbook, policyAfter);
        console.log(`  ${wish.id}: ${checked.sides.map((s) => `${s.label} ${s.result}`).join(", ")}`);
        console.log(`  whoPays: ${JSON.stringify(paid)} (${dots.length} dots)`);
        repairs[`${finding.id}:${choice.id}:${wish.id}`] = [
          { type: "fixed", edits, newText, sides: checked.sides, summary, policyAfter },
          { type: "done", model: "prepared in advance", at: `${AT}T00:00:00.000Z`, aiCalls: 0, ms: 0 },
        ];
      }
    }
  }
  if (Object.keys(repairs).length !== 2) throw new Error("Expected exactly two prepared fixes for the handbook");
  return repairs;
}

/* ------------------------------------------------------------------ */
/* Second sample. The id is fixed by the contract; the source is a      */
/* substitute and is not from New York. See evidence/sources/own-example.md */
/* ------------------------------------------------------------------ */

const lateText = textOf("own-example");
const l = (quote: string) => spanIn(lateText, quote);

function exampleFinding(): Finding {
  const example = l(
    "In other words if your work is due on Monday and you don’t turn it in till Thursday, then your A will become a C.",
  );
  const start = example.end - "C.".length;
  const finding = judge(
    {
      situation: "An A paper is due on Monday and turned in on Thursday",
      example,
      expected: { quote: "C", start, end: start + 1 },
    },
    // Worked out by hand from the two sentences below, with the example covered.
    [
      {
        result: "D",
        spans: [
          l("for each day a paper is late it drops a full letter grade."),
          l("Late work will drop a full grade for every day it’s late."),
        ],
        steps: ["Monday to Thursday is 3 days late", "3 full letters down from A: B, C, D"],
      },
    ],
  );
  if (finding === null || finding === "unsure") throw new Error("The example no longer disagrees with the rule");
  return {
    ...finding,
    assumptions: [
      "Counts every calendar day, as the words \"every day\" say. Counting only days when the class meets could give C.",
      "Assumes the student's one free late pass is already used.",
    ],
  };
}

/* ------------------------------------------------------------------ */
/* One policy that says two things                                     */
/* ------------------------------------------------------------------ */

const ukText = textOf("uk-policy");

function ukPolicy(): Policy {
  const u = (quote: string) => spanIn(ukText, quote);
  const OF_MAXIMUM = "A deduction of five percentage points i.e. 5% of the maximum possible mark (100%) shall be imposed";
  const OF_ACHIEVED = "A deduction of 5% of the actual mark achieved will be imposed";
  const times: Expr = { op: "ref", id: "deductions" };
  const notBelowZero = (x: Expr): Expr => ({
    op: "max",
    xs: [x, { op: "const", value: 0, span: u("until the mark reaches zero") }],
  });
  return PolicySchema.parse({
    fields: [
      {
        id: "work_mark", kind: "number", label: "Mark the work earned", unit: "percent",
        min: 0, max: 100, step: 1, better: "up",
      },
      {
        id: "deductions", kind: "number", label: "Late deductions so far", unit: "count",
        min: 0, max: 10, step: 1, better: "down",
        span: u("shall be imposed upon expiry of the deadline"),
      },
    ],
    readings: [
      {
        id: "of_maximum",
        label: "5% of the maximum mark",
        because: [u(OF_MAXIMUM)],
        result: notBelowZero({
          op: "sub",
          a: work,
          b: { op: "mul", xs: [times, { op: "const", value: 5, span: u(OF_MAXIMUM) }] },
        }),
      },
      {
        id: "of_achieved",
        label: "5% of the mark achieved",
        because: [u(OF_ACHIEVED)],
        result: notBelowZero({
          op: "sub",
          a: work,
          b: { op: "mul", xs: [times, { op: "const", value: 0.05, span: u(OF_ACHIEVED) }, work] },
        }),
      },
    ],
    // The text's own example follows the first paragraph only, so it cannot say which paragraph wins.
    examples: [],
    notModelled: [
      {
        span: u("For example, an original mark of 67% would be successively reduced to 62%, 57%, 52%, 47% etc."),
        why: "This example uses the first way, 5% of the maximum mark. A later paragraph still states the other way.",
      },
      {
        span: u("It is understood that, exceptionally, there may be academic grounds for different penalties to apply, with the approval of the Head of School/Department"),
        why: "This depends on someone's judgement.",
      },
    ],
  });
}

/** The same rules, looked at for one student. */
function only(policy: Policy, student: Record<string, number>): Policy {
  return {
    ...policy,
    fields: policy.fields.map((f) =>
      f.kind === "number" && f.id in student ? { ...f, min: student[f.id], max: student[f.id] } : f,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* A policy with no problem                                            */
/* ------------------------------------------------------------------ */

const cleanText = textOf("clean");

function cleanPolicy(): Policy {
  const c = (quote: string) => spanIn(cleanText, quote);
  const EACH_DAY = "loses 10 marks for each day it is late";
  const REFUSED_LATER = "Homework is not accepted from the sixth day.";
  return PolicySchema.parse({
    fields: [
      {
        id: "work_mark", kind: "number", label: "Mark the work earned", unit: "points",
        min: 0, max: 100, step: 1, better: "up",
      },
      { id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: 10, step: 1, better: "down" },
    ],
    readings: [
      {
        id: "as_written",
        label: "As written",
        because: [c(EACH_DAY)],
        result: {
          op: "if",
          when: { op: "gte", a: late, b: { op: "const", value: 6, span: c(REFUSED_LATER) } },
          then: { op: "not_accepted", span: c(REFUSED_LATER) },
          else: {
            op: "max",
            xs: [
              {
                op: "sub",
                a: work,
                b: { op: "mul", xs: [late, { op: "const", value: 10, span: c(EACH_DAY) }] },
              },
              { op: "const", value: 0, span: c("The mark never goes below 0.") },
            ],
          },
        },
      },
    ],
    examples: [
      {
        span: c("homework that earned 80 marks and is two days late gets 60"),
        student: { work_mark: 80, days_late: 2 },
        expected: 60,
      },
    ],
    notModelled: [],
  });
}

function main() {
  const uk = ukPolicy();
  const clean = cleanPolicy();
  search("uk-policy, every student", uk);
  // Shown for the student in the text's own example: 67, after the fourth deduction.
  const split = search("uk-policy, 67 after four deductions", only(uk, { work_mark: 67, deductions: 4 })).findings;
  const none = search("clean", clean).findings;
  if (!split.some((f) => f.type === "SPLIT")) throw new Error("uk-policy no longer gives two results");
  if (none.length > 0) throw new Error("The clean policy has a problem");
  if (markOf(clean, clean.examples[0].student) !== clean.examples[0].expected) {
    throw new Error("The clean policy fails its own example");
  }

  save({
    id: "own-example",
    title: "US college writing course syllabus",
    sourceUrl: "https://keisercomptwo.wordpress.com/syllabus/",
    provenance: {
      kind: "hand_encoded",
      at: AT,
      note: "The rule's answer (D) was worked out by hand with the example covered. The example's answer (C) is copied from the source. No AI run is recorded here. This source stands in for the syllabus named in our plan, which we could not find.",
    },
    text: lateText,
    findings: [exampleFinding()],
    repairs: {},
  });
  save({
    id: "uk-policy",
    title: "UK university late work policy, 2025",
    sourceUrl:
      "https://www.nottingham.ac.uk/qualitymanual/assessment-awards-and-deg-classification/pol-penalties-for-late-submission.aspx",
    provenance: {
      kind: "hand_encoded",
      at: AT,
      note: "The two readings were typed in by hand from section 2.3 of the source and the marks were computed by code. No AI run is recorded here.",
    },
    text: ukText,
    policy: uk,
    findings: split.map((f) => ({
      ...f,
      assumptions: [
        "The text's own example uses the first way. A later paragraph still states the second.",
        "Takes each extra 5% from the original mark, not from the mark already reduced.",
        ...f.assumptions,
      ],
    })),
    repairs: {},
  });
  save({
    id: "clean",
    title: "A policy with no problem, written by us",
    sourceUrl: "",
    provenance: {
      kind: "hand_encoded",
      at: AT,
      note: "We wrote this policy and typed it in by hand. Code tried the invented students and found nothing. No AI run is recorded here.",
    },
    text: cleanText,
    policy: clean,
    findings: none,
    repairs: {},
  });
  const findings = handbookFindings();
  save({
    id: "handbook",
    title: "US public high school handbook, 2025-26",
    sourceUrl:
      "https://core-docs.s3.amazonaws.com/documents/asset/uploaded_file/1537/Tyler_ISD/2302889/ECHS_Grading_Handbook.pdf",
    provenance: {
      kind: "hand_encoded",
      at: AT,
      note: "The rules were typed in by hand from pages 18 and 21 of the source and the marks were computed by code. No AI run is recorded here. The order of responsibility (came to class, skipped, suspended) is our assumption, not the handbook's. The two fixes were written by us in advance and checked by code.",
    },
    text: handbookText,
    policy: handbook,
    findings,
    repairs: handbookRepairs(findings),
  });
}

main();
