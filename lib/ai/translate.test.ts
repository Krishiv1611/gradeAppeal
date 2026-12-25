import { describe, expect, it } from "vitest";
import type { AiNode, Policy } from "@/lib/contract";
import { evaluateReading } from "@/lib/engine";
import { BadOutput, Session } from "./client";
import { FIELDS, fakeModel, node, NODES, reply, TEXT, vocabulary } from "./fake";
import { prepare } from "./spans";
import { carryScale, readVocabulary, sameOnManyStudents, translateAgreed, TreeBuilder } from "./translate";

const source = prepare(TEXT);
const build = (nodes: AiNode[], last = false) => new TreeBuilder(nodes, source, FIELDS, last);

describe("TreeBuilder", () => {
  it("builds a tree with positions", () => {
    expect(build(NODES).expr("late")).toEqual({
      op: "sub",
      a: { op: "ref", id: "work_mark" },
      b: { op: "mul", xs: [{ op: "const", value: 10, span: { quote: "10 points per day", start: 16, end: 33 } }, { op: "ref", id: "days_late" }] },
    });
  });

  it.each<[string, AiNode[]]>([
    ["a missing part", [node("a", "add", { args: ["b"] })]],
    ["a circle", [node("a", "add", { args: ["b"] }), node("b", "min", { args: ["a"] })]],
    ["a node that contains itself", [node("a", "add", { args: ["a"] })]],
    ["too few parts", [node("a", "sub", { args: ["w"] }), node("w", "ref", { ref: "work_mark" })]],
    ["too many parts", [node("a", "ref", { ref: "work_mark", args: ["a"] })]],
    ["an if without else", [node("a", "if", { args: ["c", "w"] }), node("c", "is", { ref: "status=present" }), node("w", "ref", { ref: "work_mark" })]],
    ["an empty sum", [node("a", "add")]],
    ["an unknown quantity", [node("a", "ref", { ref: "attendance" })]],
    ["a status used as a number", [node("a", "ref", { ref: "status" })]],
    ["a number without a value", [node("a", "const")]],
    ["a condition used as a number", [node("a", "is", { ref: "status=present" })]],
    ["a number used as a condition", [node("a", "if", { args: ["w", "w", "w"] }), node("w", "ref", { ref: "work_mark" })]],
    ["an unknown situation", [node("a", "if", { args: ["c", "w", "w"] }), node("c", "is", { ref: "status=asleep" }), node("w", "ref", { ref: "work_mark" })]],
    ["bad rounding", [node("a", "round", { args: ["w"], ref: "sideways", value: 0 }), node("w", "ref", { ref: "work_mark" })]],
    ["two nodes with one id", [node("a", "ref", { ref: "work_mark" }), node("a", "ref", { ref: "days_late" })]],
    ["an invented quote", [node("a", "const", { value: 20, quote: "20 points per day" })]],
  ])("rejects %s", (_, nodes) => {
    expect(() => build(nodes).expr("a")).toThrow(BadOutput);
  });

  it("rejects a number with an invented quote even on the last try", () => {
    expect(() => build([node("a", "const", { value: 20, quote: "20 points" })], true).expr("a")).toThrow(BadOutput);
  });

  it("stops a list that would blow up into a huge tree", () => {
    const nodes = Array.from({ length: 30 }, (_, i) => node(`n${i}`, "add", { args: [`n${i + 1}`, `n${i + 1}`] }));
    expect(() => build([...nodes, node("n30", "const", { value: 1 })]).expr("n0")).toThrow(BadOutput);
  });

  it("marks a number without a quote as assumed, but not plain percent arithmetic", () => {
    expect(build([node("a", "const", { value: 50 })]).expr("a")).toEqual({ op: "const", value: 50, assumed: true });
    expect(build([node("a", "mul", { args: ["b", "c"] }), node("b", "const", { value: 0.01 }), node("c", "const", { value: 7 })]).expr("a"))
      .toEqual({ op: "mul", xs: [{ op: "const", value: 0.01 }, { op: "const", value: 7, assumed: true }] });
  });

  it("keeps a refusal apart from a gap, and wants its words", () => {
    const refused = (quote: string | null) => build([node("a", "not_accepted", { quote })], true);
    expect(refused("Students who skip class").expr("a")).toMatchObject({ op: "not_accepted", span: { start: 35 } });
    expect(() => refused(null).expr("a")).toThrow(BadOutput);
    expect(() => refused("Late work is refused").expr("a")).toThrow(BadOutput);
  });

  it("does not call the 0 in \"more than 0 days late\" assumed, but does call a 3", () => {
    const more = (value: number) => build([node("a", "gt", { args: ["d", "n"] }), node("d", "ref", { ref: "days_late" }), node("n", "const", { value })]).cond("a");
    expect(more(0)).toMatchObject({ b: { op: "const", value: 0 } });
    expect(JSON.stringify(more(0))).not.toContain("assumed");
    expect(more(3)).toMatchObject({ b: { value: 3, assumed: true } });
  });

  it("turns 0.3333 into an exact third", () => {
    expect(build([node("a", "const", { value: 0.3333 })]).expr("a")).toMatchObject({ op: "div", a: { value: 1 }, by: 3 });
    expect(build([node("a", "const", { value: 0.125 })]).expr("a")).toMatchObject({ op: "const", value: 0.125 });
  });

  it("places repeated words through the sentence around them", () => {
    const text = prepare("Quizzes lose 5 points. Essays lose 5 points.");
    const nodes = [node("a", "sub", { args: ["w", "f"], quote: "Essays lose 5 points" }), node("w", "ref", { ref: "work_mark" }), node("f", "const", { value: 5, quote: "5 points" })];
    expect(new TreeBuilder(nodes, text, FIELDS, false).expr("a")).toMatchObject({ b: { span: { start: 35 } } });
    expect(new TreeBuilder([node("f", "const", { value: 5, quote: "5 points" })], text, FIELDS, false).expr("f")).toEqual({ op: "const", value: 5 });
  });
});

