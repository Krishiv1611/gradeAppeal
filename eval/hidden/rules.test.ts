/** Is the answer key right? Checked by trying students, not by trusting the labels. */
import { describe, expect, it } from "vitest";
import { PolicySchema, type Policy } from "../../lib/contract";
import { bruteForce } from "../second-engine/checker";
import { render } from "./render";
import { RULES } from "./rules";

const cases = RULES.map(render);

/**
 * Every student on a coarser grid for multi-part courses: every second mark, starting at 0.
 * Thresholds in the rules are hit because totals move in fractions of a point.
 */
const coarser = (p: Policy): Policy => {
  const marks = p.fields.filter((f) => f.kind === "number" && f.unit === "points").length;
  const step = marks === 1 ? 1 : marks === 2 ? 2 : 5;
  return { ...p, examples: [], fields: p.fields.map((f) => (f.kind === "number" && f.unit === "points" ? { ...f, step } : f)) };
};

describe("test B answer key", () => {
  it("has 40 rules with different ids and different texts", () => {
    expect(RULES).toHaveLength(40);
    expect(new Set(RULES.map((r) => r.id)).size).toBe(40);
    expect(new Set(cases.map((c) => c.text)).size).toBe(40);
    expect(render(RULES[3]).text).toBe(cases[3].text);
  });

  it.each(cases.map((c) => [c.rule.id, c] as const))("%s has exactly what is planted", (_, c) => {
    PolicySchema.parse(c.policy);
    const searchable = c.rule.planted.filter((t) => t === "CONDUCT" || t === "DROP" || t === "SPLIT");
    const twoReadings = c.rule.planted.includes("OMISSION") ? ["SPLIT"] : []; // a split until the example settles it
    expect(Object.keys(bruteForce(coarser(c.policy))).sort()).toEqual([...searchable, ...twoReadings].sort());

    if (!c.example) return;
    const { stated, ruleGives } = c.example;
    expect(c.text.slice(c.policy.examples[0].span.start, c.policy.examples[0].span.end)).toContain(stated);
    if (c.rule.planted.includes("CONTRADICTION")) expect(ruleGives).not.toContain(stated);
    else if (c.rule.planted.includes("OMISSION")) {
      expect(ruleGives).toContain(stated);
      expect(new Set(ruleGives).size).toBe(2);
    } else expect(ruleGives).toEqual([stated]);
  }, 60_000);

  it("never leaves a hole in the prose", () => {
    for (const c of cases) expect(c.text).not.toMatch(/undefined|NaN|null|\s{3,}| ,|  /);
  });
});
