import { describe, expect, it } from "vitest";
import { FindingSchema, PolicySchema, SampleSchema, type Finding, type Policy } from "@/lib/contract";
import { CONDUCT, CONTRADICTION, EXAM_FIX, EXAM_TEXT, LATE_TEXT, OMISSION, PAYS_LOWER, PAYS_RAISE, POLICY, SAMPLE, STATES, UNSURE, NOTHING } from "./__fixtures__";
import { combineEdits, correctedRules, currentFinding, emptyState, isSoft, marksOf, nextProblem, notChecked, rank, reduce, repairKey, sampleState, screenOf, splitExample, stepOf, type CheckState } from "./model";
import { isMark, splitResult } from "./result";
import { everyDay } from "./days";
import { LIVE_EXAMPLES } from "./live-examples";
import { meet, questionForTeacher, beyondMarks, newWords, atMost, changeMemo, noteForStudents } from "./words";

const started = reduce(emptyState(), { do: "start", text: EXAM_TEXT, source: "paste" });
const withExam = reduce(started, {
  do: "event",
  event: { type: "self_exam", examplesFound: 1, checked: 1, findings: [CONTRADICTION] },
});

describe("fixtures", () => {
  it("match the contract", () => {
    for (const f of [CONDUCT, CONTRADICTION, OMISSION, UNSURE]) FindingSchema.parse(f);
    PolicySchema.parse(POLICY);
    SampleSchema.parse(SAMPLE);
  });
  it("reach the screens they are named after", () => {
    const screens = Object.fromEntries(Object.entries(STATES).map(([k, s]) => [k, screenOf(s.state, [])]));
    expect(screens).toMatchObject({
      paste: "paste", checking: "checking", "cover-down": "cover_up", contradiction: "finding",
      omission: "finding", "readings-disagreed": "finding", "nothing-found": "nothing_found",
      "cannot-check": "cannot_check", "ai-down": "paste", "too-long": "paste",
    });
  });
});

describe("findings", () => {
  it("puts firm results before softer notes, then the worst first, three at most", () => {
    const worst = { ...UNSURE, harm: 999 };
    expect(rank([OMISSION, worst, CONTRADICTION, CONDUCT]).map((f) => f.id)).toEqual([
      CONDUCT.id, CONTRADICTION.id, worst.id,
    ]);
  });
  it("treats an unagreed finding and an omission as softer notes", () => {
    expect([CONDUCT, CONTRADICTION, UNSURE, OMISSION].map(isSoft)).toEqual([false, false, true, true]);
  });
  it("doesn't move the reader when a worse finding arrives", () => {
    const later = reduce(withExam, { do: "search_done", result: { ...NOTHING, findings: [CONDUCT] } });
    expect(later.findings[0].id).toBe(CONDUCT.id);
    expect(currentFinding(later)?.id).toBe(CONTRADICTION.id);
  });
});

describe("the cover-up", () => {
  it("only plays on a real result, once", () => {
    expect(screenOf(started, [])).toBe("checking");
    expect(screenOf(withExam, [])).toBe("cover_up");
    expect(screenOf(reduce(withExam, { do: "cover_done" }), [])).toBe("finding");
  });
  it("never plays for a softer note or a dismissed finding", () => {
    const soft = reduce(started, {
      do: "event",
      event: { type: "self_exam", examplesFound: 1, checked: 1, findings: [{ ...CONTRADICTION, agreed: false }] },
    });
    expect(screenOf(soft, [])).toBe("finding");
    expect(screenOf(withExam, [CONTRADICTION.id])).toBe("finding");
  });
  it("covers only the stated answer", () => {
    const parts = splitExample(CONTRADICTION.example!);
    expect(parts?.answer).toBe("B-");
    expect(`${parts?.before}${parts?.answer}${parts?.after}`).toBe(CONTRADICTION.example!.span.quote);
  });
});

describe("when something fails", () => {
  it("keeps the pasted text", () => {
    const state = reduce(started, { do: "failed", failure: { code: "AI_DOWN" } });
    expect(state).toMatchObject({ view: "paste", text: EXAM_TEXT });
  });
  it("keeps a result that already arrived", () => {
    const state = reduce(withExam, { do: "failed", failure: { code: "AI_DOWN" } });
    expect(screenOf(reduce(state, { do: "cover_done" }), [])).toBe("finding");
  });
  it("says it can't check, not that nothing is wrong, when the search never ran", () => {
    let state = reduce(started, { do: "event", event: { type: "cannot_check", why: "It depends on judgement." } });
    state = reduce(state, { do: "ended" });
    expect(screenOf(state, [])).toBe("cannot_check");
  });
  it("lists each gap once", () => {
    const state = { ...sampleState(SAMPLE), search: { ...NOTHING, gaps: [NOTHING.gaps[0], NOTHING.gaps[0]] } };
    expect(notChecked(state)).toHaveLength(1);
  });
});