const ask = (script: Parameters<typeof fakeModel>[0]) => new Session(fakeModel(script).transport, { retryDelayMs: 0 }).ask;

describe("readVocabulary", () => {
  it("lets code own work_mark and days_late", async () => {
    const v = await readVocabulary(source, ask({ vocabulary: [vocabulary()] }));
    expect(v).toMatchObject({
      scope: "work",
      fields: [
        { id: "work_mark", min: 0, max: 100, better: "up" },
        { id: "days_late", min: 0, max: 10, better: "down" },
        { id: "status", values: [{ id: "present", conduct: 1 }, { id: "skipped", conduct: 2, span: { quote: "skip class" } }] },
      ],
    });
  });

  it.each(["other_language", "not_rules"])("passes on %s", async (text_kind) => {
    await expect(readVocabulary(source, ask({ vocabulary: [vocabulary({ text_kind })] }))).resolves.toEqual({ kind: text_kind });
  });

  it("leaves out a quantity whose range stays impossible", async () => {
    const quiz = { id: "quiz", label: "Quiz", min: 10, max: 10, step: 1, better: "up", quote: null };
    const v = await readVocabulary(source, ask({ vocabulary: [vocabulary({ status: null, fields: [quiz] })] }));
    expect(v.kind === "grading_rules" && v.fields.map((f) => f.id)).toEqual(["work_mark"]);
  });

  it.each([
    ["a bad id", { fields: [{ id: "Quiz average", label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null }] }],
    ["the same id twice", { fields: [1, 2].map(() => ({ id: "quiz", label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null })) }],
    ["too many quantities", { fields: Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null })) }],
  ])("refuses %s", async (_, extra) => {
    await expect(readVocabulary(source, ask({ vocabulary: [vocabulary(extra)] }))).rejects.toMatchObject({ code: "BAD_AI_OUTPUT" });
  });
});

describe("the ruling on excused absences", () => {
  it.each([["excused_absence", "Excused absence", 1], ["away", "Excused", 1], ["unexcused_absence", "Unexcused absence", 3], ["skipped", "Not excused", 3]])(
    "%s counts as %s",
    async (id, label, conduct) => {
      const values = [{ id: "present", label: "Came to class", conduct: 1, quote: null }, { id, label, conduct: 3, quote: null }];
      const v = await readVocabulary(source, ask({ vocabulary: [vocabulary({ status: { values } })] }));
      const status = v.kind === "grading_rules" ? v.fields.find((f) => f.kind === "status") : undefined;
      expect(status?.kind === "status" && status.values[1]?.conduct).toBe(conduct);
    },
  );
});

describe("grading scale", () => {
  const text = prepare("Late work loses 10 points.\n90 – 100 A\n80 – 89 B\nBelow 80 F\nAn F does not pass.");
  const line = (letter: string, min: number, quote: string, passes: boolean | null = null) => ({ letter, min, passes, quote });
  const read = async (scale: unknown) => {
    const plain = vocabulary({ status: null, scale });
    const v = await readVocabulary(text, ask({ vocabulary: [plain] }));
    return v.kind === "grading_rules" ? v.scale : undefined;
  };

  it("comes back with the printed words, best first", async () => {
    const scale = await read([line("F", 0, "Below 80 F", false), line("A", 90, "90 – 100 A"), line("B", 80, "80 – 89 B")]);
    expect(scale).toMatchObject([
      { letter: "A", min: 90, span: { quote: "90 – 100 A" } }, { letter: "B", min: 80 }, { letter: "F", min: 0, passes: false },
    ]);
    expect(scale?.[0]).not.toHaveProperty("passes");
  });

  it.each([
    ["no scale", null],
    ["an invented line", [line("A", 90, "90 – 100 A"), line("C", 70, "70 – 79 C")]],
    ["a changed number", [line("A", 93, "90 – 100 A"), line("B", 80, "80 – 89 B")]],
    ["a changed letter", [line("A+", 90, "90 – 100 A"), line("B", 80, "80 – 89 B")]],
    ["a single line", [line("A", 90, "90 – 100 A")]],
  ])("is left out for %s", async (_, scale) => expect(await read(scale)).toBeUndefined());

  it("follows the rules into a rewrite only if every line is still printed", async () => {
    const scale = await read([line("A", 90, "90 – 100 A"), line("B", 80, "80 – 89 B")]);
    expect(carryScale(prepare("New. 90 – 100 A, 80 – 89 B"), scale)).toMatchObject([{ span: { start: 5 } }, { span: { start: 17 } }]);
    expect(carryScale(prepare("New. 90 – 100 A, 75 – 89 B"), scale)).toBeUndefined();
  });
});

