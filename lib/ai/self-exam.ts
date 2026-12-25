/**
 * The self-exam: cover the answer the policy prints for its own example, ask
 * the remaining rules, and compare. The model never sees the printed answer
 * while it is answering: the examples are cut out by code before the call.
 */
import { z } from "zod";
import { MAX_FINDINGS, type Choice, type Finding, type Side, type Span } from "@/lib/contract";
import { AiError, BadOutput, type Ask } from "./client";
import { applyRulesPrompt, findExamplesPrompt } from "./prompts";
import { compareResults } from "./results";
import { cut, locate, uniqueSpans, type Range, type Source } from "./spans";

/** Keeps one check inside the ten-call limit: 1 to find, 3 to answer, 1 spare. */
export const MAX_CASES = 3;
export const SELF_EXAM_CALLS = 5;

export type ExampleCase = {
  situation: string;
  example: Span;
  /** The printed result, word for word from the policy. */
  expected: Span;
};
export type Examples = {
  /** Every worked example, to be cut out before the rules are asked. */
  ranges: Span[];
  cases: ExampleCase[];
  /** Cases the text really contains, including those that couldn't be used. */
  found: number;
};

const ExamplesReply = z.object({
  examples: z.array(
    z.object({
      quote: z.string(),
      cases: z.array(z.object({ situation: z.string(), expected: z.string() })),
    }),
  ),
});

const RESULT_CUE = /(?:\b(?:becomes?|is|are|gets?|receives?|earns?|to|scores?|equals?|gives?|recorded as)|[=>\u2192])\s*(?:an?\s+)?["'(]*$/i;

/**
 * Which printed result belongs to which case. When the same result is printed
 * several times inside one example, a position is used only if it is clear:
 * one per case in order, or the only one that follows a word like "becomes".
 */
function placeResults(source: Source, example: Range, expected: string[]): (Span | "missing" | "unclear")[] {
  return expected.map((words, index) => {
    const hit = locate(source, words, { within: example });
    if (hit.ok) return hit.span;
    if (hit.reason !== "ambiguous") return "missing";
    const same = expected.map((w, i) => ({ w, i })).filter(({ w }) => w === words);
    if (same.length === hit.spans.length) return hit.spans[same.findIndex(({ i }) => i === index)] ?? "unclear";
    const cued = hit.spans.filter((s) => RESULT_CUE.test(source.shown.slice(example.start, s.start)));
    return (cued.length === 1 && cued[0]) || "unclear";
  });
}

/** "your A will become a C" -> "C": the strip covers the result, not the sentence before it. */
export function resultOnly(words: string): string {
  const tail = /^.*\b(?:becomes?|is|gets?|receives?|earns?|(?:reduced|lowered|changed) to|an?)\s+(\S+?)[.,;)]*$/is.exec(words.trim())?.[1];
  return tail && /^(?:[A-F][+\u2212-]?|\d+(?:\.\d+)?%?)$/.test(tail) ? tail : words;
}

function occurrences(text: string, words: string): number {
  const hit = locate({ original: text, shown: text }, words);
  return hit.ok ? 1 : hit.spans.length;
}

export async function findExamples(source: Source, ask: Ask): Promise<Examples> {
  return ask({
    ...findExamplesPrompt(source.shown),
    parse: (raw, last) => {
      const ranges: Span[] = [];
      const cases: ExampleCase[] = [];
      let found = 0;
      for (const item of ExamplesReply.parse(raw).examples) {
        const hit = locate(source, item.quote);
        // Printed twice, word for word: both copies are the example, so both are cut.
        const spans = hit.ok ? [hit.span] : hit.spans;
        const [example] = spans;
        if (!example) {
          if (last) continue;
          throw new BadOutput("example is not in the text");
        }
        ranges.push(...spans);
        found += item.cases.length;
        const places = placeResults(source, example, item.cases.map((c) => resultOnly(c.expected)));
        item.cases.forEach((c, i) => {
          const expected = places[i] ?? "missing";
          // Not the model's mistake: the case counts as found, not as checked.
          if (expected === "unclear") return;
          const situation = c.situation.trim().slice(0, 400);
          // The result must not reach the next call through the situation. The same
          // value may be a starting fact, but then the example prints it once more.
          const leaked =
            expected !== "missing" &&
            occurrences(situation, expected.quote) > occurrences(example.quote, expected.quote) - 1;
          if (expected === "missing" || situation === "" || leaked) {
            if (last) return;
            throw new BadOutput("example result is unusable");
          }
          cases.push({ situation, example, expected });
        });
      }
      return { ranges: uniqueSpans(ranges), cases, found };
    },
  });
}

const AnswersReply = z.object({
  results: z
    .array(z.object({ result: z.string().trim().min(1).max(120), quote: z.string(), step: z.string() }))
    .min(1),
});

export type Answer = { result: string; spans: Span[]; steps: string[] };

