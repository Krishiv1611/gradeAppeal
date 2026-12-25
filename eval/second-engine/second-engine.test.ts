import { describe, expect, it } from "vitest";
import type { Cond, Expr, Policy } from "../../lib/contract";
import { bruteForce, checkStep, printedMatches } from "./checker";
import { ALTERNATIVES, compileReading, DEFAULT, type Convention } from "./machine";
import { fromNumber, show, roundTo } from "./rational";
import { makePolicy, rng } from "./generate";

const c = (value: number): Expr => ({ op: "const", value });
const gap: Expr = { op: "undecided", why: "not said" };
const answer = (result: Expr, passed?: Cond, student = {}, how: Convention = DEFAULT) => {
  const a = compileReading({ id: "r", label: "r", because: [], result, passed })(student, how);
  return a.kind === "not_accepted" ? "refused" : a.kind === "value" ? `${show(a.value)}${a.passed === undefined ? "" : a.passed ? " P" : " F"}` : a.why;
};
const T: Cond = { op: "eq", a: c(1), b: c(1) };
const G: Cond = { op: "gt", a: gap, b: c(1) };

describe("second engine, against answers worked out by hand", () => {
  it("0.4 x 2 + 0.6 x 82 is exactly 50 and passes", () => {
    const e: Expr = { op: "add", xs: [{ op: "mul", xs: [c(0.4), c(2)] }, { op: "mul", xs: [c(0.6), c(82)] }] };
    expect(answer(e, { op: "gte", a: e, b: c(50) })).toBe("50 P");
  });
  it("reads decimals and exponents exactly", () => {
    expect(show(fromNumber(1e-7))).toBe("1/10000000");
    expect(show(fromNumber(-12.5))).toBe("-25/2");
    expect(show(fromNumber(1e21))).toBe("1000000000000000000000");
  });
  it("rounds", () => {
    const r = (x: number, m: "half_up" | "up" | "down", k: number, n: "number_line" | "magnitude") =>
      show(roundTo(fromNumber(x), m, k, n));
    expect(r(89.5, "half_up", 0, "number_line")).toBe("90");
    expect(r(89.49, "half_up", 0, "number_line")).toBe("89");
    expect(r(1.005, "half_up", 2, "number_line")).toBe("101/100");
    expect(r(89.1, "up", 0, "number_line")).toBe("90");
    expect(r(89, "up", 0, "number_line")).toBe("89");
    expect(r(89.9, "down", 0, "number_line")).toBe("89");
    expect(r(-2.5, "half_up", 0, "number_line")).toBe("-2");
    expect(r(-2.5, "half_up", 0, "magnitude")).toBe("-3");
    expect(r(-2.1, "up", 0, "number_line")).toBe("-2");
    expect(r(-2.1, "up", 0, "magnitude")).toBe("-3");
    expect(r(-2.1, "down", 0, "number_line")).toBe("-3");
    expect(r(-2.1, "down", 0, "magnitude")).toBe("-2");
  });
  it("only the branch taken can be a gap", () => {
    expect(answer({ op: "if", when: T, then: c(3), else: gap })).toBe("3");
    expect(answer({ op: "if", when: { op: "not", x: T }, then: c(3), else: gap })).toBe("not said");
    expect(answer({ op: "if", when: G, then: c(3), else: c(4) })).toBe("not said");
    expect(answer({ op: "min", xs: [c(3), gap] })).toBe("not said");
  });
  it("gaps in and/or follow the named convention", () => {
    const or: Expr = { op: "if", when: { op: "or", xs: [G, T] }, then: c(1), else: c(0) };
    expect(answer(or)).toBe("1");
    expect(answer(or, undefined, {}, { ...DEFAULT, logic: "left_to_right" })).toBe("not said");
    expect(answer(c(5), G)).toBe("5");
    expect(ALTERNATIVES).toHaveLength(11);
  });
  it("refused work, by the contract's header rules", () => {
    const no: Expr = { op: "not_accepted" };
    const says = (op: "lt" | "lte" | "gt" | "gte" | "eq", a: Expr, b: Expr) => answer({ op: "if", when: { op, a, b }, then: c(1), else: c(0) });
    expect(answer({ op: "min", xs: [c(-5), no] })).toBe("refused");
    expect(answer({ op: "max", xs: [no, c(-5)] })).toBe("-5");
    expect(answer({ op: "max", xs: [no, no] })).toBe("refused");
    expect(answer({ op: "add", xs: [c(5), no] })).toBe("refused");
    expect(answer({ op: "mul", xs: [c(0), no] })).toBe("refused");
    expect(answer({ op: "sub", a: no, b: no })).toBe("refused");
    expect(answer({ op: "div", a: no, by: 2 })).toBe("refused");
    expect(answer({ op: "round", x: no, mode: "up", places: 0 })).toBe("refused");
    for (const op of ["min", "max", "add"] as const) {
      expect(answer({ op, xs: [no, gap] })).toBe("not said");
      expect(answer({ op, xs: [gap, no] })).toBe("not said");
    }
    expect(says("lt", no, c(-1000))).toBe("1");
    expect(says("gte", no, c(-1000))).toBe("0");
    expect(says("eq", no, c(0))).toBe("0");
    expect(says("eq", no, no)).toBe("1");
    expect(says("lt", no, no)).toBe("0");
    expect(says("eq", no, gap)).toBe("not said");
    expect(answer(no, T)).toBe("refused");
    expect(answer(no, G)).toBe("refused");
  });
  it("min, max, sub, div, nested if", () => {
    expect(answer({ op: "max", xs: [c(3), c(9), c(-4)] })).toBe("9");
    expect(answer({ op: "min", xs: [c(3), c(9), c(-4)] })).toBe("-4");
    expect(answer({ op: "div", a: { op: "sub", a: c(3), b: c(10) }, by: -2 })).toBe("7/2");
  });
});

