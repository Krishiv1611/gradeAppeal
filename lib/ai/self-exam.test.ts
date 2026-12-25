import { describe, expect, it } from "vitest";
import { FindingSchema } from "@/lib/contract";
import { Session } from "./client";
import { EXAMPLE, fakeModel, LETTERS } from "./fake";
import { findExamples, resultOnly, runSelfExam } from "./self-exam";
import { prepare } from "./spans";

const RULE = "lowers the final grade by one third of a letter";
const found = (expected = "B", situation = "An A- student misses one class", quote = EXAMPLE) => ({
  examples: [{ quote, cases: [{ situation, expected }] }],
});
const answers = (...results: string[]) => ({
  results: results.map((result) => ({ result, quote: RULE, step: "A- down one third is B+" })),
});

async function exam(text: string, script: Parameters<typeof fakeModel>[0]) {
  const model = fakeModel(script);
  const session = new Session(model.transport, { retryDelayMs: 0 });
  const source = prepare(text);
  const examples = await findExamples(source, session.ask);
  return { model, examples, result: await runSelfExam(source, examples, session.ask) };
}

it.each([
  ["your A will become a C", "C"], ["becomes a B+.", "B+"], ["an 80", "80"], ["reduced to 62%", "62%"],
  ["B+", "B+"], ["loses 10 points", "loses 10 points"], ["passes the course", "passes the course"],
])("takes the result out of %j", (words, result) => expect(resultOnly(words)).toBe(result));

describe("self-exam", () => {
  it("reports a contradiction with both causes marked", async () => {
    const { result } = await exam(LETTERS, { find_examples: [found()], apply_rules: [answers("B+")] });
    expect(result).toMatchObject({ examplesFound: 1, checked: 1 });
    const [finding] = result.findings;
    expect(() => FindingSchema.parse(finding)).not.toThrow();
    expect(finding).toMatchObject({
      type: "CONTRADICTION",
      question: "Which did you mean?",
      example: { expected: "B", ruleAnswers: ["B+"] },
      sides: [
        { label: "Your rules say", result: "B+", spans: [{ quote: RULE }] },
        { label: "Your example says", result: "B", spans: [{ quote: EXAMPLE }] },
      ],
      choices: [{ target: "B+" }, { target: "B" }],
    });
    const at = finding?.example?.expectedSpan;
    expect(LETTERS.slice(at?.start, at?.end)).toBe("B");
    expect(at?.start).toBe(LETTERS.indexOf("a B.)") + 2);
    expect(finding?.choices.every((c) => c.wanted?.includes(c.target ?? "?"))).toBe(true);
  });

  it("never shows the printed answer, or the example, to the reader", async () => {
    const { model } = await exam(LETTERS, { find_examples: [found()], apply_rules: [answers("B+")] });
    const [prompt = ""] = model.prompts("apply_rules");
    expect(prompt).toContain(RULE);
    expect(prompt).toContain("An A- student misses one class");
    expect(prompt).not.toContain("For example");
    expect(prompt).not.toContain("receives a B");
  });

  it("says nothing when the rules agree with the example", async () => {
    const { result } = await exam(LETTERS, { find_examples: [found()], apply_rules: [answers("a B")] });
    expect(result).toMatchObject({ checked: 1, findings: [] });
  });

  it("calls it an omission when one of several answers matches", async () => {
    const { result } = await exam(LETTERS, { find_examples: [found()], apply_rules: [answers("B+", "B", "b+")] });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ type: "OMISSION", example: { ruleAnswers: ["B+", "B"] } });
    expect(result.findings[0]?.choices.map((c) => c.target)).toEqual(["B+", "B"]);
  });

  it("stays silent when the two results can't be compared", async () => {
    const { result } = await exam(LETTERS, { find_examples: [found()], apply_rules: [answers("87")] });
    expect(result).toMatchObject({ examplesFound: 1, checked: 0, findings: [] });
  });

  it("refuses an answer the model corrected", async () => {
    // The policy prints B. The model says B+, twice.
    const { examples, model } = await exam(LETTERS, { find_examples: [found("B+")] });
    expect(examples).toMatchObject({ found: 1, cases: [] });
    expect(model.seen).toHaveLength(2);
  });

  it("refuses an invented example", async () => {
    const { examples } = await exam(LETTERS, { find_examples: [found("B", "x", "A student with 50 gets a B.")] });
    expect(examples).toMatchObject({ found: 0, cases: [], ranges: [] });
  });

  it("refuses a situation that gives the answer away", async () => {
    const { examples } = await exam(LETTERS, { find_examples: [found("B", "An A- student misses one class and gets a B")] });
    expect(examples.cases).toEqual([]);
  });

  it("covers the right number when the example prints it twice", async () => {
    const text = "Late work loses nothing on day one. Example: a 70 handed in one day late stays, so the mark is 70.";
    const quote = text.slice(text.indexOf("Example"));
    const { examples } = await exam(text, {
      find_examples: [found("70", "Work worth 70 is one day late", quote)],
      apply_rules: [{ results: [{ result: "70", quote: "loses nothing on day one", step: "" }] }],
    });
    expect(examples.cases[0]?.expected.start).toBe(text.lastIndexOf("70"));
  });

  it("drops an unclear position instead of guessing", async () => {
    const text = "Marks are capped at seventy. Example: 70, 70, 70 for the three tasks in the unit.";
    const quote = text.slice(text.indexOf("Example"));
    const { examples } = await exam(text, { find_examples: [found("70", "Three tasks", quote)] });
    expect(examples).toMatchObject({ found: 1, cases: [] });
  });

  it("keeps the highlight empty when the cause can't be placed", async () => {
    const { result } = await exam(LETTERS, {
      find_examples: [found()],
      apply_rules: [{ results: [{ result: "B+", quote: "words that are not there", step: "" }] }],
    });
    expect(result.findings[0]?.sides[0]).toMatchObject({ result: "B+", spans: [], steps: [] });
  });

  it("gives the same finding the same id", async () => {
    const run = () => exam(LETTERS, { find_examples: [found()], apply_rules: [answers("B+")] });
    const [a, b] = [await run(), await run()];
    expect(a.result.findings[0]?.id).toBe(b.result.findings[0]?.id);
  });
});
