/** Random small policies: every finding must be real, minimal claims only, and never "repaired" by changing nothing. */
import { describe, expect, it } from "vitest";
import { FindingSchema, type Expr } from "../contract";
import { compareRepair, evaluateReading, searchPolicy } from "./index";
import { attendance, c, cmpc, is, late, min, minus, percent, plus, policy, ref, times, when } from "./fixtures";

describe("random policies", () => {
  it("only reports problems that are really there", () => {
    let seed = 11;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const fields = [percent("hw", "Homework", { step: 5 }), { ...late, max: 4 }, attendance];
    const test = () => [
      () => cmpc("gte", ref("hw"), c([50, 72, 90][next(3)])), () => cmpc("lte", ref("days_late"), c(next(4))),
      () => is(["present", "unexcused_absence", "suspended"][next(3)]),
    ][next(3)]();
    const expr = (d: number): Expr => {
      if (next(12) === 0) return { op: "not_accepted" };
      const k = next(d ? 8 : 2);
      if (k === 0) return c([0, 50, 70, 88.5][next(4)]);
      if (k === 1) return ref("hw");
      if (k === 2) return minus(expr(d - 1), times(c(10), ref("days_late")));
      if (k === 3) return min(expr(d - 1), c([60, 85][next(2)]));
      if (k === 4) return plus(times(c(0.5), expr(d - 1)), c(3));
      if (k === 5 && next(4) === 0) return { op: "undecided", why: "gap" };
      return when(test(), expr(d - 1), expr(d - 1));
    };
    const seen = { CONDUCT: 0, DROP: 0, SPLIT: 0, none: 0 };
    for (let i = 0; i < 250; i++) {
      const pass = next(2) ? { passed: cmpc("gte", ref("result"), c(60)) } : {};
      const p = policy(fields, [0, 1].slice(0, 1 + next(2)).map((k) => ({ id: `r${k}`, label: `Reading ${k + 1}`, because: [], result: expr(3), ...pass })));
      const { findings, exhaustive } = searchPolicy(p);
      expect(exhaustive).toBe(true);
      expect(findings.length).toBeLessThanOrEqual(3);
      expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length);
      if (!findings.length) seen.none++;
      for (const f of findings) {
        FindingSchema.parse(f);
        seen[f.type as "DROP"]++;
        const [a, b] = f.sides;
        expect(a.result).not.toBe(b.result);
        const real = p.readings.some((r) => p.readings.some((q) => {
          if (f.type !== "SPLIT" && q !== r) return false;
          const x = evaluateReading(p, r, a.student!);
          const y = evaluateReading(p, q, b.student!);
          if (x.kind === "undecided" || y.kind === "undecided") return false;
          const said = (o: typeof x) => (o.kind === "value" && /Pass|Fail/.test(a.result) ? (o.passed ? "Pass" : "Fail") : o.text);
          if (said(x) !== a.result || said(y) !== b.result) return false;
          if (f.type === "SPLIT") return true;
          if (x.kind === "not_accepted") return f.type === "CONDUCT";
          if (y.kind === "not_accepted") return f.type === "DROP";
          const gap = x.value.n * y.value.d - y.value.n * x.value.d;
          const flip = x.passed !== y.passed;
          return f.type === "CONDUCT" ? (flip ? !x.passed : gap < 0n) : flip ? !!x.passed : gap > 0n;
        }));
        expect(real, JSON.stringify(f)).toBe(true);
        for (const choice of f.choices) {
          for (const wish of [undefined, ...(choice.wishes ?? [])]) expect(compareRepair(p, p, f, choice, wish).ok).toBe(false);
        }
      }
    }
    console.log(seen);
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(5);
  }, 30_000);
});
