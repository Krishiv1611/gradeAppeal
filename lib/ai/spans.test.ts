import { describe, expect, it } from "vitest";
import { cut, locate, prepare } from "./spans";

const find = (text: string, quote: string) => locate(prepare(text), quote);

describe("locate", () => {
  it("finds the exact position", () => {
    const text = "Late work loses 10 points a day.";
    expect(find(text, "loses 10 points")).toEqual({ ok: true, span: { quote: "loses 10 points", start: 10, end: 25 } });
  });

  it.each(["", "   ", "\n"])("rejects an empty quote %j", (quote) => {
    expect(find("Some rules.", quote)).toMatchObject({ ok: false, reason: "empty" });
  });

  it.each([
    ["It becomes a B+.", "becomes a B"],
    ["It becomes a B.", "becomes a B+"],
    ["It becomes an A-", "becomes an A"],
    ["It becomes an A+.", "becomes an A-"],
    ["Pays \u22125 marks", "+5 marks"],
  ])("rejects a quote that is one sign away: %j / %j", (text, quote) => {
    expect(find(text, quote)).toMatchObject({ ok: false, reason: "missing" });
  });

  it("does not cut numbers or words in half", () => {
    expect(find("Worth 100 points", "10")).toMatchObject({ reason: "missing" });
    expect(find("Average of 82.5", "82")).toMatchObject({ reason: "missing" });
    expect(find("An apple", "A")).toMatchObject({ reason: "missing" });
    expect(find("Marks of 80-89 are a B", "80")).toMatchObject({ ok: true });
  });

  it("never changes case or wording", () => {
    expect(find("Late work", "late work")).toMatchObject({ reason: "missing" });
    expect(find("30 pts", "30 points")).toMatchObject({ reason: "missing" });
  });

  it("reports every position of a repeated quote and picks none", () => {
    const hit = find("10% off, then 10% off", "10% off");
    expect(hit).toMatchObject({ ok: false, reason: "ambiguous" });
    expect(hit.ok ? [] : hit.spans.map((s) => s.start)).toEqual([0, 14]);
  });

  it("can be told where to look", () => {
    const source = prepare("10% off, then 10% off");
    expect(locate(source, "10% off", { within: { start: 9, end: 21 } })).toMatchObject({ ok: true, span: { start: 14 } });
    expect(locate(source, "10% off", { exclude: [{ start: 0, end: 7 }] })).toMatchObject({ ok: true, span: { start: 14 } });
  });

  it("ignores line breaks and repeated spaces, and returns the pasted characters", () => {
    const text = "Work turned\nin  late loses\r\n  10 points.";
    const hit = find(text, "turned in late  loses 10 points");
    expect(hit).toMatchObject({ ok: true, span: { quote: "turned\nin  late loses\r\n  10 points", start: 5 } });
    if (hit.ok) expect(text.slice(hit.span.start, hit.span.end)).toBe(hit.span.quote);
    expect(find("one line, no breaks", "one\nline")).toMatchObject({ ok: true });
  });

  it("ignores nothing else", () => {
    expect(find("The student\u2019s work", "student's work")).toMatchObject({ reason: "missing" });
    expect(find("pre- scribed", "prescribed")).toMatchObject({ reason: "missing" });
    expect(find("becomes\na B+", "becomes a B")).toMatchObject({ reason: "missing" });
    expect(find("becomes\na B", "becomes a B+")).toMatchObject({ reason: "missing" });
    expect(find("Costs $5 (max).", "$5 (max)")).toMatchObject({ ok: true });
  });

  it("keeps list lines apart and the length unchanged", () => {
    const text = 'Rules:\na) one\nb) two\r\nThree """ end';
    const { shown } = prepare(text);
    expect(shown).toHaveLength(text.length);
    expect(shown).toContain("\na) one\nb) two");
    expect(shown).not.toContain('"""');
  });
});

describe("cut", () => {
  it("removes ranges, overlapping or not in order", () => {
    expect(cut(prepare("abcdefghij"), [{ start: 6, end: 8 }, { start: 1, end: 3 }, { start: 2, end: 4 }])).toBe("aefij");
  });
});
