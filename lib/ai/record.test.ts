import { expect, it } from "vitest";
import type { Sample } from "@/lib/contract";
import * as engine from "@/lib/engine";
import { DEFAULT_MODEL as MODEL } from "./models";
import { fakeModel, LETTERS, EXAMPLE, stop, vocabulary } from "./fake";
import { recordSample } from "./record";

const at = (q: string) => ({ quote: q, start: LETTERS.indexOf(q), end: LETTERS.indexOf(q) + q.length });
const side = (result: string) => ({ label: "x", result, spans: [at("one third of a letter")], steps: [] });
const prior: Sample = {
  id: "own-example", title: "t", sourceUrl: "u", text: LETTERS, repairs: {},
  provenance: { kind: "hand_encoded", at: "2026-12-25", note: "n" },
  findings: [{
    id: "p", type: "CONTRADICTION", headline: "h", situation: "s", question: "q", harm: 1, agreed: true, assumptions: [],
    sides: [side("B+"), side("B")], choices: [{ id: "c", label: "l", wanted: null }],
  }],
};
const NEW = EXAMPLE.replace("a B.", "a B+.");
const found = (quote: string, expected: string) => ({ examples: [{ quote, cases: [{ situation: "An A- student misses one class", expected }] }] });
const script = (answer: string): Parameters<typeof fakeModel>[0] => ({
  find_examples: ({ prompt }) => (prompt.includes(NEW) ? found(NEW, "B+") : found(EXAMPLE, "B")),
  apply_rules: ({ prompt }) => ({ results: [{ result: prompt.includes("two thirds") ? "B" : answer, quote: prompt.includes("two thirds") ? "two thirds of a letter" : "one third of a letter", step: "" }] }),
  rewrite: ({ prompt }) => ({ edits: [prompt.includes("must be B+") ? { old: "a B.", new: "a B+." } : { old: "one third", new: "two thirds" }] }),
  vocabulary: [vocabulary({ status: null, fields: [], scope: "course" })],
});
const record = (answer: string, model: string) => {
  const { transport } = fakeModel(script(answer));
  return recordSample(prior, LETTERS, { engine, transport: async (r) => ({ ...(await transport(r)), model }) });
};

it("records the run with the model and date it really had", async () => {
  const sample = await record("B+", MODEL);
  expect(sample.provenance).toMatchObject({ kind: "recorded", model: MODEL, at: expect.stringMatching(/^\d{4}-/) });
  expect(Object.keys(sample.repairs)).toHaveLength(2);
  expect(sample).toMatchObject({ id: "own-example", title: "t", sourceUrl: "u" });
});

it("refuses a run that no longer shows the promised problem", async () => {
  await expect(record("B", MODEL)).rejects.toThrow(/found "no problem"/);
});

it("refuses another model", async () => {
  await expect(record("B+", "someone/else")).rejects.toThrow(/unexpected model/);
});

it("refuses when the AI fails", async () => {
  const { transport } = fakeModel({ find_examples: [stop("refusal")], vocabulary: [stop("refusal")] });
  await expect(recordSample(prior, LETTERS, { engine, transport })).rejects.toThrow(/check:/);
});