describe("text", () => {
  it("drops a highlight whose words aren't at that position", () => {
    const wrong = { ...CONDUCT.sides[0], spans: [{ quote: "not here", start: 0, end: 8 }] };
    expect(marksOf(LATE_TEXT, [wrong])).toEqual([]);
    expect(marksOf(LATE_TEXT, CONDUCT.sides).map((m) => m.tag)).toEqual(["A", "B", "C"]);
  });
  it("leaves the A, B, C tags off letter grades", () => {
    expect(marksOf(EXAM_TEXT, CONTRADICTION.sides).map((m) => m.tag)).toEqual([undefined, undefined]);
    expect(marksOf(EXAM_TEXT, CONTRADICTION.sides)).toHaveLength(2);
  });
  it("combines fixes to different sentences and refuses ones that clash", () => {
    expect(combineEdits("one two three", [{ old: "three", new: "3" }, { old: "one", new: "1" }])).toBe("1 two 3");
    expect(combineEdits("one two three", [{ old: "one two", new: "x" }, { old: "two three", new: "y" }])).toBeNull();
    expect(combineEdits("one one", [{ old: "one", new: "1" }])).toBeNull();
  });
  it("copies the re-checked text", () => {
    let state = reduce(withExam, { do: "answer", id: CONTRADICTION.id, choiceId: "rule" });
    const key = repairKey(CONTRADICTION.id, "rule");
    state = reduce(state, { do: "repair_started", key });
    expect(stepOf(state, CONTRADICTION)).toBe("single");
    for (const event of EXAM_FIX) state = reduce(state, { do: "repair_event", key, event });
    expect(stepOf(state, CONTRADICTION)).toBe("fixed");
    const fixed = EXAM_FIX.find((e) => e.type === "fixed");
    expect(correctedRules(state, CONTRADICTION.id)).toEqual({ text: fixed?.newText, fixes: 1 });
  });
  it("stops offering a problem as the next one once it is fixed or intended", () => {
    let state: CheckState = { ...withExam, findings: [CONDUCT, CONTRADICTION], currentId: CONDUCT.id };
    expect(nextProblem(state, [])?.id).toBe(CONTRADICTION.id);
    expect(nextProblem(state, [CONTRADICTION.id])).toBeUndefined();
    const key = repairKey(CONTRADICTION.id, "rule");
    state = reduce(state, { do: "answer", id: CONTRADICTION.id, choiceId: "rule" });
    state = reduce(state, { do: "repair_started", key });
    for (const event of EXAM_FIX) state = reduce(state, { do: "repair_event", key, event });
    expect(nextProblem({ ...state, currentId: CONDUCT.id }, [])).toBeUndefined();
  });
  it("separates a limit from its number", () => {
    expect(splitResult("at most 50")).toEqual({ before: "at most", main: "50" });
    expect(splitResult("A-")).toEqual({ before: "", main: "A-" });
  });
});

describe("who pays", () => {
  it("offers both fixes and settles only when one is chosen", () => {
    const { state } = STATES.trade;
    expect(stepOf(state, CONDUCT)).toBe("trade");
    const chosen = reduce(state, { do: "pick_fix", id: CONDUCT.id, wishId: "lower" });
    expect(stepOf(chosen, CONDUCT)).toBe("fixed");
    expect(stepOf(reduce(chosen, { do: "pick_fix", id: CONDUCT.id, wishId: undefined }), CONDUCT)).toBe("trade");
  });
  it("says what the main number leaves out, only when there is something", () => {
    expect(beyondMarks(PAYS_LOWER)).toEqual([
      "For 60 of them, the work is no longer accepted at all.",
      "100 students couldn't be compared, because the rules don't say what they get.",
    ]);
    expect(beyondMarks(PAYS_RAISE)).toEqual([]);
    expect(newWords({ old: "Late work gets 70.", new: "Late work gets 70, but never after day 3." })).toBe("but never after day 3.");
    expect(newWords({ old: "Late work gets 70.", new: "No late work." })).toBe("No late work.");
  });
  it("introduces a student in a sentence", () => {
    const student = { work_mark: 80, days_late: 2, attendance: "skipped" };
    expect(meet(POLICY, { student, before: "56", after: "50", effect: "lose" })).toBe(
      "Work worth 80, 2 days late, skipped, no excuse. Before, this got 56. Now it gets 50.",
    );
    expect(meet(POLICY, { student, before: "56", after: "Not accepted", effect: "lose" })).toContain("Now it is not accepted.");
  });
  it("never takes words for a mark", () => {
    expect(["70", "53.6", "B-", "100%"].every(isMark)).toBe(true);
    expect(["Not accepted", "Fail", "A or B"].some(isMark)).toBe(false);
  });
});

