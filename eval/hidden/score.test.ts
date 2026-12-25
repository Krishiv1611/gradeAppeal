import { describe, expect, it } from "vitest";
import type { CheckEvent } from "../../lib/contract";
import { render } from "./render";
import { RULES } from "./rules";
import { score } from "./score";

const cases = RULES.map(render);
/** As if the AI had read the prose perfectly. The self-exam needs a real AI, so its kinds are left out. */
const perfect = (c: (typeof cases)[number]): CheckEvent[] => [{ type: "policy", policy: { ...c.policy, examples: [] }, agreed: true }];

describe("test B scoring", () => {
  it.each(cases.filter((c) => !c.rule.planted.includes("OMISSION")).map((c) => [c.rule.id, c] as const))(
    "%s: a perfect reading finds what the search can find, and nothing else", (_, c) => {
      const row = score(c, perfect(c));
      expect(row.found).toEqual(c.rule.planted.filter((t) => t !== "CONTRADICTION"));
      expect(row.wrong).toEqual([]);
    }, 30_000);

  it("counts a silent or failed check as missed", () => {
    const row = score(cases[0], [{ type: "error", code: "AI_DOWN", message: "x" }]);
    expect(row).toMatchObject({ found: [], missed: ["CONDUCT"], wrong: [], error: "AI_DOWN: x" });
  });
  it("counts a problem that is not there as wrong, and ignores one the readings disagreed on", () => {
    const clean = cases.find((c) => c.rule.id === "clean-1")!;
    const bad = cases[0];
    expect(score(clean, perfect(bad)).wrong).toEqual(["CONDUCT"]);
    expect(score(clean, [{ type: "policy", policy: bad.policy, agreed: false }]).wrong).toEqual([]);
  });
});
