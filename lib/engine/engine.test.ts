import { describe, expect, it } from "vitest";
import { FindingSchema, PolicySchema, type Expr, type Policy, type Student } from "../contract";
import { compareRepair, evaluateReading, searchPolicy, whoPays } from "./index";
import { whoPaysStudents } from "./who-pays";
import { handle } from "./worker";
import { explain } from "./evaluate";
import { cmp } from "./fraction";
import { Runner, identityBindings, makeSpace, toStudent } from "./space";
import {
  attendance, c, cmpc, handbook, is, late, latePenalty, max, min, minus, percent, plus, policy, ref, span, times, when, work,
} from "./fixtures";

const run = (p: Policy, s: Student) => evaluateReading(p, p.readings[0], s);
const value = (p: Policy, s: Student) => {
  const r = run(p, s);
  if (r.kind !== "value") throw new Error(r.kind);
  return r;
};
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

describe("evaluateReading", () => {
  const weighted = policy([percent("hw", "Homework"), percent("exam", "Exam")], [{
    id: "r1", label: "As written", because: [],
    result: plus(times(c(0.4, "40% homework"), ref("hw")), times(c(0.6, "60% exam"), ref("exam"))),
    passed: cmpc("gte", ref("result"), c(50, "50 to pass")),
  }]);

  it("adds 0.4 x 2 and 0.6 x 82 to exactly 50, and that passes", () => {
    const r = value(weighted, { hw: 2, exam: 82 });
    expect(r.value).toEqual({ n: 50n, d: 1n });
    expect(r.text).toBe("50");
    expect(r.passed).toBe(true);
    expect(r.steps).toEqual(["0.4 × 2 = 0.8", "0.6 × 82 = 49.2", "0.8 + 49.2 = 50", "50 is at least 50, so this is a pass"]);
    expect(value(weighted, { hw: 1, exam: 82 }).passed).toBe(false);
  });

  it("writes steps a person can add up", () => {
    const p = policy([work], minus(ref("work_mark"), c(30, "30 points off")));
    const r = value(p, { work_mark: 100 });
    expect(r.steps).toEqual(["100 - 30 = 70"]);
    expect(r.spans.map((s) => s.quote)).toEqual(["30 points off"]);
  });

  it("points only at the words that caused the result", () => {
    const p = handbook();
    const quotes = (s: Student) => value(p, s).spans.map((x) => x.quote);
    expect(quotes({ work_mark: 100, days_late: 2, status: "present" })).toEqual(["two days late", "a maximum of 50"]);
    expect(quotes({ work_mark: 100, days_late: 2, status: "unexcused_absence" })).toEqual(["no higher than 70"]);
    expect(quotes({ work_mark: 100, days_late: 2, status: "suspended" })).toEqual(["suspended students receive full credit"]);
    // The cap does not bind for a 60, so it is not the cause.
    expect(quotes({ work_mark: 60, days_late: 2, status: "unexcused_absence" })).toEqual(["unexcused absences"]);
  });

  it("meets a gap only on the branch that is taken", () => {
    const gap: Expr = { op: "undecided", why: "The rules do not cover work more than two days late." };
    const p = policy([work, late], when(cmpc("gt", ref("days_late"), c(2)), gap, ref("work_mark")));
    expect(run(p, { work_mark: 80, days_late: 2 }).kind).toBe("value");
    expect(run(p, { work_mark: 80, days_late: 3 })).toEqual({ kind: "undecided", why: gap.why });
  });

  it("treats min and max with a gap as a gap", () => {
    const gap: Expr = { op: "undecided", why: "No cap is given." };
    for (const e of [min(c(5), gap), max(gap, c(5))]) expect(run(policy([work], e), { work_mark: 1 }).kind).toBe("undecided");
  });

  it("reports a missing value or an unknown name instead of guessing", () => {
    expect(run(policy([work], ref("work_mark")), {}).kind).toBe("undecided");
    expect(run(policy([work], ref("nothing")), { work_mark: 1 }).kind).toBe("undecided");
    expect(run(policy([work, attendance], when(is("expelled"), c(0), c(1))), { work_mark: 1, status: "present" }).kind).toBe("undecided");
  });

  it("rounds exactly", () => {
    const r = (x: number, mode: "half_up" | "up" | "down", places: number) =>
      value(policy([work], { op: "round", x: c(x), mode, places }), { work_mark: 0 }).text;
    expect([r(1.005, "half_up", 2), r(89.5, "half_up", 0), r(89.4, "up", 0), r(89.9, "down", 0), r(-1.5, "down", 0)]).toEqual(["1.01", "90", "90", "89", "-2"]);
    const third = value(policy([work], { op: "div", a: ref("work_mark"), by: 3 }), { work_mark: 200 });
    expect(third.value).toEqual({ n: 200n, d: 3n });
    expect(third.steps).toEqual(["200 ÷ 3 ≈ 66.67"]);
    // A small number is never printed as 0 in the working.
    const small = value(policy([work], { op: "div", a: ref("work_mark"), by: 900 }), { work_mark: 1 });
    expect(small.steps).toEqual(["1 ÷ 900 ≈ 0.0011"]);
  });

  it("agrees with the fast evaluator on random policies", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const fields = [percent("hw", "Homework", { max: 5 }), percent("exam", "Exam", { step: 12.5 }), attendance];
    const cond = (d: number): ReturnType<typeof is> => {
      const k = next(d > 0 ? 6 : 3);
      if (k === 0) return is(attendance.kind === "status" ? attendance.values[next(4)].id : "");
      if (k < 3) return cmpc((["lt", "lte", "gt", "gte", "eq"] as const)[next(5)], expr(d - 1), expr(d - 1));
      if (k === 3) return { op: "not", x: cond(d - 1) };
      return { op: k === 4 ? "and" : "or", xs: [cond(d - 1), cond(d - 1)] };
    };
    const expr = (d: number): Expr => {
      const k = next(d > 0 ? 11 : 3);
      if (k === 0) return c([0.4, 0.1, 30, -2.5, 1e-7, 89.99][next(6)]);
      if (k < 3) return ref(["hw", "exam"][next(2)]);
      if (k < 7) return { op: (["add", "mul", "min", "max"] as const)[k - 3], xs: [expr(d - 1), expr(d - 1), expr(d - 1)] };
      if (k === 7) return minus(expr(d - 1), expr(d - 1));
      if (k === 8) return { op: "div", a: expr(d - 1), by: [3, 0.7][next(2)] };
      if (k === 9) return when(cond(d - 1), expr(d - 1), next(6) ? expr(d - 1) : { op: "undecided", why: "gap" });
      return { op: "round", x: expr(d - 1), mode: (["half_up", "up", "down"] as const)[next(3)], places: next(3) };
    };
    const space = makeSpace(fields);
    let compared = 0;
    for (let i = 0; i < 400; i++) {
      const reading = { id: "r", label: "r", because: [], result: expr(4), passed: cond(2) };
      const fast = new Runner(space, reading, identityBindings(space));
      for (let k = 0; k < 10; k++) {
        const x = space.axes.map((a) => next(a.size));
        const a = fast.at(x);
        const b = explain(fields, reading, toStudent(space, x));
        expect(a.value.d === 0).toBe(b.value.d === 0);
        if (a.value.d === 0) continue;
        compared++;
        expect(cmp(a.value, b.value)).toBe(0);
        expect(a.pass).toBe(b.passed === undefined ? 3 : b.passed ? 1 : 2);
      }
    }
    expect(compared).toBeGreaterThan(2000);
  });
});

