import { describe, expect, it } from "vitest";
import { RepairEventSchema, type EngineApi, type Finding, type Policy, type RepairEvent, type RepairRequest } from "@/lib/contract";
import { compareRepair, evaluateReading, searchPolicy } from "@/lib/engine";
import { AiError, BadOutput, Session } from "./client";
import { EXAMPLE, FIELDS, fakeModel, LETTERS, node, reply, TEXT } from "./fake";
import { applyEdits, NOT_FIXED, runRepair } from "./repair";
import { judge } from "./self-exam";
import { locate, prepare } from "./spans";
import { translateOnce } from "./translate";

const source = prepare(LETTERS);
const at = (quote: string) => {
  const hit = locate(source, quote);
  if (!hit.ok) throw new Error(quote);
  return hit.span;
};
const example = at(EXAMPLE);
const found = judge(
  { situation: "An A- student misses one class", example, expected: { quote: "B", start: example.end - 3, end: example.end - 2 } },
  [{ result: "B+", spans: [at("one third of a letter")], steps: [] }],
);
if (!found || found === "unsure") throw new Error("no finding");
const finding: Finding = found;

type Script = Parameters<typeof fakeModel>[0];
async function repair(script: Script | null, request: Partial<RepairRequest> = {}, compareRepair?: EngineApi["compareRepair"]) {
  const model = script && fakeModel(script);
  const events: RepairEvent[] = [];
  await runRepair({ text: LETTERS, finding, choiceId: "rule-1", ...request }, (e) => events.push(RepairEventSchema.parse(e)), {
    transport: model ? model.transport : null,
    engine: { compareRepair: compareRepair ?? (() => { throw new Error("not expected"); }), evaluateReading },
    session: { retryDelayMs: 0 },
  });
  return { events, model, last: events.filter((e) => e.type !== "stage" && e.type !== "done") };
}

const GOOD = { edits: [{ old: "receives a B.", new: "receives a B+." }] };
const NEW_EXAMPLE = EXAMPLE.replace("a B.", "a B+.");
const reread = (expected = "B+") => ({ examples: [{ quote: NEW_EXAMPLE, cases: [{ situation: "An A- student misses one class", expected }] }] });
const says = (result: string) => ({ results: [{ result, quote: "one third of a letter", step: "One third below A- is B+" }] });

describe("applyEdits", () => {
  it("changes only the named words and keeps track of positions", () => {
    const text = "One. Two two stays as it was. Three.";
    const r = applyEdits(prepare(text), [{ old: "Three", new: "3" }, { old: "One", new: "The first" }]);
    expect(r.newText).toBe("The first. Two two stays as it was. 3.");
    const moved = r.moved({ start: 5, end: 13 });
    expect(r.newText.slice(moved.start, moved.end)).toBe("Two two ");
  });

  it.each([
    ["words that are not there", [{ old: "Four", new: "x" }]],
    ["words that are there twice", [{ old: "same", new: "x" }]],
    ["half a grade", [{ old: "a B", new: "a C" }]],
    ["empty words", [{ old: "", new: "x" }]],
    ["edits that touch", [{ old: "One and", new: "x" }, { old: "and two", new: "y" }]],
    ["no change at all", [{ old: "One", new: "One" }]],
  ])("refuses %s", (_, edits) => {
    expect(() => applyEdits(prepare("One and two. The same, the same. It is a B+ grade."), edits)).toThrow(BadOutput);
  });
});