describe("brute force", () => {
  const ref: Expr = { op: "ref", id: "m" };
  const base: Policy = {
    fields: [
      { id: "m", kind: "number", label: "mark", unit: "points", min: 0, max: 100, step: 10, better: "up" },
      { id: "s", kind: "status", label: "came", values: [
        { id: "told", label: "told", conduct: 1 }, { id: "skipped", label: "skipped", conduct: 2 }] },
    ],
    readings: [{ id: "r", label: "r", because: [], result: ref }],
    examples: [], notModelled: [],
  };
  it("finds nothing in a clean rule", () => expect(bruteForce(base)).toEqual({}));
  it("finds a drop and a conduct problem", () => {
    const result: Expr = { op: "if", when: { op: "is", field: "s", value: "skipped" },
      then: c(70), else: { op: "if", when: { op: "lt", a: ref, b: c(60) }, then: { op: "add", xs: [ref, c(15)] }, else: ref } };
    const found = bruteForce({ ...base, readings: [{ ...base.readings[0], result }] });
    expect(Object.keys(found).sort()).toEqual(["CONDUCT", "DROP"]);
    expect(found.DROP!.answers).toEqual(["65", "60"]);
  });
  it("an example that rules one reading out removes the split", () => {
    const two = { ...base, readings: [base.readings[0], { ...base.readings[0], id: "r2", result: { op: "add", xs: [ref, c(5)] } as Expr }] };
    expect(Object.keys(bruteForce(two))).toEqual(["SPLIT"]);
    const span = { quote: "x", start: 0, end: 1 };
    expect(bruteForce({ ...two, examples: [{ span, student: { m: 50, s: "told" }, expected: "55" }] })).toEqual({});
  });
});

describe("printed results", () => {
  it.each([
    ["-65", -65.00375, true], ["-65", -65.02, false], ["-65", -64.6, false], ["0.04", 0.04475, true], ["82.5", 82.5, true],
    ["82", 82.5, false], ["0.09", 0.104, false], ["less than 0.01", 0.00003, true], ["less than 0.01", 0.02, false],
  ])("%s for %s: %s", (shown, value, ok) => expect(printedMatches(shown, { kind: "value", value: fromNumber(value) })).toBe(ok));
});

describe("printed sums", () => {
  it.each([
    ["5 \u00d7 1 = 5", "right"], ["100 - 30 = 70", "right"], ["100 - 30 = 71", "wrong"],
    ["0.4 \u00d7 2 + 0.6 \u00d7 82 = 50", "right"], ["9.5 \u00d7 (-9) = -85.5", "right"],
    ["10 \u00f7 3 = 3.33", "right"], ["10 \u00f7 3 = 3.4", "right"], ["10 \u00f7 3 = 3.5", "wrong"],
    ["The lowest of 0.72, 80 and 2.31 is 0.72", "right"], ["The higher of 0 and 47.5 is 0", "wrong"],
    ["3333.33 \u00d7 0.1425 = 475", "shortened_input"], ["3333.33 \u00d7 0.1425 = 480", "wrong"],
    ["80 \u00d7 62.9 \u2248 5032.3", "shortened_input"], ["0.0038 \u00f7 3 \u2248 0", "right"], ["80 \u00d7 62.9 \u2248 5040", "wrong"],
    ["The lower of 62.9 and 80 is about 62.904", "right"], ["The lower of 62.9 and 80 is about 63", "wrong"],
    ["45 is at least 45, so this is a pass", "not_a_sum"],
  ])("%s: %s", (line, verdict) => expect(checkStep(line)).toBe(verdict));
});

describe("generator", () => {
  it("is deterministic for a seed", () => {
    expect(JSON.stringify(makePolicy(rng(7), 3))).toBe(JSON.stringify(makePolicy(rng(7), 3)));
  });
});