describe("searchPolicy", () => {
  it("finds that skipping beats attending: 50, 70, 100", () => {
    const r = searchPolicy(handbook());
    expect(r.exhaustive).toBe(true);
    expect(r.tried).toBe(101 * 11 * 4);
    expect(r.gaps).toEqual([]);
    expect(r.findings).toHaveLength(1);
    const [f] = r.findings;
    expect(FindingSchema.parse(plain(f))).toEqual(plain(f));
    expect(f.type).toBe("CONDUCT");
    expect(f.sides.map((s) => [s.label, s.result])).toEqual([["Present", "50"], ["Unexcused absence", "70"], ["Suspended", "100"]]);
    expect(f.sides[0].student).toEqual({ work_mark: 100, days_late: 2, status: "present" });
    expect(f.question).toBe("Should skipping class ever beat coming to class?");
    expect(f.headline).toBe("Skipping class beats coming to class. With everything else the same, it gets 70 instead of 50.");
    expect(f.choices.map((x) => [x.label, x.wanted === null])).toEqual([["No", false], ["Yes, that's intended", true]]);
    expect(f.situation).not.toMatch(/\b(50|70)\b/);
  });

  it("quotes labels it does not know, and never reads 'not present' as present", () => {
    const status = { ...attendance, values: [{ id: "a", label: "Not present, called ahead", conduct: 1 }, { id: "b", label: "Not present", conduct: 2 }] };
    const r = searchPolicy(policy([status as typeof attendance], when(is("a"), c(1), c(2))));
    expect(r.findings[0].question).toBe("Should “Not present” ever beat “Not present, called ahead”?");
  });

  it("ignores situations that are not about behaviour", () => {
    const status = { id: "status", kind: "status" as const, label: "Course", values: [{ id: "a", label: "Honours" }, { id: "b", label: "Regular", conduct: 2 }] };
    expect(searchPolicy(policy([status], when(is("a"), c(1), c(2)))).findings).toEqual([]);
  });

  it("finds nothing in a clean policy", () => {
    const clean = policy([percent("hw", "Homework"), late, attendance], max(c(0), minus(
      minus(ref("hw"), times(c(10), ref("days_late"))), when({ op: "or", xs: [is("unexcused_absence"), is("suspended")] }, c(20), c(0)))));
    expect(searchPolicy(clean)).toEqual({ findings: [], tried: 101 * 11 * 4, exhaustive: true, gaps: [] });
  });

  it("does not mistake 49.999 for a fail", () => {
    const p = policy([percent("hw", "Homework"), percent("exam", "Exam")], [{ id: "r", label: "r", because: [],
      result: plus(times(c(0.4), ref("hw")), times(c(0.6), ref("exam"))), passed: cmpc("gte", ref("result"), c(50)) }]);
    expect(searchPolicy(p).findings).toEqual([]);
  });

  it("reports a drop of 0.6 points", () => {
    // From 90 on, a different formula applies and takes 1.6 off.
    const p = policy([percent("hw", "Homework")], when(cmpc("gte", ref("hw"), c(90, "90 or more")), minus(ref("hw"), c(1.6, "less 1.6")), ref("hw")));
    const r = searchPolicy(p);
    expect(r.findings).toHaveLength(1);
    const [f] = r.findings;
    expect(f.type).toBe("DROP");
    expect(f.sides.map((s) => [s.label, s.result])).toEqual([["Homework: 89%", "89"], ["Homework: 90%", "88.4"]]);
    expect(f.headline).toMatch(/homework improved from 89% to 90%\. The result fell from 89 to 88\.4\.$/);
  });

  it("puts a lost pass first, even when the number rises", () => {
    const p = policy([percent("hw", "Homework"), percent("exam", "Exam")], [{ id: "r", label: "r", because: [], result: ref("exam"),
      passed: { op: "and", xs: [cmpc("gte", ref("result"), c(50, "50 to pass")), { op: "not", x: cmpc("gte", ref("exam"), c(95, "95 is suspicious")) }] } }]);
    const [f] = searchPolicy(p).findings;
    expect(f.sides.map((s) => s.result)).toEqual(["Pass", "Fail"]);
    expect(f.sides[1].spans.map((s) => s.quote)).toEqual(["95 is suspicious"]);
  });

  it("counts one cliff once, although two marks can cross it", () => {
    const avg = () => plus(times(c(0.5), ref("hw")), times(c(0.5), ref("exam")));
    const p = policy([percent("hw", "Homework"), percent("exam", "Exam")], when(cmpc("gte", avg(), c(90)), c(85), avg()));
    const r = searchPolicy(p);
    expect(r.findings).toHaveLength(1);
    const s = r.findings[0].sides[0].student!;
    expect(Math.min(Number(s.hw), Number(s.exam))).toBeGreaterThanOrEqual(75); // believable
  });

  it("shows every gap and still finds what it can", () => {
    const p = handbook(undefined, when(cmpc("gt", ref("days_late"), c(5)), { op: "undecided", why: "After five days the rules say nothing." }, latePenalty()),
      { op: "undecided", why: "Suspension is up to the teacher.", span: span("teacher discretion") });
    const r = searchPolicy(p);
    expect(r.gaps.map((g) => g.why).sort()).toEqual(["After five days the rules say nothing.", "Suspension is up to the teacher."]);
    expect(r.findings[0].sides.map((s) => s.label)).toEqual(["Present", "Unexcused absence", "Excused absence"]);
  });

  const lowest = (examples: Policy["examples"] = []) => policy([percent("hw", "Homework"), percent("exam", "Exam")], [
    { id: "a", label: "The bonus is added before the cap", because: [span("plus 5, up to 100")], result: min(c(100), plus(ref("hw"), c(5))) },
    { id: "b", label: "The bonus is added after the cap", because: [span("plus 5")], result: plus(min(c(100), ref("hw")), c(5)) },
  ], { examples });

  it("finds one student with two results", () => {
    const [f, ...rest] = searchPolicy(lowest()).findings;
    expect(rest).toEqual([]);
    expect(f.type).toBe("SPLIT");
    expect(f.question).toBe("Which did you mean?");
    expect(f.sides.map((s) => s.result)).toEqual(["100", "105"]);
    expect(f.choices.map((x) => x.target)).toEqual(["100", "105"]);
    expect(f.sides[0].student).toEqual(f.sides[1].student);
  });

  it("asks about a split where the two results are easy to tell apart", () => {
    const off = (by: Expr) => max(c(0), minus(ref("work_mark"), times(ref("deductions"), by)));
    const p = policy([work, { ...late, id: "deductions", label: "Deductions", unit: "count" } as Policy["fields"][number]], [
      { id: "a", label: "5% of the maximum", because: [], result: off(c(5)) },
      { id: "b", label: "5% of the mark", because: [], result: off(times(c(0.05), ref("work_mark"))) },
    ]);
    const [f] = searchPolicy(p).findings;
    expect(Math.abs(Number(f.sides[0].result) - Number(f.sides[1].result))).toBeGreaterThanOrEqual(5);
    expect(Number(f.sides[0].student!.work_mark)).toBeGreaterThanOrEqual(50);
    expect(Number(f.sides[0].student!.deductions)).toBeLessThanOrEqual(5);
    console.log("split:", f.headline, f.situation);
  });

  it("drops a reading that the policy's own example rules out", () => {
    const examples = [{ span: span("98 becomes 100"), student: { hw: 98, exam: 0 }, expected: "100" }];
    expect(searchPolicy(lowest(examples)).findings).toEqual([]);
  });

  it("says exhaustive only when everyone was tried, and is repeatable", () => {
    const p = handbook();
    const a = searchPolicy(p, { maxStudents: 1000, seed: 3 });
    expect(a.exhaustive).toBe(false);
    expect(a.tried).toBeLessThanOrEqual(1000);
    expect(searchPolicy(p, { maxStudents: 1000, seed: 3 })).toEqual(a);
    expect(a.findings.map((f) => f.id)).toEqual(searchPolicy(p).findings.map((f) => f.id));
    expect(searchPolicy(p, { agreed: false }).findings[0].agreed).toBe(false);
  });

  const seven = () => {
    const ids = ["quizzes", "homework", "project", "midterm", "final"];
    const average = () => plus(...ids.map((id, i) => times(c([0.1, 0.2, 0.2, 0.2, 0.3][i]), ref(id))));
    return policy([...ids.map((id) => percent(id, id)), { id: "late_arrivals", kind: "number", label: "Late arrivals", unit: "count", min: 0, max: 20, step: 1, better: "down" }, attendance], [{
      id: "r", label: "r", because: [],
      result: minus(when(cmpc("gte", ref("homework"), c(90)), min(average(), c(88)), average()), when(cmpc("gte", ref("late_arrivals"), c(3)), c(5), c(0))),
      passed: cmpc("gte", ref("result"), c(60)),
    }, { id: "r2", label: "r2", because: [], result: average(), passed: cmpc("gte", ref("result"), c(60)) }]);
  };
  it("handles seven fields and two readings in about a second", () => {
    const start = performance.now();
    const r = searchPolicy(seven());
    const ms = performance.now() - start;
    console.log(`seven fields, two readings: ${Math.round(ms)} ms, ${r.tried} students`);
    expect(ms).toBeLessThan(3000);
    expect(r.exhaustive).toBe(false);
    for (let seed = 2; seed < 7; seed++) expect(searchPolicy(seven(), { seed }).findings).toHaveLength(2);
    const [f] = r.findings.filter((q) => q.type === "DROP");
    const repaired = seven();
    repaired.readings = repaired.readings.map((q) => ({ ...q, result: seven().readings[1].result }));
    const from = performance.now();
    expect(compareRepair(seven(), repaired, f, f.choices[0]).ok).toBe(true); // it now says what the second reading said
    expect(compareRepair(seven(), seven(), f, f.choices[0]).ok).toBe(false);
    const alone = (p: Policy) => ({ ...p, readings: p.readings.slice(0, 1) });
    const capless = alone(seven());
    capless.readings[0].result = JSON.parse(JSON.stringify(capless.readings[0].result).replace('"value":88', '"value":100'));
    const [g] = searchPolicy(alone(seven())).findings;
    expect(compareRepair(alone(seven()), capless, g, g.choices[0])).toMatchObject({ ok: true });
    // A change that only touches weak students must be noticed in a sampled search too.
    const harsh = JSON.parse(JSON.stringify(capless)) as Policy;
    harsh.readings[0].result = when(cmpc("lt", ref("midterm"), c(7)), c(0), harsh.readings[0].result);
    expect(compareRepair(alone(seven()), harsh, g, g.choices[0])).toMatchObject({ ok: false });
    console.log(`four repair checks: ${Math.round(performance.now() - from)} ms`);
    expect(r.findings.map((f) => f.type).sort()).toEqual(["DROP", "SPLIT"]);
  }, 30_000);
});