describe("runRepair, self-exam", () => {
  it("fixes the example after a blind re-check", async () => {
    const { events, last, model } = await repair({ rewrite: [GOOD], find_examples: [reread()], apply_rules: [says("B+")] });
    expect(last).toMatchObject([{
      type: "fixed",
      edits: GOOD.edits,
      newText: LETTERS.replace("receives a B.", "receives a B+."),
      sides: [{ result: "B+" }, { result: "B+" }],
      summary: "Both now give B+. Re-checked.",
    }]);
    expect(events.at(-1)).toMatchObject({ type: "done", aiCalls: 3 });
    for (const r of model?.seen.filter((x) => x.name !== "rewrite") ?? []) {
      expect(r.prompt).not.toContain("receives a B.");
      expect(r.prompt).not.toContain("give different results");
    }
    expect(model?.prompts("apply_rules")[0]).not.toContain("receives a B+");
  });

  it("tries once more, then changes nothing", async () => {
    const { last, model } = await repair({ rewrite: [GOOD], find_examples: [reread()], apply_rules: [says("B")] });
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
    const [first = "", second = ""] = model?.prompts("rewrite") ?? [];
    expect(first).not.toContain("earlier rewrite");
    expect(second).toContain("earlier rewrite");
    expect(second).toContain("still gets B from the rules, not B+");
    expect(second).toContain(GOOD.edits[0]?.new);
  });

  it("accepts a good second try", async () => {
    const { last } = await repair({ rewrite: [GOOD], find_examples: [reread()], apply_rules: (_, n) => says(n === 0 ? "B" : "B+") });
    expect(last).toMatchObject([{ type: "fixed" }]);
  });

  it("refuses a fix that only deletes the example", async () => {
    const { last } = await repair({ rewrite: [{ edits: [{ old: EXAMPLE, new: "" }] }], find_examples: [{ examples: [] }], apply_rules: [says("B+")] });
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
  });

  it("refuses a fix whose example still prints the old result", async () => {
    const edits = [{ old: "Attendance is taken daily", new: "We take attendance daily" }];
    const still = { examples: [{ quote: EXAMPLE, cases: [{ situation: "An A- student misses one class", expected: "B" }] }] };
    const { last } = await repair({ rewrite: [{ edits }], find_examples: [still], apply_rules: [says("B+")] });
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
  });

  it("changes nothing when no edit can be placed", async () => {
    const { last } = await repair({ rewrite: [{ edits: [{ old: "not in the rules", new: "x" }] }] });
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
  });

  it("reports an outage as an outage", async () => {
    const { last } = await repair({ rewrite: [GOOD], find_examples: [new AiError("AI_DOWN", "down")] });
    expect(last).toMatchObject([{ type: "error", code: "AI_DOWN" }]);
  });

  it("needs a key, a real choice and a target", async () => {
    expect((await repair(null)).last).toMatchObject([{ type: "error", code: "NO_KEY" }]);
    expect((await repair({}, { choiceId: "nope" })).last).toMatchObject([{ type: "error", code: "BAD_REQUEST" }]);
    expect((await repair({}, { finding: { ...finding, type: "CONDUCT" } })).last).toMatchObject([{ code: "BAD_REQUEST" }]);
  });
});

