import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SampleSchema, type Expr, type Policy } from "@/lib/contract";
import { policyCode } from "./policy-code";
import { redline } from "./redline";

const c = (value: number): Expr => ({ op: "const", value });
const mark: Expr = { op: "ref", id: "mark" };
const policy = (result: Expr): Policy => ({
  fields: [{ id: "mark", kind: "number", label: "Mark", unit: "points", min: 0, max: 100, step: 1, better: "up" }],
  readings: [{ id: "r", label: "r", because: [], result }],
  examples: [],
  notModelled: [],
});

describe("the rules as code", () => {
  it("keeps the brackets that matter", () => {
    const sum = policyCode(policy({ op: "mul", xs: [{ op: "sub", a: mark, b: c(10) }, c(0.5)] }));
    expect(sum).toBe("mark: 0 to 100, in steps of 1\n\nresult =\n  (mark − 10) × 0.5");
    expect(policyCode(policy({ op: "sub", a: c(100), b: { op: "sub", a: mark, b: c(5) } }))).toContain("100 − (mark − 5)");
  });

  it("puts each branch on its own line", () => {
    const code = policyCode(policy({ op: "if", when: { op: "lt", a: mark, b: c(50) }, then: { op: "not_accepted" }, else: { op: "min", xs: [mark, c(70)] } }));
    expect(code).toContain("result =\n  if mark < 50\n    not_accepted\n  else\n    min(mark, 70)");
  });

  it("reads a chain of ifs as one list", () => {
    const when = (v: number) => ({ op: "eq" as const, a: mark, b: c(v) });
    expect(policyCode(policy({ op: "if", when: when(1), then: c(5), else: { op: "if", when: when(2), then: c(6), else: c(7) } }))).toContain(
      "  if mark = 1\n    5\n  else if mark = 2\n    6\n  else\n    7",
    );
  });

  it("prints every prepared sample", () => {
    for (const name of ["handbook", "own-example", "uk-policy", "clean"]) {
      const { policy: typed } = SampleSchema.parse(JSON.parse(readFileSync(`evidence/samples/${name}.json`, "utf8")));
      if (typed) expect(policyCode(typed)).not.toMatch(/undefined|\[object/);
    }
  });
});

describe("redline", () => {
  it("marks only the words that changed", () => {
    expect(redline("Late work earns at most 50 percent.", "Late work earns at most 70 percent.")).toEqual({
      head: "Late work earns at most ", old: "50 ", new: "70 ", tail: "percent.",
    });
  });

  it("puts the two versions back together, whatever changed", () => {
    for (const [a, b] of [["One two.", "One two. And three."], ["a a a", "a a"], ["", "new"], ["gone", ""], ["same", "same"]] as const) {
      const r = redline(a, b);
      expect([r.head + r.old + r.tail, r.head + r.new + r.tail]).toEqual([a, b]);
    }
  });
});