describe("translateAgreed", () => {
  const twice = (...replies: unknown[]) => translateAgreed(source, "work", FIELDS, ask({ translate: (_, n) => replies[n] ?? replies.at(-1) }), evaluateReading);

  it("agrees when differently written readings give every student the same result", async () => {
    // work - 10d written as max(work - 10d, work - 10d)
    const other = [...NODES.filter((n) => n.id !== "late"), node("late0", "sub", { args: ["work", "loss"] }), node("late", "max", { args: ["late0", "late0"] })];
    const r = await twice(reply(), reply(other));
    expect(r.agreed).toBe(true);
    const [reading] = r.policy.readings;
    if (!reading) throw new Error("no reading");
    const student = { work_mark: 100, days_late: 2, status: "skipped" };
    expect(evaluateReading(r.policy, reading, student)).toMatchObject({ kind: "value", text: "50" });
    expect(evaluateReading(r.policy, reading, { ...student, status: "present" })).toMatchObject({ kind: "value", text: "80", passed: true });
  });

  const cap = (value: number) => reply(NODES.map((n) => (n.id === "cap" ? { ...n, value } : n)));

  it("disagrees over a one-point difference", async () => {
    expect((await twice(reply(), cap(51), cap(49))).agreed).toBe(false);
  });

  it("goes with two that agree against one that doesn't", async () => {
    for (const order of [[cap(51), reply(), reply()], [reply(), cap(51), reply()], [reply(), reply(), cap(51)]]) {
      const r = await twice(...order);
      const [reading] = r.policy.readings;
      if (!reading) throw new Error("no reading");
      expect(r.agreed).toBe(true);
      expect(evaluateReading(r.policy, reading, { work_mark: 100, days_late: 0, status: "skipped" })).toMatchObject({ text: "50" });
    }
  });

  it("drops the third as soon as two agree", async () => {
    let dropped = false;
    const model = fakeModel({ translate: [reply()] });
    let nth = 0;
    const session = new Session(async (r) => {
      nth += 1;
      if (nth === 3) return new Promise(() => r.signal.addEventListener("abort", () => { dropped = true; }));
      return model.transport(r);
    });
    const r = await translateAgreed(source, "work", FIELDS, session.ask, evaluateReading);
    expect(r.agreed).toBe(true);
    expect(dropped).toBe(true);
  });

  it("disagrees over the pass mark alone", async () => {
    const other = NODES.map((n) => (n.id === "ok" ? { ...n, op: "gt" as const } : n));
    const without = reply(NODES, { readings: reply().readings.map((r) => ({ ...r, passed: null })) });
    expect((await twice(reply(), reply(other), without)).agreed).toBe(false);
  });

  it("does not call one surviving reading agreed", async () => {
    const r = await twice(reply(), reply([]));
    expect(r.agreed).toBe(false);
    expect(r.policy.readings).toHaveLength(1);
  });

  it("refuses when every situation isn't answered once", async () => {
    const roots = [{ status: "present", node: "late" }];
    const bad = reply(NODES, { readings: [{ label: "r", because: [], passed: null, roots }] });
    await expect(twice(bad)).rejects.toMatchObject({ code: "BAD_AI_OUTPUT" });
  });

  it("finds a difference hidden among many students", () => {
    const policy = (value: number): Policy => ({
      fields: Array.from({ length: 5 }, (_, i) => ({ id: `f${i}`, kind: "number", label: `f${i}`, unit: "percent", min: 0, max: 100, step: 1, better: "up" })),
      readings: [{ id: "r", label: "r", because: [], result: { op: "if", when: { op: "lt", a: { op: "ref", id: "f0" }, b: { op: "const", value } }, then: { op: "const", value: 0 }, else: { op: "ref", id: "f1" } } }],
      examples: [], notModelled: [],
    });
    expect(sameOnManyStudents(policy(40), policy(41), evaluateReading)).toBe(false);
    expect(sameOnManyStudents(policy(40), policy(40), evaluateReading)).toBe(true);
  });
});
