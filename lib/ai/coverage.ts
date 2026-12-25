/**
 * Marks every sentence as checked, not checked or not a rule. "Checked" needs
 * evidence: words that a reading or the self-exam really used. Nothing is
 * called checked because it looks fine.
 */
import type { Sentence, Span } from "@/lib/contract";
import { overlaps, spanAt, type Range, type Source } from "./spans";

const ABBREVIATION = /(?:\b(?:e\.g|i\.e|etc|vs|approx|no|mr|mrs|ms|dr|prof|a\.m|p\.m|ex)|\b[A-Z])\.$/i;

export function splitSentences(source: Source): Span[] {
  const text = source.shown;
  const spans: Span[] = [];
  let from = 0;
  const close = (to: number) => {
    let start = from;
    let end = to;
    while (start < end && /[\s\u2022*#-]/.test(text[start] ?? "")) start += 1;
    while (end > start && /\s/.test(text[end - 1] ?? "")) end -= 1;
    if (/[\p{L}\p{N}]/u.test(text.slice(start, end))) spans.push(spanAt(source, start, end));
    from = to;
  };
  // A PDF breaks lines in the middle of sentences. That is not where a sentence ends.
  const isWrap = (at: number) => {
    const line = text.slice(text.lastIndexOf("\n", at - 1) + 1, at).trimEnd();
    const next = /^[^\S\n]*([^\n]*)/.exec(text.slice(at + 1))?.[1] ?? "";
    if (line === "" || next === "" || /[.!?:;]$/.test(line) || /^(?:[\u2022*#-]|\(?[a-z0-9]{1,2}[.)]\s)/i.test(next)) return false;
    return /^[a-z]/.test(next) || line.length >= 60;
  };
  for (const m of text.matchAll(/\n|[.!?]["')\]]*(?=\s)/g)) {
    const end = m.index + m[0].length;
    if (m[0] === "\n" && isWrap(m.index)) continue;
    // "e.g." and "2." don't end a sentence.
    if (m[0] !== "\n" && (ABBREVIATION.test(text.slice(from, end)) || /(?:^|\s)\d{1,2}\.$/.test(text.slice(from, end)))) {
      continue;
    }
    close(end);
  }
  close(text.length);
  return spans;
}

type Refusal = {
  pattern: RegExp;
  unless?: RegExp;
  why: string;
  /** The whole result depends on it, so the search can't run at all. */
  blocks: boolean;
  /** Said when the rest of the sentence was used, because the scenario settles the open part. */
  settled?: string;
};

const REFUSALS: Refusal[] = [
  {
    pattern: /\bcurv(?:e|es|ed|ing)\b/i,
    unless: /\b(?:no|not|never|won't|without|don't|isn't|aren't)\b[^.]{0,50}\bcurv/i,
    why: "This is graded on a curve, so it depends on the other students' marks.",
    blocks: true,
  },
  {
    pattern: /\bstandard deviations?\b|\bz-scores?\b|\bpercentile\b/i,
    why: "This depends on how the other students did.",
    blocks: true,
  },
  {
    pattern: /\b(?:discretion|approval|judge?ment) of the principal\b|\bapproved by the principal\b|\bprincipal's (?:discretion|judge?ment|approval)\b/i,
    why: "This depends on the principal's judgement.",
    blocks: false,
  },
  {
    pattern: /\bdiscretion\b|\bcase[- ]by[- ]case\b|\bsees? fit\b|\b(?:teacher|instructor|professor)(?:'s)? judge?ment\b/i,
    why: "This depends on the teacher's judgement.",
    blocks: false,
  },
  {
    pattern: /\b(?:prior|advance|special|previous|alternat(?:iv)?e) (?:arrangements?|permission|approval|agreement)\b|\barrange(?:d|ments?) in advance\b/i,
    why: "This depends on an arrangement made beforehand, which the rules don't spell out.",
    blocks: false,
    settled: "Checked for a student without any such arrangement.",
  },
  {
    pattern: /\bhurdles?\b/i,
    unless: /\d/,
    why: "This names a hurdle but doesn't say what it is.",
    blocks: false,
  },
];

export type Unclear = { span: Span; why: string; blocks: boolean; settled?: string };

export function findRefusals(sentences: Span[]): Unclear[] {
  return sentences.flatMap((span) => {
    const hit = REFUSALS.find((r) => r.pattern.test(span.quote) && !r.unless?.test(span.quote));
    return hit ? [{ span, why: hit.why, blocks: hit.blocks, ...(hit.settled ? { settled: hit.settled } : {}) }] : [];
  });
}

const RULE_WORDS =
  /\d+\s*%|\b(?:grad(?:e|es|ed|ing)|marks?|points?|percent|credit|scores?|average|late|deadline|due|absen(?:t|ce|ces)|unexcused|excused|suspen(?:ded|sion)|make-?up|penalt(?:y|ies)|deduct\w*|lose|zero|pass(?:es|ed|ing)?|fail\w*|drop(?:s|ped)?|exams?|quiz(?:zes)?|homework|assignments?|resubmit|extension)\b/i;

export function classify(
  sentences: Span[],
  evidence: Range[],
  leftOut: { span: Range; why: string; settled?: string }[],
  reasonIfUnread: string,
): Sentence[] {
  return sentences.map((span) => {
    // "Can't check" wins: a half-understood sentence must not look checked.
    const gap = leftOut.find((g) => overlaps(g.span, span));
    const used = evidence.some((e) => overlaps(e, span));
    if (gap?.settled && used) return { span, status: "checked", why: gap.settled };
    if (gap) return { span, status: "not_checked", why: gap.why };
    if (used) return { span, status: "checked" };
    if (RULE_WORDS.test(span.quote)) return { span, status: "not_checked", why: reasonIfUnread };
    return { span, status: "not_a_rule" };
  });
}