describe("one more day", () => {
  const status = (value: string) => ({ op: "is", field: "attendance", value }) as const;
  const mark = { op: "ref", id: "work_mark" } as const;
  const rules = (skipped: Policy["readings"][0]["result"]): Policy => ({
    ...POLICY,
    readings: [{ id: "r", label: "r", because: [], result: { op: "if", when: status("skipped"), then: skipped, else: { op: "min", xs: [mark, { op: "const", value: 50 }] } } }],
  });
  const at = (attendance: string) => ({ work_mark: 100, days_late: 2, attendance });
  const finding: Finding = {
    ...CONDUCT,
    sides: [{ ...CONDUCT.sides[0], student: at("came") }, { ...CONDUCT.sides[1], student: at("skipped") }],
  };
  const before = rules({ op: "div", a: { op: "mul", xs: [mark, { op: "const", value: 7 }] }, by: 10 });

  it("says the gap is closed only when it is, on every day", () => {
    const fixed = everyDay(before, rules({ op: "min", xs: [mark, { op: "const", value: 50 }] }), finding);
    expect(fixed?.closed).toBe(true);
    expect(fixed?.days.map((d) => [d.from, d.to])).toEqual([[0, 1], [2, 2], [3, 3]]);
    expect(fixed?.days[1].sides).toEqual([
      { label: "Came to class", before: "50", after: "50" },
      { label: "Skipped, no excuse", before: "70", after: "50" },
    ]);
    expect(everyDay(before, before, finding)?.closed).toBe(false);
  });
  it("notices a gap that comes back on another day", () => {
    const late = { op: "gte", a: { op: "ref", id: "days_late" }, b: { op: "const", value: 3 } } as const;
    const patchy = rules({ op: "if", when: late, then: mark, else: { op: "const", value: 50 } });
    expect(everyDay(before, patchy, finding)?.closed).toBe(false);
  });
});

describe("a student's question", () => {
  it("quotes the exact words, asks, and accuses nobody", () => {
    const text = questionForTeacher(CONDUCT);
    for (const side of CONDUCT.sides.slice(0, 2)) expect(text).toContain(`"${side.spans[0].quote}"`);
    expect(text).toMatch(/\?/);
    expect(text).not.toMatch(/wrong|unfair|mistake|error|contradict/i);
  });
});

describe("a note for students", () => {
  it("states every result and that it is meant", () => {
    expect(noteForStudents(CONDUCT)).toBe(
      "Note for students: under these rules, the same work can get different results. Came to class: at most 50. Skipped, no excuse: 70. Suspended: 100. This is intended.",
    );
  });
  it("doesn't call it the same work when something was improved", () => {
    const note = noteForStudents({ ...CONDUCT, type: "DROP" });
    expect(note).toContain("improving one thing can lower the result");
    expect(note).not.toContain("same work");
  });
});

describe("a change memo", () => {
  const edits = [{ old: "Late work gets 70.", new: "Late work gets 50." }];
  const memo = (pays: Parameters<typeof changeMemo>[0]["pays"], unchecked: { quote?: string; why: string }[] = []) =>
    changeMemo({ finding: CONDUCT, edits, pays, checked: "Checked by code on every day.", unchecked });

  it("has the problem, both wordings, the counts and the caveat", () => {
    const text = memo(PAYS_LOWER, [{ quote: "Ask me first.", why: "This depends on the teacher's judgement." }]);
    for (const part of [
      CONDUCT.headline,
      '"Late work gets 70."',
      '"Late work gets 50."',
      "440 of 2,000 invented students change.",
      "Lose: 440, up to 20 points.",
      "Gain: nobody.",
      "For 60 of them, the work is no longer accepted at all.",
      "100 students couldn't be compared",
      "Invented students, including some edge cases. Not a prediction about a class.",
      "Checked by code on every day.",
      `"Ask me first." This depends on the teacher's judgement.`,
    ]) expect(text).toContain(part);
    expect(text).not.toMatch(/%| in a class of /);
  });
  it("says so when nobody could be counted, and never promises that all was checked", () => {
    expect(memo("failed")).toContain("We couldn't count who gains and who loses.");
    expect(memo(undefined)).toContain("isn't a promise that nothing was missed");
  });
  it("reads well for tiny and single-point changes", () => {
    expect(atMost("20")).toBe("up to 20 points");
    expect(atMost("1")).toBe("up to 1 point");
    expect(atMost("less than 0.01")).toBe("by less than 0.01 points");
    expect(memo({ ...PAYS_LOWER, largestLoss: "less than 0.01" })).toContain("Lose: 440, by less than 0.01 points.");
  });
});

describe("live examples", () => {
  it("are short, distinct and ready to send", () => {
    expect(new Set(LIVE_EXAMPLES.map((e) => e.id)).size).toBe(LIVE_EXAMPLES.length);
    for (const { text } of LIVE_EXAMPLES) {
      expect(text).toBe(text.trim());
      expect(text.length).toBeLessThan(400);
    }
  });
});