describe("not_accepted", () => {
  const no: Expr = { op: "not_accepted", span: span("will not be accepted") };
  const gap: Expr = { op: "undecided", why: "gap" };
  const kind = (e: Expr) => {
    const r = run(policy([work], e), { work_mark: 80 });
    return r.kind === "value" ? r.text : r.kind;
  };
  it("wins a min, loses a max, survives arithmetic, and gives way only to a gap", () => {
    expect([min(c(70), no), max(no, c(0)), max(no, no), plus(c(5), no), minus(no, c(1)), minus(c(1), no), times(c(0), no)].map(kind))
      .toEqual(["not_accepted", "0", "not_accepted", "not_accepted", "not_accepted", "not_accepted", "not_accepted"]);
    expect([{ op: "div" as const, a: no, by: 2 }, { op: "round" as const, x: no, mode: "up" as const, places: 0 }].map(kind)).toEqual(["not_accepted", "not_accepted"]);
    expect([min(no, gap), min(gap, no), max(no, gap), plus(no, gap), min(c(0), gap)].map(kind)).toEqual(Array(5).fill("undecided"));
  });
  it("is below every number and equal only to itself", () => {
    const test = (op: "lt" | "lte" | "eq" | "gte", a: Expr, b: Expr) => kind(when(cmpc(op, a, b), c(1), c(2)));
    expect([test("lt", no, c(-1000)), test("eq", no, c(0)), test("eq", no, no), test("gte", c(0), no), test("gte", no, c(0))]).toEqual(["1", "2", "1", "1", "2"]);
  });
  it("says so, with the words that cause it", () => {
    expect(run(handbook(), { work_mark: 100, days_late: 3, status: "present" })).toEqual({
      kind: "not_accepted", text: "Not accepted",
      steps: ["Days late (3) is more than 0", "Days late (3) is not equal to 1", "Days late (3) is not equal to 2", "The work is not accepted, so there is no mark"],
      spans: [expect.objectContaining({ quote: "not accepted after that" })],
    });
  });
  it("gives 50, 70, 100 on day 2 and Not accepted, 70, 100 on day 3", () => {
    const on = (day: number) => ["present", "unexcused_absence", "suspended"].map((status) => {
      const r = run(handbook(), { work_mark: 100, days_late: day, status });
      return r.kind === "undecided" ? r.why : r.text;
    });
    expect(on(2)).toEqual(["50", "70", "100"]);
    expect(on(3)).toEqual(["Not accepted", "70", "100"]);
  });
  it("neither passes nor fails, whatever the pass rule says", () => {
    const skipped = is("unexcused_absence");
    const p = (result: Expr, passed = skipped as ReturnType<typeof is>) => policy([percent("hw", "Homework"), attendance], [{ id: "r", label: "r", because: [], result, passed }]);
    expect(searchPolicy(p(no)).findings).toEqual([]);
    expect(searchPolicy(p(no, cmpc("eq", ref("hw"), c(80)))).findings).toEqual([]);
    expect(searchPolicy(p(when(is("present"), c(0.5), no))).findings).toEqual([]); // refused is worse than a failing mark
    const r = evaluateReading(p(no), p(no).readings[0], { hw: 1, status: "unexcused_absence" });
    expect(r.kind).toBe("not_accepted");
    expect(r.kind === "not_accepted" && r.steps).toEqual(["The work is not accepted, so there is no mark"]);
  });
  it("counts as refused in whoPays although two readings have different pass rules", () => {
    const two = (result: Expr) => policy([percent("hw", "Homework")], [0, 200].map((mark) => ({ id: `r${mark}`, label: `r${mark}`, because: [], result, passed: cmpc("gte", ref("hw"), c(mark)) })));
    const old = two(c(65));
    old.readings[1].passed = old.readings[0].passed;
    expect(whoPays(old, two(no))).toMatchObject({ students: 101, lose: 101, nowRefused: 101, notCompared: 0 });
  });
  it("is a real difference in conduct, even against a zero", () => {
    const [f] = searchPolicy(handbook(c(0), no)).findings;
    expect(f.type).toBe("CONDUCT");
    expect(f.sides.slice(0, 2).map((s) => s.result)).toEqual(["Not accepted", "0"]);
  });
});