/** Prompt B. Sees only the rules with every example cut out, and the starting facts. */
export async function askRules(source: Source, examples: Range[], situation: string, ask: Ask): Promise<Answer[]> {
  return ask({
    ...applyRulesPrompt(cut(source, examples), situation),
    parse: (raw, last) =>
      AnswersReply.parse(raw).results.map(({ result, quote, step }) => {
        const hit = locate(source, quote, { exclude: examples });
        if (!hit.ok && !last) throw new BadOutput("cause is not in the rules");
        return {
          result,
          // An unclear position is shown as no highlight, never as a guess.
          spans: hit.ok ? [hit.span] : [],
          steps: step.trim() ? [step.trim().slice(0, 240)] : [],
        };
      }),
  });
}

/** A short stable id: the same policy and the same finding always give the same one. */
export function stableId(...parts: (string | number)[]): string {
  let h = 0xcbf29ce484222325n;
  for (const ch of parts.join("\u0000")) {
    h = BigInt.asUintN(64, (h ^ BigInt(ch.codePointAt(0) ?? 0)) * 0x100000001b3n);
  }
  return h.toString(36);
}

export function sentence(words: string): string {
  const s = words.trim().replace(/\s+/g, " ");
  return s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");
}

function distinct(answers: Answer[]): Answer[] {
  return answers.filter((a, i) => answers.findIndex((b) => compareResults(b.result, a.result) === "same") === i);
}

export const exampleSide = (expected: Span, example: Span): Side => ({
  label: "Your example says",
  result: expected.quote,
  spans: [example],
  steps: [`The example prints ${expected.quote}.`],
});

export const ruleSide = (answer: Answer, many: boolean): Side => ({
  label: many ? "Your rules could say" : "Your rules say",
  result: answer.result,
  spans: answer.spans,
  steps: answer.steps,
});

/** null = the rules agree with the example. "unsure" = the two can't fairly be compared. */
export function judge(found: ExampleCase, all: Answer[]): Finding | null | "unsure" {
  const { situation, example, expected } = found;
  const answers = distinct(all);
  const verdicts = answers.map((a) => compareResults(expected.quote, a.result));
  if (verdicts.includes("unsure")) return "unsure";
  if (verdicts.every((v) => v === "same")) return null;

  const type = verdicts.includes("same") ? "OMISSION" : "CONTRADICTION";
  const facts = sentence(situation);
  const others = answers.filter((_, i) => verdicts[i] === "different");
  const choice = (id: string, result: string): Choice => ({
    id,
    label: result,
    target: result,
    wanted: `${facts} The result must be ${result}. The rules must say so on their own, and the example must match.`,
  });
  return {
    id: `self-${stableId(type, example.start, example.quote, expected.start, expected.quote)}`,
    type,
    headline:
      type === "CONTRADICTION"
        ? `${facts} Your rules and your own example give different results.`
        : `${facts} Your rules allow more than one result, and only the example settles it.`,
    situation: facts,
    sides: [...answers.map((a) => ruleSide(a, answers.length > 1)), exampleSide(expected, example)],
    question: "Which did you mean?",
    choices: [...others.map((a, i) => choice(`rule-${i + 1}`, a.result)), choice("example", expected.quote)],
    assumptions: [],
    harm: type === "CONTRADICTION" ? 100 : 20,
    agreed: true,
    example: {
      span: example,
      expected: expected.quote,
      expectedSpan: expected,
      ruleAnswers: answers.map((a) => a.result),
    },
  };
}

export type SelfExam = {
  examplesFound: number;
  checked: number;
  findings: Finding[];
  /** Words that were really examined, for the coverage list. */
  evidence: Span[];
};

export async function runSelfExam(source: Source, examples: Examples, ask: Ask): Promise<SelfExam> {
  const rulesLeft = cut(source, examples.ranges).trim();
  // Nothing but examples: there is no rule to ask.
  const cases = rulesLeft.length < 20 ? [] : examples.cases.slice(0, MAX_CASES);
  const settled = await Promise.allSettled(
    cases.map(async (c) => {
      const answers = await askRules(source, examples.ranges, c.situation, ask);
      return { verdict: judge(c, answers), evidence: [c.example, ...answers.flatMap((a) => a.spans)] };
    }),
  );
  const done = settled.flatMap((s) => (s.status === "fulfilled" && s.value.verdict !== "unsure" ? [s.value] : []));
  const failure = settled.find((s) => s.status === "rejected");
  if (failure && !settled.some((s) => s.status === "fulfilled")) {
    throw failure.reason instanceof AiError ? failure.reason : new AiError("BAD_AI_OUTPUT", "The self-exam failed.");
  }
  return {
    examplesFound: examples.found,
    checked: done.length,
    findings: done
      .flatMap((d) => (d.verdict && d.verdict !== "unsure" ? [d.verdict] : []))
      .sort((a, b) => b.harm - a.harm)
      .slice(0, MAX_FINDINGS),
    evidence: uniqueSpans(done.flatMap((d) => d.evidence)),
  };
}
