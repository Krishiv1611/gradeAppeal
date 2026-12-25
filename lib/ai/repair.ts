/**
 * One repair. The model rewrites the fewest words it can, code applies the
 * edits, and fresh readers who never see the old text answer again. Two of them
 * must agree, like in a check. The teacher only ever sees a rewrite that passed.
 * If the first try fails, the second is told what went wrong.
 */
import { z } from "zod";
import {
  type Choice,
  type Edit,
  type EngineApi,
  type Field,
  type Finding,
  type Policy,
  type RepairEvent,
  type RepairRequest,
  type Side,
  type Wish,
} from "@/lib/contract";
import { textProblem } from "./check";
import { AiError, BadOutput, SAY, Session, type Ask, type SessionOptions, type Transport } from "./client";
import { rewritePrompt } from "./prompts";
import { compareResults } from "./results";
import { askRules, exampleSide, findExamples, ruleSide, sentence } from "./self-exam";
import { locate, overlaps, prepare, type Range, type Source } from "./spans";
import { carryScale, translateAgreed, TRANSLATE_CALLS } from "./translate";

export const NOT_FIXED = "This rewrite didn't pass. Nothing was changed.";

export type RepairDeps = {
  transport: Transport | null;
  engine: Pick<EngineApi, "compareRepair" | "evaluateReading">;
  signal?: AbortSignal;
  now?: () => number;
  session?: Omit<SessionOptions, "signal">;
};

/* ------------------------------------------------------------------ */
/* Edits                                                               */
/* ------------------------------------------------------------------ */

export type Rewrite = {
  edits: Edit[];
  newText: string;
  /** Where a range of the old text ended up in the new text. */
  moved: (range: Range) => Range;
};

const RewriteReply = z.object({
  edits: z.array(z.object({ old: z.string(), new: z.string() })).min(1).max(6),
});

/** Throws BadOutput unless every `old` is in the text exactly once and no two edits touch. */
export function applyEdits(source: Source, wanted: Edit[]): Rewrite {
  const placed = wanted
    .map((edit) => {
      const hit = locate(source, edit.old);
      if (!hit.ok) throw new BadOutput("old words are not there exactly once");
      // `locate` trims, so the replacement must not bring the outer spaces back.
      return { ...hit.span, new: edit.new.trim() };
    })
    .sort((a, b) => a.start - b.start);
  if (placed.some((p, i) => { const next = placed[i + 1]; return next !== undefined && overlaps(p, next); })) {
    throw new BadOutput("edits overlap");
  }
  let newText = "";
  let at = 0;
  for (const p of placed) {
    newText += source.original.slice(at, p.start) + p.new;
    at = p.end;
  }
  newText += source.original.slice(at);
  if (newText === source.original || textProblem(newText)) throw new BadOutput("nothing usable changed");

  const shift = (position: number, side: "start" | "end"): number => {
    let delta = 0;
    for (const p of placed) {
      if (p.end <= position) delta += p.new.length - (p.end - p.start);
      // Inside an edit: the whole replacement counts as part of the range.
      else if (p.start < position) return p.start + delta + (side === "start" ? 0 : p.new.length);
    }
    return position + delta;
  };
  return {
    edits: placed.map((p) => ({ old: p.quote, new: p.new })),
    newText,
    moved: ({ start, end }) => ({ start: shift(start, "start"), end: shift(end, "end") }),
  };
}

/* ------------------------------------------------------------------ */
/* Blind re-checks                                                     */
/* ------------------------------------------------------------------ */

type Recheck = { ok: true; sides: Side[]; summary: string; policyAfter?: Policy } | { ok: false; why: string };

/** The rules alone must now give the target, and the example must print it too. */
async function recheckExample(finding: Finding, target: string, rewrite: Rewrite, ask: Ask): Promise<Recheck> {
  if (!finding.example) return { ok: false, why: "The example is missing." };
  const source = prepare(rewrite.newText);
  const region = rewrite.moved(finding.example.span);
  const examples = await findExamples(source, ask);

  // The example must still be there, and one of its printed results must be the target.
  const cases = examples.cases.filter((c) => overlaps(c.example, region));
  const match = cases.find((c) => compareResults(c.expected.quote, target) === "same");
  if (!match) return { ok: false, why: `The example has to stay, and has to print ${target}.` };

  const situations = [...new Set([finding.situation, match.situation].map(sentence))];
  const answers = await Promise.all(situations.map((s) => askRules(source, examples.ranges, s, ask)));
  const wrong = answers.flat().find((a) => compareResults(target, a.result) !== "same");
  if (wrong) return { ok: false, why: `With the example hidden, a fresh reader still gets ${clip(wrong.result, 60)} from the rules, not ${target}.` };
  const [answer] = answers.flat();
  if (!answer) return { ok: false, why: "A fresh reader got no answer from the rules." };
  return {
    ok: true,
    sides: [ruleSide(answer, false), exampleSide(match.expected, match.example)],
    summary: `Both now give ${target}. Re-checked.`,
  };
}

