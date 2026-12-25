import { describe, expect, it } from "vitest";
import type { AiNode, Policy } from "@/lib/contract";
import { evaluateReading } from "@/lib/engine";
import { BadOutput, Session } from "./client";
import { FIELDS, fakeModel, node, NODES, reply, TEXT, vocabulary } from "./fake";
import { prepare } from "./spans";
import { readVocabulary, sameOnManyStudents, translateTwice, TreeBuilder } from "./translate";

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

  it.each([
    ["a bad range", { fields: [{ id: "quiz", label: "Quiz", min: 10, max: 10, step: 1, better: "up", quote: null }] }],
    ["a bad id", { fields: [{ id: "Quiz average", label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null }] }],
    ["the same id twice", { fields: [1, 2].map(() => ({ id: "quiz", label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null })) }],
    ["too many quantities", { fields: Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, label: "Quiz", min: 0, max: 10, step: 1, better: "up", quote: null })) }],
  ])("refuses %s", async (_, extra) => {
    await expect(readVocabulary(source, ask({ vocabulary: [vocabulary(extra)] }))).rejects.toMatchObject({ code: "BAD_AI_OUTPUT" });
  });
});

describe("translateTwice", () => {
  const twice = (...replies: unknown[]) => translateTwice(source, "work", FIELDS, ask({ translate: (_, n) => replies[n] ?? replies.at(-1) }), evaluateReading);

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

  it("disagrees over a one-point difference", async () => {
    const other = NODES.map((n) => (n.id === "cap" ? { ...n, value: 51 } : n));
    expect((await twice(reply(), reply(other))).agreed).toBe(false);
  });

  it("disagrees over the pass mark alone", async () => {
    const other = NODES.map((n) => (n.id === "ok" ? { ...n, op: "gt" as const } : n));
    expect((await twice(reply(), reply(other))).agreed).toBe(false);
  });

  it("does not call one surviving reading agreed", async () => {
    const r = await twice(reply(), reply([]), reply([]));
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