describe("grading scale", () => {
  const scale = [
    { letter: "F", min: 0, passes: false, span: span("below 60 is an F") }, { letter: "D", min: 60, span: span("60 D") }, { letter: "A", min: 90, passes: true, span: span("90 A") },
  ];
  it("adds the letter and pass from the policy's own scale, and assumes none", () => {
    const [f] = searchPolicy({ ...handbook(), scale }).findings;
    expect(f.sides.map((s) => [s.result, s.letter, s.passes])).toEqual([["50", "F", false], ["70", "D", undefined], ["100", "A", true]]);
    expect(searchPolicy(handbook()).findings[0].sides.some((s) => "letter" in s || "passes" in s)).toBe(false);
  });
  it("uses a letter in the policy's own example to rule out a reading", () => {
    const readings = [70, 95].map((n) => ({ id: `r${n}`, label: `r${n}`, because: [], result: c(n) }));
    const examples = [{ span: span("gets a D"), student: { work_mark: 1 }, expected: "D" }];
    expect(searchPolicy(policy([work], readings, { scale, examples })).findings).toEqual([]);
    expect(searchPolicy(policy([work], readings, { scale })).findings).toHaveLength(1);
  });
});

/** Both days that were too harsh on students in class now give 70 at most. */
const raised = () => min(ref("work_mark"), when(cmpc("lte", ref("days_late"), c(0)), c(100), c(70)));

