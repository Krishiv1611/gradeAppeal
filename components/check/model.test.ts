import { describe, expect, it } from "vitest";
import { FindingSchema, PolicySchema, SampleSchema } from "@/lib/contract";
import { CONDUCT, CONTRADICTION, EXAM_FIX, EXAM_TEXT, LATE_TEXT, OMISSION, POLICY, SAMPLE, STATES, UNSURE, NOTHING } from "./__fixtures__";
import { combineEdits, correctedRules, currentFinding, emptyState, isSoft, marksOf, notChecked, rank, reduce, sampleState, screenOf, splitExample } from "./model";
import { splitResult } from "./sides";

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
    let state = reduce(withExam, { do: "repair_started", id: CONTRADICTION.id, choiceId: "rule", saved: false });
    for (const event of EXAM_FIX) state = reduce(state, { do: "repair_event", id: CONTRADICTION.id, event });
    const fixed = EXAM_FIX.find((e) => e.type === "fixed");
    expect(correctedRules(state, CONTRADICTION.id)).toEqual({ text: fixed?.newText, fixes: 1 });
  });
  it("separates a limit from its number", () => {
    expect(splitResult("at most 50")).toEqual({ before: "at most", main: "50" });
    expect(splitResult("A-")).toEqual({ before: "", main: "A-" });
  });
});
