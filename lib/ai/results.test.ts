import { describe, expect, it } from "vitest";
import { compareResults } from "./results";

describe("compareResults", () => {
  it.each([
    ["B+", "a B+"], ["B+", "b plus"], ["B+", "Grade: B+."], ["A\u2212", "A-"], ["A", "an A"],
    ["82.5%", "82.50"], ["70", "70 out of 100"], ["70/100", "70 points"], ["87", "86.67"], ["86.7", "86.67"],
    ["fails", "Fail"], ["pass", "The student passes"], ["F", "fail"], ["0", "no credit"], ["reduced to 70", "70"],
  ])("%j is the same as %j", (a, b) => expect(compareResults(a, b)).toBe("same"));

  it.each([["B+", "A-"], ["B+", "B"], ["B-", "B+"], ["70", "80"], ["69.4", "70"], ["pass", "fail"], ["50", "49.4"], ["Not accepted", "50"]])(
    "%j differs from %j",
    (a, b) => expect(compareResults(a, b)).toBe("different"),
  );

  it.each([
    ["loses 10 points", "90"], ["B+", "87"], ["8/10", "80"], ["10 points off", "80"],
    ["automatic failure", "detention"], ["3 days", "3"], ["B+", "not stated"], ["Not accepted", "0"],
  ])("%j can't be compared with %j", (a, b) => expect(compareResults(a, b)).toBe("unsure"));
});
