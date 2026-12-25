/**
 * Compares two printed results: "B+" and "a B+", "82.50%" and "82.5".
 * It answers "unsure" whenever the two can't fairly be compared, because a
 * false alarm costs more trust than a missed check.
 */
type Canon =
  | { kind: "letter"; key: string }
  | { kind: "number"; value: number; places: number; base: string; unit: string; change: boolean }
  | { kind: "verdict"; key: "pass" | "fail" }
  | { kind: "text"; key: string };

/** Refused work has no mark at all. That is not zero. */
const REFUSED = "not accepted";

const FILLER =
  /^(?:(?:an?|the|her|his|their|final|overall|course|letter|recorded|grade|mark|score|result|of|is|becomes|gets|receives|earns|to|at)(?:\s+|\s*[:=]\s*)|[:=>]\s*)+(?=\S)/;

function canon(raw: string): Canon {
  let s = raw
    .toLowerCase()
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/["'\u2018\u2019\u201C\u201D()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!]+$/, "")
    .replace(/\b([a-f]) plus\b/g, "$1+")
    .replace(/\b([a-f]) minus\b/g, "$1-");
  s = s.replace(FILLER, "").replace(/ (?:grade|for the course|in the course|overall)$/, "");

  const letter = /^([a-f][+-]?)(?=$|[\s,/;])/.exec(s);
  if (letter?.[1] && !/^a [a-z]/.test(s)) return { kind: "letter", key: letter[1] };

  if (/\b(?:not (?:be )?accepted|refused|rejected)\b/.test(s)) return { kind: "text", key: REFUSED };

  if (/^(?:no|zero) (?:credit|marks?|points?)$/.test(s) || s === "zero") s = "0";

  const change =
    !/\b(?:to|becomes|at) \d/.test(s) &&
    (/^-\s?\d/.test(s) ||
      /\b(?:los(?:es?|t|ing)|off|deduct\w*|reduc\w*|minus|drop\w*|lower\w*|penalt\w*|less|fewer|down|extra|bonus|added)\b/.test(s));
  const base = /(?:\/|out of|of)\s*(\d+)/.exec(s);
  const numbers = s.replace(/(?:\/|out of|of)\s*\d+/g, " ").match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
  const [only] = numbers;
  if (only && numbers.length === 1) {
    const plain = only.replace(/,/g, "");
    return {
      kind: "number",
      value: Number(plain),
      places: plain.split(".")[1]?.length ?? 0,
      base: base?.[1] && base[1] !== "100" ? base[1] : "100",
      unit: /\b(day|week|hour|class|absence|assignment)/.exec(s)?.[1] ?? "mark",
      change,
    };
  }
  if (numbers.length === 0 && /\b(?:not pass|fail(?:s|ed|ing|ure)?)\b/.test(s)) return { kind: "verdict", key: "fail" };
  if (numbers.length === 0 && /\bpass(?:es|ed|ing)?\b/.test(s)) return { kind: "verdict", key: "pass" };
  return { kind: "text", key: s };
}

const roundTo = (x: number, places: number) => Math.round(x * 10 ** places + 1e-9) / 10 ** places;

export type Verdict = "same" | "different" | "unsure";

/** `printed` is the policy's own result, `answer` is what the rules gave. */
export function compareResults(printed: string, answer: string): Verdict {
  const a = canon(printed);
  const b = canon(answer);
  if (a.kind === "letter" && b.kind === "letter") return a.key === b.key ? "same" : "different";
  if (a.kind === "verdict" && b.kind === "verdict") return a.key === b.key ? "same" : "different";
  if (a.kind === "number" && b.kind === "number") {
    if (a.change !== b.change || a.unit !== b.unit || a.base !== b.base) return "unsure";
    if (Math.abs(a.value - b.value) < 1e-9) return "same";
    // 87 printed for 86.67 is rounding, not a contradiction.
    if (a.places < b.places && roundTo(b.value, a.places) === a.value) return "same";
    if (b.places >= 1 && b.places < a.places && roundTo(a.value, b.places) === b.value) return "same";
    return "different";
  }
  if (a.kind === "text" && b.kind === "text" && a.key === b.key) return "same";
  const kinds = [a, b];
  const refused = kinds.some((k) => k.kind === "text" && k.key === REFUSED);
  if (refused && kinds.some((k) => k.kind === "number" && !k.change && k.unit === "mark" && k.value > 0)) return "different";
  if (kinds.some((k) => k.kind === "verdict" && k.key === "fail") && kinds.some((k) => k.kind === "letter" && k.key === "f")) {
    return "same";
  }
  return "unsure";
}
