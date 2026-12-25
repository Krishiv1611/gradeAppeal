/**
 * The AI returns quotes. Code finds the positions.
 *
 * Matching ignores line breaks and repeated spaces, and nothing else: no fuzzy
 * search, no case folding, no swapped punctuation. A quote that is one "+" or
 * "-" away from the text is rejected, and so is a quote that cuts a grade, a
 * number or a word in half ("B" inside "B+", "10" inside "100").
 *
 * Every span carries the pasted text's own characters.
 */
import type { Span } from "@/lib/contract";

export type Source = {
  /** What the person pasted. Spans and repairs always refer to this. */
  original: string;
  /** Same length, character for character aligned. This is what the model sees. */
  shown: string;
};

export type Range = { start: number; end: number };

export type Located =
  | { ok: true; span: Span }
  | { ok: false; reason: "empty" | "missing"; spans: [] }
  /** The words are there more than once. The caller must decide; nothing is guessed here. */
  | { ok: false; reason: "ambiguous"; spans: Span[] };

export function prepare(original: string): Source {
  // The prompts fence the text with three double quotes. It must not close the fence.
  return { original, shown: original.replace(/"""/g, "'''") };
}

/** The quote as a pattern in which any run of white space matches any other. */
function patternOf(quote: string): RegExp {
  const words = quote.split(/\s+/).map((w) => w.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&"));
  return new RegExp(words.join("\\s+"), "g");
}

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const isDigit = (c: string | undefined) => c !== undefined && /\d/.test(c);

/** False when the match cuts through a word, a number or a grade sign. */
function isWhole(text: string, start: number, end: number): boolean {
  const first = text[start];
  const last = text[end - 1];
  const before = text[start - 1];
  const after = text[end];
  if (isWord(before) && isWord(first)) return false;
  if (isWord(last) && isWord(after)) return false;
  if (isDigit(first) && (before === "." || before === ",") && isDigit(text[start - 2])) return false;
  if (isDigit(last) && (after === "." || after === ",") && isDigit(text[end + 1])) return false;
  // "B" is not in "B+". "80" is in "80-89".
  if (isWord(last) && (after === "+" || after === "-") && !isWord(text[end + 1])) return false;
  return true;
}

export function spanAt(source: Source, start: number, end: number): Span {
  return { quote: source.original.slice(start, end), start, end };
}

export function overlaps(a: Range, b: Range): boolean {
  return a.start < b.end && b.start < a.end;
}

export function locate(
  source: Source,
  rawQuote: string,
  options: { within?: Range; exclude?: Range[] } = {},
): Located {
  const quote = rawQuote.trim();
  if (quote === "") return { ok: false, reason: "empty", spans: [] };
  const from = options.within?.start ?? 0;
  const to = options.within?.end ?? source.shown.length;
  const spans: Span[] = [];
  const pattern = patternOf(quote);
  pattern.lastIndex = from;
  for (let m = pattern.exec(source.shown); m; m = pattern.exec(source.shown)) {
    const at = m.index;
    const end = at + m[0].length;
    pattern.lastIndex = at + 1;
    if (end > to) break;
    if (!isWhole(source.shown, at, end)) continue;
    if (options.exclude?.some((r) => overlaps(r, { start: at, end }))) continue;
    spans.push(spanAt(source, at, end));
  }
  const [only] = spans;
  if (!only) return { ok: false, reason: "missing", spans: [] };
  if (spans.length > 1) return { ok: false, reason: "ambiguous", spans };
  return { ok: true, span: only };
}

/** The text with the ranges removed, as the model will see it. */
export function cut(source: Source, ranges: Range[]): string {
  let out = "";
  let at = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start > at) out += source.shown.slice(at, r.start);
    at = Math.max(at, r.end);
  }
  return out + source.shown.slice(at);
}

export function uniqueSpans(spans: Span[]): Span[] {
  const seen = new Set<string>();
  return spans.filter((s) => {
    const key = `${s.start}:${s.end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
