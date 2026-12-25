/**
 * Test A's comparison: is the computed final result the answer the school printed?
 * Works on whole results only. It never looks for one string inside the other.
 */
export type Verdict = "same" | "different" | "unsure";

type Printed =
  | { kind: "number"; value: number; places: number; percent: boolean; outOf?: number }
  | { kind: "letter"; key: string }
  | { kind: "words"; key: string };

const LEAD = /^(?:(?:an?|the|his|her|their|final|overall|course|semester|quarter|cumulative|weighted|unweighted|letter|grade|point|average|gpa|mark|score|result|total|of|is|=)[\s:]+)+(?=\S)/i;

export function readAnswer(raw: string): Printed {
  const s = raw.replace(/[\u2212\u2013]/g, "-").replace(/["'\u2018\u2019\u201c\u201d]/g, "").replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");
  const bare = s.replace(LEAD, "");
  // Letters exactly: "A" is not "A-". A capital is required, so the word "a" is never a grade.
  const letter = /^([A-F][+-]?)(?: grade)?$/.exec(s) ?? /^([A-F][+-]?)(?: grade)?$/.exec(bare);
  if (letter) return { kind: "letter", key: letter[1] };

  const ratio = /^(-?\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+(?:\.\d+)?)(?: points?| marks?)?$/i.exec(bare);
  if (ratio && Number(ratio[2]) > 0) return number(ratio[1], false, Number(ratio[2]));
  const plain = /^(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*(%|percent)?(?: points?| marks?| gpa| grade points?)?$/i.exec(bare);
  if (plain) return number(plain[1].replace(/,/g, ""), !!plain[2]);
  return { kind: "words", key: s.toLowerCase() };
}

const number = (digits: string, percent: boolean, outOf?: number): Printed =>
  ({ kind: "number", value: Number(digits), places: digits.split(".")[1]?.length ?? 0, percent, ...(outOf ? { outOf } : {}) });

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
/** Half goes up, with a little room for binary floats such as 86.125. */
const round = (x: number, places: number) => Math.floor(x * 10 ** places + 0.5 + 1e-9) / 10 ** places;

/** `computed` may have more decimals than the school printed. It may not have fewer. */
function sameNumber(stated: { value: number; places: number }, computed: { value: number; places: number }): Verdict {
  if (near(stated.value, computed.value) || near(stated.value, round(computed.value, stated.places))) return "same";
  // 87 computed for a printed 86.67: too coarse to tell. A person must look.
  if (computed.places < stated.places && near(computed.value, round(stated.value, computed.places))) return "unsure";
  return "different";
}

export function compareAnswers(statedRaw: string, computedRaw: string): Verdict {
  const stated = readAnswer(statedRaw);
  const computed = readAnswer(computedRaw);
  if (stated.kind === "letter" && computed.kind === "letter") return stated.key === computed.key ? "same" : "different";
  if (stated.kind === "number" && computed.kind === "number") {
    if (stated.outOf === computed.outOf) return sameNumber(stated, computed);
    // "41/50" against "41" or "82%". Two different "out of" numbers are left to a person.
    if (stated.outOf && computed.outOf) return "unsure";
    const [ratio, single] = stated.outOf ? [stated, computed] : [computed, stated];
    const asPercent = { value: (ratio.value / ratio.outOf!) * 100, places: Math.max(ratio.places, 6) };
    if (single.percent) return stated.outOf ? sameNumber({ ...asPercent, places: single.places }, single) : sameNumber(stated, asPercent);
    return stated.outOf ? sameNumber(ratio, single) : sameNumber(single, ratio);
  }
  if (stated.kind === "words" && computed.kind === "words" && stated.key === computed.key) return "same";
  return "unsure";
}

/** Is the answer still readable in the text, as a whole word or number? "B" is not in "B+", nor "8" in "8.5" or "80". */
export function appearsIn(text: string, answer: string): boolean {
  const word = /[\p{L}\p{N}]/u;
  const needle = answer.trim();
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    const before = text[at - 1] ?? " ";
    const after = text[at + needle.length] ?? " ";
    const next = text[at + needle.length + 1] ?? " ";
    if (word.test(before) || word.test(after)) continue;
    if (/\d/.test(needle[0]) && /[.,]/.test(before) && /\d/.test(text[at - 2] ?? " ")) continue;
    if (/\d$/.test(needle) && /[.,]/.test(after) && /\d/.test(next)) continue;
    if (/^[A-F]$/.test(needle) && /[+-]/.test(after) && !word.test(next)) continue;
    return true;
  }
  return false;
}