/** Typed findings: read the new text afresh, then let code compare. */
async function recheckPolicy(
  before: Policy,
  finding: Finding,
  choice: Choice,
  wish: Wish | undefined,
  rewrite: Rewrite,
  ask: Ask,
  engine: RepairDeps["engine"],
): Promise<Recheck> {
  const source = prepare(rewrite.newText);
  // Same quantities, but no word of the old text: positions there mean nothing here.
  const fields = before.fields.map((field): Field =>
    field.kind === "number"
      ? { ...field, span: undefined }
      : { ...field, span: undefined, values: field.values.map((value) => ({ ...value, span: undefined })) },
  );
  const scope = fields.some((f) => f.id === "work_mark") ? "work" : "course";
  const after = await translateAgreed(source, scope, fields, ask, engine.evaluateReading);
  // One reader alone could have slipped, for the fix or against it.
  if (!after.agreed) return { ok: false, why: "Fresh readers understood the new wording in different ways." };
  const scale = carryScale(source, before.scale);
  const policyAfter: Policy = { ...after.policy, ...(scale ? { scale } : {}) };
  const result = engine.compareRepair(before, policyAfter, finding, choice, wish);
  if (!result.ok) return { ok: false, why: result.reason };
  if (result.sides.length === 0) return { ok: false, why: "The new wording gave no result to compare." };
  const results = new Set(result.sides.map((s) => s.result));
  const [only] = results;
  return {
    ok: true,
    sides: result.sides,
    policyAfter,
    summary:
      results.size === 1 && result.sides.length > 1
        ? `${result.sides.length === 2 ? "Both" : "All"} now give ${only}. Re-checked.`
        : "The problem is gone. Re-checked.",
  };
}

/* ------------------------------------------------------------------ */

const clip = (s: string, n = 500) => s.replace(/\s+/g, " ").trim().slice(0, n);

function describe(finding: Finding): string {
  const sides = finding.sides
    .slice(0, 4)
    .map((s) => `${clip(s.label, 80)}: ${clip(s.result, 80)}${s.spans[0] ? ` (from the words: ${clip(s.spans[0].quote, 300)})` : ""}`);
  return [clip(finding.headline), `Situation: ${clip(finding.situation)}`, ...sides].join("\n");
}

export async function runRepair(
  request: RepairRequest,
  emit: (event: RepairEvent) => void,
  deps: RepairDeps,
): Promise<void> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fail = (event: Extract<RepairEvent, { type: "error" }>["code"], message: string) =>
    emit({ type: "error", code: event, message });

  const { text, finding, choiceId, wishId, policy } = request;
  const problem = textProblem(text);
  if (problem) return fail(problem.code, problem.message);
  const choice = finding.choices.find((c) => c.id === choiceId);
  const typed = finding.type === "CONDUCT" || finding.type === "DROP" || finding.type === "SPLIT";
  const wish = choice?.wishes?.find((w) => w.id === wishId);
  if (!choice || choice.wanted === null || (choice.wishes && !wish) || (typed ? !policy : !choice.target || !finding.example)) {
    return fail("BAD_REQUEST", "That choice doesn't match this problem. Run the check again.");
  }
  if (!deps.transport) return fail("NO_KEY", SAY.noKey);

  const session = new Session(deps.transport, { ...deps.session, signal: deps.signal });
  const say = (event: RepairEvent) => {
    if (!session.stopped) emit(event);
  };
  const done = () =>
    say({ type: "done", model: session.model, at: new Date(now()).toISOString(), aiCalls: session.calls, ms: now() - started, log: session.log });

  const source = prepare(text);
  const wanted = clip(wish?.wanted ?? choice.wanted);
  let failed: { edits: Edit[]; why: string } | null = null;
  try {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      say({ type: "stage", stage: "rewrite", status: "start" });
      let rewrite: Rewrite;
      try {
        rewrite = await session.ask({
          ...rewritePrompt(source.shown, describe(finding), wanted, failed),
          parse: (raw) => applyEdits(source, RewriteReply.parse(raw).edits),
        });
      } finally {
        say({ type: "stage", stage: "rewrite", status: "done" });
      }

      say({ type: "stage", stage: "recheck", status: "start" });
      let recheck: Recheck;
      try {
        recheck =
          typed && policy
            ? await recheckPolicy(policy, finding, choice, wish, rewrite, session.share(TRANSLATE_CALLS), deps.engine)
            : await recheckExample(finding, choice.target ?? "", rewrite, session.ask);
      } catch (error) {
        // An unreadable answer is a failed re-check. A dead connection is not.
        if (!(error instanceof AiError) || error.code !== "BAD_AI_OUTPUT") throw error;
        recheck = { ok: false, why: "A fresh reader could not make sense of the new wording." };
      }
      say({ type: "stage", stage: "recheck", status: "done" });

      if (recheck.ok) {
        say({
          type: "fixed",
          edits: rewrite.edits,
          newText: rewrite.newText,
          sides: recheck.sides,
          summary: recheck.summary,
          ...(recheck.policyAfter ? { policyAfter: recheck.policyAfter } : {}),
        });
        return done();
      }
      failed = { edits: rewrite.edits, why: clip(recheck.why) };
    }
  } catch (error) {
    if (session.stopped) return;
    if (!(error instanceof AiError)) return fail("BAD_AI_OUTPUT", SAY.bad);
    if (error.code !== "BAD_AI_OUTPUT") return fail(error.code === "STOPPED" ? "AI_DOWN" : error.code, error.message);
    // The rewriter itself never gave a usable edit: nothing was changed, and we say so.
  }
  say({ type: "not_fixed", reason: NOT_FIXED });
  done();
}
