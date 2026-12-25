/**
 * One check. The self-exam and the full reading run side by side, and the
 * self-exam reports as soon as it is ready.
 *
 * Endings: `done` when there is something to show, or one `error` and nothing
 * after it. The "search" stage happens in the browser, so it is not sent here.
 */
import {
  MAX_POLICY_CHARS,
  type CheckEvent,
  type CheckStage,
  type EngineApi,
  type ErrorCode,
  type Span,
} from "@/lib/contract";
import { AiError, SAY, Session, type SessionOptions, type Transport } from "./client";
import { classify, findRefusals, splitSentences } from "./coverage";
import { findExamples, runSelfExam, SELF_EXAM_CALLS, type SelfExam } from "./self-exam";
import { prepare } from "./spans";
import { neverDecided, readVocabulary, translateAgreed, TRANSLATE_CALLS, type AgreedTranslation } from "./translate";

export type CheckDeps = {
  /** null = no key. */
  transport: Transport | null;
  engine: Pick<EngineApi, "evaluateReading">;
  signal?: AbortSignal;
  now?: () => number;
  session?: Omit<SessionOptions, "signal">;
};

export function textProblem(text: string): { code: ErrorCode; message: string } | null {
  if (text.trim() === "") return { code: "EMPTY", message: "There's nothing here yet. Paste your grading rules first." };
  if (text.length > MAX_POLICY_CHARS) {
    return {
      code: "TOO_LONG",
      message: `That's ${text.length.toLocaleString("en-US")} characters, and the limit is ${MAX_POLICY_CHARS.toLocaleString("en-US")}. Paste only the part about grades.`,
    };
  }
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 15) {
    return { code: "NOT_A_POLICY", message: "This is too short to be grading rules. Paste the part that says how marks are decided." };
  }
  const latin = letters.filter((c) => /\p{Script=Latin}/u.test(c)).length;
  if (latin / letters.length < 0.6) return OTHER_LANGUAGE;
  return null;
}

const OTHER_LANGUAGE = {
  code: "OTHER_LANGUAGE" as const,
  message: "This doesn't look like English. For now, only rules written in English can be checked.",
};
const NOT_A_POLICY = {
  code: "NOT_A_POLICY" as const,
  message: "This doesn't look like grading rules. Paste the part that says how marks, grades or credit are decided.",
};

type Gap = { why: string; span?: Span };
type Reading = { kind: "read"; result: AgreedTranslation } | { kind: "blocked"; gap: Gap };

const settle = <T>(work: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> =>
  work.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

export async function runCheck(text: string, emit: (event: CheckEvent) => void, deps: CheckDeps): Promise<void> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fail = (code: ErrorCode, message: string) => emit({ type: "error", code, message });

  const problem = textProblem(text);
  if (problem) return fail(problem.code, problem.message);
  if (!deps.transport) return fail("NO_KEY", SAY.noKey);

  const session = new Session(deps.transport, { ...deps.session, signal: deps.signal });
  const stage = async <T>(name: CheckStage, work: () => Promise<T>): Promise<T> => {
    say({ type: "stage", stage: name, status: "start" });
    const value = await work();
    say({ type: "stage", stage: name, status: "done" });
    return value;
  };
  let over = false;
  const say = (event: CheckEvent) => {
    if (!over && !session.stopped) emit(event);
  };

  const source = prepare(text);
  const sentences = splitSentences(source);
  const refusals = findRefusals(sentences);
  const blocked = refusals.find((r) => r.blocks);

  const examAsk = session.share(SELF_EXAM_CALLS);
  const readAsk = session.share(TRANSLATE_CALLS);

  const vocabulary = settle(stage("vocabulary", () => readVocabulary(source, readAsk)));

  const exam = settle(
    (async (): Promise<SelfExam> => {
      const examples = await stage("find_examples", () => findExamples(source, examAsk));
      const result =
        examples.cases.length === 0
          ? { examplesFound: examples.found, checked: 0, findings: [], evidence: [] }
          : await stage("self_exam", () => runSelfExam(source, examples, examAsk));
      // With nothing found, first make sure this is a policy at all.
      if (result.checked === 0) {
        const v = await vocabulary;
        if (v.ok && v.value.kind !== "grading_rules") return result;
      }
      say({
        type: "self_exam",
        examplesFound: result.examplesFound,
        checked: result.checked,
        findings: result.findings,
      });
      return result;
    })(),
  );

  const reading = settle(
    (async (): Promise<Reading> => {
      const v = await vocabulary;
      if (!v.ok) throw v.error;
      if (v.value.kind !== "grading_rules") {
        return { kind: "blocked", gap: { why: "Most of this text doesn't say how marks are decided." } };
      }
      if (blocked) return { kind: "blocked", gap: { why: blocked.why, span: blocked.span } };
      const { scope, fields } = v.value;
      if (fields.length === 0) {
        return { kind: "blocked", gap: { why: "These rules don't name any quantity that a result could be worked out from." } };
      }
      const evaluate = deps.engine.evaluateReading;
      const result = await stage("translate", () => translateAgreed(source, scope, fields, readAsk, evaluate));
      const gap = neverDecided(result.policy, evaluate);
      if (gap) return { kind: "blocked", gap };
      const known = result.policy.notModelled;
      const policy = {
        ...result.policy,
        ...(v.value.scale ? { scale: v.value.scale } : {}),
        notModelled: [...refusals.map(({ span, why }) => ({ span, why })), ...known],
      };
      say({ type: "policy", policy, agreed: result.agreed });
      return { kind: "read", result: { ...result, policy } };
    })(),
  );

  const [examEnd, readEnd, words] = await Promise.all([exam, reading, vocabulary]);
  if (session.stopped) return;

  const checked = examEnd.ok ? examEnd.value.checked : 0;
  if (words.ok && words.value.kind !== "grading_rules" && checked === 0) {
    const { code, message } = words.value.kind === "other_language" ? OTHER_LANGUAGE : NOT_A_POLICY;
    return fail(code, message);
  }
  if (!examEnd.ok && !readEnd.ok) {
    const e = examEnd.error instanceof AiError ? examEnd.error : readEnd.error;
    if (e instanceof AiError && e.code !== "STOPPED") return fail(e.code, e.message);
    return fail("BAD_AI_OUTPUT", SAY.bad);
  }

  if (!examEnd.ok) {
    say({ type: "cannot_check", why: "We couldn't test your own worked examples this time. The AI's answer didn't hold together." });
  }
  let leftOut: { span: Span; why: string; settled?: string }[] = refusals;
  let evidence: Span[] = examEnd.ok ? examEnd.value.evidence : [];
  let unread = "This check didn't use this sentence.";
  if (!readEnd.ok) {
    unread = "The full reading didn't finish, so this wasn't checked.";
    say({ type: "cannot_check", why: "We couldn't turn these rules into steps that code can check, so no invented students were tried." });
  } else if (readEnd.value.kind === "blocked") {
    const { why, span } = readEnd.value.gap;
    unread = "The full check couldn't run on these rules.";
    say({ type: "cannot_check", why, ...(span ? { span } : {}) });
  } else {
    const { result } = readEnd.value;
    leftOut = [...refusals, ...result.policy.notModelled];
    if (result.agreed) evidence = [...evidence, ...result.evidence];
    else unread = "The AI read this more than once and got different meanings.";
  }
  say({ type: "coverage", sentences: classify(sentences, evidence, leftOut, unread) });
  say({ type: "done", model: session.model, at: new Date(now()).toISOString(), aiCalls: session.calls, ms: now() - started, log: session.log });
  over = true;
}
