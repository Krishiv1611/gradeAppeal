import { describe, expect, it } from "vitest";
import type { CheckEvent, Policy, RepairEvent } from "../../lib/contract";
import { runFixes } from "./fixes";
import { render } from "./render";
import { policyOf, RULES } from "./rules";
import { score } from "./score";

const rule = RULES.find((r) => r.id === "conduct-7")!; // no word: 40. Told first: make-up less 10.
const c = render(rule);
const events: CheckEvent[] = [{ type: "policy", policy: c.policy, agreed: true }];
const fixedBy = (policyAfter: Policy): RepairEvent[] => [
  { type: "fixed", edits: [{ old: "a", new: "b" }], newText: "b", sides: score(c, events).findings[0].sides, summary: "ok", policyAfter },
  { type: "done", model: "none", at: "", aiCalls: 2, ms: 1 },
];
const silent = (mark: number) => policyOf({ ...rule, missed: { on: "test", notice: { as: "makeup", minus: 10 }, silent: { as: "mark", mark } } });

describe("test B, who pays", () => {
  it("asks for both wishes and counts who changed", async () => {
    const asked: string[] = [];
    const fixes = await runFixes(score(c, events), events, c.text, async (r) => {
      asked.push(r.wishId!);
      return fixedBy(silent(0));
    });
    expect(asked).toEqual(["lower", "raise"]);
    for (const f of fixes) {
      expect(f).toMatchObject({ outcome: "passed", planted: true, secondEngineAgrees: true, aiCalls: 2 });
      expect(f.whoPays!.lose).toBeGreaterThan(0);
      expect(f.whoPays!.gain).toBe(0);
    }
    expect(fixes[0].nobodyLoses).toBeUndefined();
    expect(fixes[1].nobodyLoses).toBe(false); // a "raise" that takes marks away breaks its promise
  });
  it("records a refused fix, an error and a crash, and never as passed", async () => {
    const row = score(c, events);
    const run = (e: RepairEvent[]) => runFixes(row, events, c.text, async () => e).then((f) => f[0].outcome);
    expect(await run([{ type: "not_fixed", reason: "no" }])).toBe("not_fixed");
    expect(await run([{ type: "error", code: "AI_DOWN", message: "no" }])).toBe("error");
    expect(await run([])).toBe("not_fixed");
    expect((await runFixes(row, events, c.text, async () => { throw new Error("x"); }))[0].outcome).toBe("error");
  });
});
