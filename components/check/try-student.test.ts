import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SampleSchema, type Student } from "@/lib/contract";
import { gradingPart, tidy } from "@/lib/client/read-file";
import { tryStudent, usedFields } from "./try-student";
import { mailTo } from "./words";

const handbook = SampleSchema.parse(JSON.parse(readFileSync("evidence/samples/handbook.json", "utf8")));

describe("change the student, watch the mark", () => {
  const policy = handbook.policy;
  if (!policy) throw new Error("no typed policy");
  const status = policy.fields.find((f) => f.kind === "status");
  if (status?.kind !== "status") throw new Error("no situations");
  const sides = handbook.findings[0]?.sides ?? [];
  const get = (student: Student) => tryStudent(policy, student);

  it("gives the marks the finding shows, with their letters and words", () => {
    for (const side of sides) {
      const [result, ...more] = get(side.student as Student).results;
      expect(more).toEqual([]);
      expect(side.result).toContain(result?.text);
      expect(result?.letter).toBe(side.letter);
      expect(get(side.student as Student).spans.length).toBeGreaterThan(0);
    }
  });

  it("follows one more day", () => {
    const came = { ...(sides[0]?.student as Student), days_late: 3 };
    expect(get(came).results[0]).toEqual({ text: "Not accepted" });
  });

  it("offers only quantities the rules look at", () => {
    const ids = usedFields(policy).map((f) => f.id);
    expect(ids).toContain("days_late");
    expect(ids).toContain(status.id);
    expect(usedFields({ ...policy, readings: [{ id: "r", label: "r", because: [], result: { op: "const", value: 5 } }] })).toEqual([]);
  });
});

describe("files", () => {
  it("joins broken lines and keeps paragraphs", () => {
    expect(tidy("Late work loses\r\nten points.\n\n\n\nA new  rule.")).toBe("Late work loses ten points.\n\nA new rule.");
  });

  it("keeps the parts about grades from a long file, in order and word for word", () => {
    const rule = "Late work loses 10 points for each day it is late.";
    const other = "An unexcused absence lowers the final grade by 5 percent.";
    const filler = Array.from({ length: 200 }, (_, i) => `The library opens in the morning and the bus leaves from gate ${i}. Bring a coat.`);
    const long = [...filler.slice(0, 100), other, ...filler.slice(100), rule].join("\n\n");
    expect(gradingPart(long)).toBe(`${other}\n\n${rule}`);
    expect(gradingPart(filler.join("\n\n"))).toBe("");
    expect(gradingPart(Array(400).fill(rule).join("\n\n"), 1_000).length).toBeLessThanOrEqual(1_000);
  });
});

it("opens an email only when it fits", () => {
  expect(mailTo("A & B", "One\nTwo?")).toBe("mailto:?subject=A%20%26%20B&body=One%0D%0ATwo%3F");
  expect(mailTo("A", "x".repeat(3_000))).toBeNull();
});