describe("runRepair, typed findings", () => {
  const quote = "at most 50 points";
  const policy: Policy = {
    fields: FIELDS.map((f) => ({ ...f, span: { quote, start: TEXT.indexOf(quote), end: TEXT.indexOf(quote) + quote.length } })),
    readings: [{ id: "r", label: "r", because: [], result: { op: "ref", id: "work_mark" } }],
    examples: [], notModelled: [],
  };
  const conduct: Finding = {
    ...finding, type: "CONDUCT", example: undefined, headline: "Skipping beats coming to class.",
    choices: [{ id: "no", label: "No", wanted: "Skipping must never beat coming to class." }],
  };
  const request = { text: TEXT, finding: conduct, choiceId: "no", policy };
  const newQuote = "at most 40 points";
  const script: Script = {
    rewrite: [{ edits: [{ old: quote, new: newQuote }] }],
    translate: [reply(reply().nodes.map((n) => (n.id === "cap" ? { ...n, value: 40, quote: newQuote } : n)))],
  };
  const sides = [{ label: "Came", result: "80", spans: [], steps: [] }, { label: "Skipped", result: "40", spans: [], steps: [] }];

  it("re-reads the new text blind and lets code compare", async () => {
    let after: Policy | undefined;
    const { last, model } = await repair(script, request, (_b, a) => { after = a; return { ok: true, sides }; });
    expect(last).toMatchObject([{ type: "fixed", sides, newText: TEXT.replace(quote, newQuote) }]);
    const [prompt = ""] = model?.prompts("translate") ?? [];
    expect(prompt).toContain(newQuote);
    expect(prompt).not.toContain(quote);
    expect(JSON.stringify(after)).not.toContain(quote);
  });

  it("sends the chosen wish, keeps it from the fresh reader, and returns the new rules", async () => {
    const wishes = [
      { id: "lower" as const, label: "Lower the student who skipped", wanted: "WISH-LOWER" },
      { id: "raise" as const, label: "Raise the student who came", wanted: "WISH-RAISE" },
    ];
    const two = { ...request, finding: { ...conduct, choices: [{ id: "no", label: "No", wanted: "either", wishes }] } };
    let seen: unknown;
    const { last, model } = await repair(script, { ...two, wishId: "raise" }, (_b, _a, _f, _c, wish) => { seen = wish; return { ok: true, sides }; });
    expect(seen).toEqual(wishes[1]);
    expect(model?.prompts("rewrite")[0]).toContain("WISH-RAISE");
    expect(model?.prompts("rewrite")[0]).not.toContain("WISH-LOWER");
    expect(model?.prompts("translate")[0]).not.toContain("WISH");
    expect(last).toMatchObject([{ type: "fixed", policyAfter: { readings: [{ id: "reading-1" }] } }]);
    expect((await repair({}, two)).last).toMatchObject([{ type: "error", code: "BAD_REQUEST" }]);
  });

  it("changes nothing when code finds another student changed", async () => {
    const { last, model } = await repair(script, request, () => ({ ok: false, reason: "someone else changed" }));
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
    expect(model?.prompts("rewrite")[1]).toContain("someone else changed");
    // The reason is for the writer. Fresh readers stay blind.
    expect(model?.prompts("translate").join()).not.toContain("someone else changed");
  });

  const read = (cap: number) => reply(reply().nodes.map((n) => (n.id === "cap" ? { ...n, value: cap, quote: cap === 40 ? newQuote : null } : n)));

  it("isn't stopped by one reader who slips", async () => {
    const { last } = await repair({ ...script, translate: (_, n) => read(n === 0 ? 10 : 40) }, request, () => ({ ok: true, sides }));
    expect(last).toMatchObject([{ type: "fixed" }]);
  });

  it("changes nothing when no two readers agree", async () => {
    const { last } = await repair({ ...script, translate: (_, n) => read(n + 1) }, request, () => ({ ok: true, sides }));
    expect(last).toEqual([{ type: "not_fixed", reason: NOT_FIXED }]);
  });
});

describe("runRepair with the real engine", () => {
  const text = "Late work can earn at most 50 points. If you skipped class, your work can earn at most 70 points.";
  const nodes = (skipped: number, words: string) => [
    node("work", "ref", { ref: "work_mark" }),
    node("days", "ref", { ref: "days_late" }),
    node("zero", "const", { value: 0 }),
    node("late", "gt", { args: ["days", "zero"] }),
    node("fifty", "const", { value: 50, quote: "at most 50 points" }),
    node("low", "min", { args: ["work", "fifty"] }),
    node("came", "if", { args: ["late", "low", "work"] }),
    node("cap", "const", { value: skipped, quote: words }),
    node("skip", "min", { args: ["work", "cap"] }),
  ];
  const reading = (skipped: number, words: string) => ({
    ...reply(nodes(skipped, words)),
    readings: [{ label: "r", because: [], passed: null, roots: [{ status: "present", node: "came" }, { status: "skipped", node: "skip" }] }],
  });

  it.each([[50, "fixed"], [60, "not_fixed"]])("a new limit of %i is %s", async (limit, end) => {
    const session = new Session(fakeModel({ translate: [reading(70, "at most 70 points")] }).transport);
    const { policy } = await translateOnce(prepare(text), "work", FIELDS, session.ask);
    const conduct = searchPolicy(policy).findings.find((f) => f.type === "CONDUCT");
    const no = conduct?.choices.find((c) => c.wanted !== null);
    if (!conduct || !no) throw new Error("the engine found nothing");
    const { last } = await repair(
      {
        rewrite: [{ edits: [{ old: "at most 70 points", new: `at most ${limit} marks` }] }],
        translate: [reading(limit, `at most ${limit} marks`)],
      },
      { text, finding: conduct, choiceId: no.id, wishId: "lower", policy },
      compareRepair,
    );
    expect(last).toMatchObject([{ type: end }]);
  });
});