describe("compareRepair", () => {
  const before = handbook();
  const [finding] = searchPolicy(before).findings;
  const no = finding.choices[0];
  const [lower, raise] = no.wishes!;
  const try_ = (after: Policy, wish = lower) => compareRepair(before, after, finding, no, wish);

  it("offers two ways to fix it, in the words of the labels", () => {
    expect(no.wishes).toEqual([
      { id: "lower", label: "Lower the student who skipped",
        wanted: "A student with an unexcused absence must never get more than a student who came to class and handed in the same work on the same day, on any day. If the work would be refused from the student who came, it is refused from the absent student too. Do not change anything for students who came." },
      { id: "raise", label: "Raise the student who came",
        wanted: "A student who came to class must never get less than a student with an unexcused absence would get for the same work on the same day, on any day, including the third day and later. Do not lower anyone." },
    ]);
  });

  it("lower: accepts a rewrite where skipping follows the late rules too", () => {
    const r = try_(handbook(min(c(70), latePenalty())));
    expect(r.ok && r.sides.map((s) => s.result)).toEqual(["50", "50", "100"]);
    // Others may change. whoPays counts them.
    expect(try_(handbook(min(c(70), latePenalty()), undefined, min(ref("work_mark"), c(90)))).ok).toBe(true);
  });

  it("lower: rejects changing the student who came, even upwards", () => {
    expect(try_(handbook(min(c(70), latePenalty()), raised()))).toMatchObject({ ok: false, reason: expect.stringContaining("meant to leave alone") });
  });

  it("raise: accepts a rewrite where late work in class also gets up to 70", () => {
    const r = try_(handbook(undefined, raised()), raise);
    expect(r.ok && r.sides.map((s) => s.result)).toEqual(["70", "70", "100"]);
  });

  it("raise: rejects one that leaves the third day, or that lowers anyone at all", () => {
    const secondDayOnly = when(cmpc("eq", ref("days_late"), c(2)), min(ref("work_mark"), c(70)), latePenalty());
    expect(try_(handbook(undefined, secondDayOnly), raise)).toMatchObject({ ok: false, reason: expect.stringMatching(/still gets a better result.*70 against Not accepted.*3 days late/) });
    expect(try_(handbook(undefined, raised(), min(ref("work_mark"), c(99))), raise)).toMatchObject({ ok: false, reason: expect.stringMatching(/takes marks away.*suspended.*from 100 to 99/) });
    expect(try_(handbook(min(c(70), latePenalty())), raise).ok).toBe(false);
  });

  it("without a wish, either fix will do", () => {
    const any = (after: Policy) => compareRepair(before, after, finding, no).ok;
    expect([any(handbook(min(c(70), latePenalty()))), any(handbook(undefined, raised())), any(before)]).toEqual([true, true, false]);
  });

  it("matches renamed and reordered fields after a blind re-translation", () => {
    const renamed = JSON.parse(JSON.stringify(handbook(min(c(70), latePenalty())))
      .replaceAll('"days_late"', '"lateness"').replaceAll('"unexcused_absence"', '"unexcused"').replaceAll('"field":"status"', '"field":"kind"').replaceAll('"id":"status"', '"id":"kind"')
      .replace('"label":"Attendance"', '"label":"Situation"')) as Policy;
    renamed.fields.reverse();
    const r = try_(PolicySchema.parse(renamed));
    expect(r.ok && r.sides.map((s) => s.result)).toEqual(["50", "50", "100"]);
    expect(whoPays(before, renamed)).toEqual(whoPays(before, handbook(min(c(70), latePenalty()))));
  });

  it("rejects a rewrite that leaves the problem, here or on another day", () => {
    expect(try_(handbook(min(ref("work_mark"), c(60))))).toMatchObject({ ok: false, reason: expect.stringContaining("still gets a better result") });
    expect(try_(handbook(min(ref("work_mark"), c(50)))).ok).toBe(false); // right on day 2, wrong from day 3
  });

  it("rejects a rewrite after which the rules no longer say", () => {
    expect(try_(handbook({ op: "undecided", why: "?" }))).toMatchObject({ ok: false, reason: expect.stringContaining("no longer give") });
  });

  it("explains a field that cannot be matched", () => {
    const other = { ...handbook(), fields: [work, { ...late, id: "hours", label: "Hours late" }, attendance] };
    expect(try_(other)).toMatchObject({ ok: false, reason: expect.stringContaining("Days late") });
  });

  const cliff = (top: Expr) => policy([percent("hw", "Homework")], when(cmpc("gte", ref("hw"), c(90)), top, ref("hw")));
  it("checks a drop: fixed, not fixed, and a bystander changed", () => {
    const p = cliff(c(85));
    const [f] = searchPolicy(p).findings;
    const check = (after: Policy) => compareRepair(p, after, f, f.choices[0]);
    expect(check(cliff(ref("hw")))).toMatchObject({ ok: true, sides: [{ result: "89" }, { result: "90" }] });
    expect(check(cliff(c(88)))).toMatchObject({ ok: false, reason: expect.stringContaining("still lowers") });
    expect(compareRepair(p, policy(p.fields, minus(ref("hw"), c(1))), f, f.choices[0], f.choices[0].wishes![1]))
      .toMatchObject({ ok: false, reason: expect.stringContaining("takes marks away") });
  });

  it("keeps the promise of each way to fix a drop", () => {
    const p = cliff(minus(ref("hw"), c(1.6)));
    const [f] = searchPolicy(p).findings;
    const [low, high] = f.choices[0].wishes!;
    expect([low.label, high.label]).toEqual(["Lower the student with homework at 89%", "Raise the student with homework at 90%"]);
    const check = (after: Expr, wish: typeof low) => compareRepair(p, policy(p.fields, after), f, f.choices[0], wish).ok;
    expect(check(ref("hw"), high)).toBe(true);
    expect(check(ref("hw"), low)).toBe(false); // 95 and others above the line change
    expect(check(minus(ref("hw"), c(1.6)), low)).toBe(true); // below 90 comes down, 90 and up stay
    expect(check(minus(ref("hw"), c(1.6)), high)).toBe(false);
  });

  it("checks a rule on an average", () => {
    const avg = () => plus(times(c(0.5), ref("hw")), times(c(0.5), ref("exam")));
    const p = policy([percent("hw", "Homework"), percent("exam", "Exam")], when(cmpc("gte", avg(), c(90)), c(85), avg()));
    const [f] = searchPolicy(p).findings;
    const start = performance.now();
    expect(compareRepair(p, policy(p.fields, avg()), f, f.choices[0]).ok).toBe(true);
    expect(compareRepair(p, policy(p.fields, min(c(85), avg())), f, f.choices[0]).ok).toBe(true);
    // Capping everyone at 80 takes 5 marks from the very students who already got too little.
    expect(compareRepair(p, policy(p.fields, min(c(80), avg())), f, f.choices[0]).ok).toBe(false);
    console.log(`three average repairs: ${Math.round(performance.now() - start)} ms`);
  });

  it("finds and repairs a late day that costs less than an earlier one", () => {
    const p = policy([work, late], minus(ref("work_mark"), when(cmpc("eq", ref("days_late"), c(2)), c(30), when(cmpc("eq", ref("days_late"), c(0)), c(0), c(10)))));
    const [f] = searchPolicy(p).findings;
    expect(f.headline).toMatch(/ handed the work in 2 days late instead of 3 days late\. The result fell from 90 to 70\.$/);
    expect(f.question).toBe("Should handing work in earlier ever lower the result?");
    const fixed = policy(p.fields, minus(ref("work_mark"), when(cmpc("eq", ref("days_late"), c(0)), c(0), c(10))));
    expect(compareRepair(p, fixed, f, f.choices[0]).ok).toBe(true);
  });

  it("does not accept a rewrite that loses the pass mark", () => {
    const reading = (passed: boolean) => [{ id: "r", label: "r", because: [], result: when(cmpc("gte", ref("hw"), c(90)), c(40), ref("hw")), ...(passed ? { passed: cmpc("gte", ref("result"), c(50)) } : {}) }];
    const p = policy([percent("hw", "Homework")], reading(true));
    const [f] = searchPolicy(p).findings;
    expect(f.headline).toMatch(/from a pass to a fail/);
    expect(compareRepair(p, policy(p.fields, reading(false)), f, f.choices[0])).toMatchObject({ ok: false, reason: expect.stringContaining("pass mark") });
  });

  it("checks a split: every reading must give the chosen result, and no one else moves", () => {
    const cap = min(c(100), plus(ref("hw"), c(5)));
    const loose = plus(min(c(100), ref("hw")), c(5));
    const two = (a: Expr, b: Expr) => policy([percent("hw", "Homework")], [
      { id: "a", label: "Before the cap", because: [], result: a }, { id: "b", label: "After the cap", because: [], result: b }]);
    const p = two(cap, loose);
    const [f] = searchPolicy(p).findings;
    const check = (after: Policy) => compareRepair(p, after, f, f.choices[0]);
    expect(check(policy(p.fields, cap))).toMatchObject({ ok: true, sides: [{ result: "100" }, { result: "100" }] });
    expect(check(p)).toMatchObject({ ok: false, reason: expect.stringContaining("still be read") });
    expect(check(policy(p.fields, min(c(100), plus(ref("hw"), c(6))))).ok).toBe(false);
  });

  it("does nothing for an intended result", () => {
    expect(compareRepair(before, before, finding, finding.choices[1]).ok).toBe(false);
  });
});

describe("whoPays", () => {
  /*
   * By hand. Work is 0, 10, ... 100 (11 values), 0 to 3 days late, came or skipped: 88 students.
   * Old rules  came: on time full, day 1 at most 70, day 2 at most 50, day 3 refused. Skipped: at most 70.
   * Lower: skipped follows the late rules too, at most 70.
   *   Day 2, skipped: work 60 -> 50 (10 less), 70, 80, 90, 100 -> 50 instead of 70 (20 less). 5 lose.
   *   Day 3, skipped: all 11 are now refused. 11 lose.
   *   16 lose, nobody gains, largest loss 20, 11 now refused.
   * Raise: late work from a student who came gets up to 70 on every day.
   *   Day 2, came: 60 -> 60 instead of 50, 70 to 100 -> 70 instead of 50. 5 gain, at most 20.
   *   Day 3, came: all 11 now accepted.
   */
  const small = (p: Policy): Policy => ({ ...p, fields: [{ ...work, step: 10 }, { ...late, max: 3 }, { ...attendance, values: attendance.kind === "status" ? attendance.values.filter((v) => /^present|unexcused/.test(v.id)) : [] }] as Policy["fields"] });
  const two = (skipped: Expr, came: Expr) => small(policy([], when(is("present"), came, skipped)));
  const cap = () => min(ref("work_mark"), c(70));
  const old = two(cap(), latePenalty());

  it("matches a case worked out by hand: lower", () => {
    const r = whoPays(old, two(min(c(70), latePenalty()), latePenalty()));
    expect(r).toMatchObject({ students: 88, changed: 16, gain: 0, lose: 16, largestGain: null, largestLoss: "20", nowRefused: 11, nowAccepted: 0, notCompared: 0 });
    expect(r.simplestGain).toBeUndefined();
    expect(r.simplestLoss).toEqual({ student: { work_mark: 100, days_late: 2, status: "unexcused_absence" }, before: "70", after: "50", effect: "lose" });
    expect(r.dots.map((d) => d.effect)).toEqual(["lose", "same", "same", "same"]); // 88 / 20 is 4 dots, 16 / 88 of them 1
  });

  it("matches a case worked out by hand: raise", () => {
    const r = whoPays(old, two(cap(), raised()));
    expect(r).toMatchObject({ students: 88, changed: 16, gain: 16, lose: 0, largestGain: "20", largestLoss: null, nowRefused: 0, nowAccepted: 11, notCompared: 0 });
    expect(r.simplestGain).toMatchObject({ before: "50", after: "70", effect: "gain" });
  });

  it("does not compare students the rules say nothing about", () => {
    const r = whoPays(old, two(when(cmpc("eq", ref("days_late"), c(3)), { op: "undecided", why: "?" }, cap()), latePenalty()));
    expect(r).toMatchObject({ changed: 0, notCompared: 11 });
    expect(r.dots.at(-1)).toMatchObject({ effect: "unknown", after: "The rules do not say" });
  });

  it("counts a lost pass although the mark stays", () => {
    const p = (mark: number) => policy([percent("hw", "Homework", { step: 10 })], [{ id: "r", label: "r", because: [], result: ref("hw"), passed: cmpc("gte", ref("result"), c(mark)) }]);
    const r = whoPays(p(50), p(60));
    expect(r).toMatchObject({ students: 11, lose: 1, largestLoss: null });
    expect(r.simplestLoss).toMatchObject({ before: "50 (pass)", after: "50 (fail)" });
  });

  it("meets the same 2,000 evenly spread students whatever the fix", () => {
    const before = handbook();
    const students = whoPaysStudents(before);
    expect(students).toHaveLength(2000);
    expect(new Set(students.map((s) => JSON.stringify(s))).size).toBe(2000);
    for (const status of ["present", "excused_absence", "unexcused_absence", "suspended"]) {
      for (let day = 0; day <= 10; day++) {
        const n = students.filter((s) => s.status === status && s.days_late === day).length;
        expect(n).toBeGreaterThanOrEqual(40); // 1,800 spread evenly over 44 groups, plus 200 at the edges of the rules
      }
    }
    const inSet = new Set(students.map((s) => JSON.stringify(s)));
    for (const after of [handbook(min(c(70), latePenalty())), handbook(undefined, raised())]) {
      const r = whoPays(before, after);
      expect(r.students).toBe(2000);
      expect(r.dots).toHaveLength(100);
      for (const d of [...r.dots, r.simplestGain, r.simplestLoss]) if (d) expect(inSet.has(JSON.stringify(d.student))).toBe(true);
      const effects = students.map((s) => {
        const mark = (p: Policy) => { const o = run(p, s); return o.kind === "value" ? Number(o.text) : -1; };
        return Math.sign(mark(after) - mark(before));
      });
      expect([r.gain, r.lose]).toEqual([effects.filter((e) => e > 0).length, effects.filter((e) => e < 0).length]);
      expect(whoPays(before, after)).toEqual(r);
    }
  });

  it("shows a largest change that agrees with its simplest example on the handbook", () => {
    const low = whoPays(handbook(), handbook(min(c(70), latePenalty())));
    expect(low.largestLoss).toBe("20");
    expect(low.simplestLoss).toMatchObject({ student: { work_mark: 100, days_late: 2, status: "unexcused_absence" }, before: "70", after: "50" });
    const high = whoPays(handbook(), handbook(undefined, raised()));
    expect(high.largestGain).toBe("20");
    expect(high.simplestGain).toMatchObject({ before: "50", after: "70" });
  });

  it("spreads students over many fields too", () => {
    const fields = ["a", "b", "c", "d", "e"].map((id) => percent(id, id));
    const students = whoPaysStudents(policy(fields, ref("a")), { seed: 5 });
    for (const f of fields) {
      const n = students.filter((s) => Number(s[f.id]) <= 49).length; // 50 of 101 values
      expect(Math.abs(n - 990)).toBeLessThanOrEqual(100); // one in ten may sit at an edge
    }
  });
});

describe("worker", () => {
  it("answers with plain JSON, or an error", () => {
    const ok = handle({ id: "1", policy: handbook() });
    expect(structuredClone(ok)).toEqual(plain(ok));
    expect("result" in ok && "findings" in ok.result && ok.result.findings).toHaveLength(1);
    const pays = handle({ id: "3", kind: "who_pays", before: handbook(), after: handbook(undefined, raised()) });
    expect(structuredClone(pays)).toEqual(plain(pays));
    expect("result" in pays && "lose" in pays.result && pays.result.lose).toBe(0);
    expect(handle({ id: "2", policy: { fields: [] } as unknown as Policy })).toMatchObject({ id: "2", error: expect.any(String) });
  });
});
