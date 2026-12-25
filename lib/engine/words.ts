/** Plain words for findings. Facts come in as arguments; nothing here decides anything. */
import type { Field, GradeBand, Student } from "../contract";
import { cmp, format, formatAt, fromNumber, isRefused, isShownExactly, type Q } from "./fraction";
import type { Result } from "./space";

type NumberField = Extract<Field, { kind: "number" }>;

const NAMES = ["Maya", "Leo", "Sara", "Omar", "Nina", "Ben", "Ava", "Sam"];

export function hash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x1234567;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) ^ (b >>> 13);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
export const firstName = (key: string) => NAMES[parseInt(hash(key).slice(0, 6), 16) % NAMES.length];

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Exam mark" -> "exam mark", but "GPA" stays. */
export const lower = (s: string) => (/^[A-Z][a-z]/.test(s) || /^[A-Z] /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** The student's own mark for one piece of work, before any rule. Code owns this name. */
export const isWorkMark = (f: Field) => f.id === "work_mark" || f.id === "work";
export const isDaysLate = (f: Field) => f.id === "days_late";

export function amount(f: NumberField, v: number): string {
  if (f.unit === "percent") return `${v}%`;
  if (f.unit === "days") return `${v} ${v === 1 ? "day" : "days"}`;
  if (f.unit === "points") return `${v} ${v === 1 ? "point" : "points"}`;
  return String(v);
}

function fact(f: Field, v: number | string): string {
  if (f.kind === "status") return `${capital(f.label)}: ${lower(f.values.find((o) => o.id === v)?.label ?? String(v))}.`;
  const n = Number(v);
  if (isWorkMark(f)) return `The work earned ${n} marks.`;
  if (isDaysLate(f)) return n === 0 ? "It was handed in on time." : `It was handed in ${amount(f, n)} late.`;
  return `${capital(f.label)}: ${amount(f, n)}.`;
}

/** Only what the rules use, and never a result. */
export function describe(fields: Field[], used: Set<string>, s: Student, skip?: string): string {
  const facts = fields.filter((f) => used.has(f.id) && f.id !== skip).map((f) => fact(f, s[f.id]));
  return facts.length ? facts.join(" ") : "Everything else is the same.";
}

/* Exact labels only. "Not present" must never become "coming to class". */
const PHRASES: [RegExp, string][] = [
  [/^(was )?(present|attended|attending|attends|in class|here|came to class|coming to class|attended class|present in class|in attendance|at school)$/, "coming to class"],
  [/^(skipped|skipping|skipped class|skipping class|truant|truancy|cut class|unexcused|unexcused absences?|absent unexcused|absence unexcused|absent without (an )?excuse|(skipped|absent|skipped class),? (with )?no excuse|skipped,? without (an )?excuse)$/, "skipping class"],
  [/^(suspended|suspension|was suspended|suspended from school|out of school suspension)$/, "being suspended"],
  [/^(excused|excused absences?|absent excused|absence excused|absent with (an )?excuse)$/, "an excused absence"],
];

export function phrase(label: string): { text: string; quoted: boolean } {
  const plain = label.toLowerCase().replace(/[()\-–—_.:]+/g, " ").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
  for (const [re, text] of PHRASES) if (re.test(plain)) return { text, quoted: false };
  return { text: `“${label}”`, quoted: true };
}

/** How to speak of the student, in a sentence, on a button, and as "the ... student". */
export function person(label: string): { who: string; short: string; the: string; all: string } {
  switch (phrase(label).text) {
    case "coming to class": return { who: "who came to class", short: "the student who came", the: "the student who came", all: "students who came" };
    case "skipping class": return { who: "with an unexcused absence", short: "the student who skipped", the: "the absent student", all: "students with an unexcused absence" };
    case "being suspended": return { who: "who was suspended", short: "the suspended student", the: "the suspended student", all: "suspended students" };
    case "an excused absence": return { who: "with an excused absence", short: "the excused student", the: "the excused student", all: "students with an excused absence" };
  }
  const marked = `marked "${label}"`;
  return { who: marked, short: `the student ${marked}`, the: `the student ${marked}`, all: `students ${marked}` };
}

const ORDINALS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
export const ordinal = (n: number) => ORDINALS[n] ?? `${n}th`;

/** The line of the policy's own scale that this mark falls on. Refused work has none. */
export function bandOf(r: Result, scale: GradeBand[] | undefined): GradeBand | undefined {
  if (!scale || r.value.d <= 0) return undefined;
  let best: GradeBand | undefined;
  for (const b of scale) {
    if (cmp(r.value, fromNumber(b.min)) >= 0 && (!best || b.min > best.min)) best = b;
  }
  return best;
}

/** Only used to choose which true finding to show first. */
export function blame(label: string, id: string): number {
  const s = `${label} ${id}`.toLowerCase();
  if (/unexcus|skip|truan|no excuse|without (an )?excuse|cheat|plagiar|dishonest|copied/.test(s)) return 3;
  if (/excus|medical|sick|ill(ness)?\b|approved|bereave|religio/.test(s)) return 0;
  if (/suspen/.test(s)) return 1;
  return 2;
}

const passed = (r: Result) => r.pass === 1 || r.pass === 2;
export const passDiffers = (rs: Result[]) => rs.every(passed) && new Set(rs.map((r) => r.pass)).size > 1;

/** What is printed large. Different results never print the same. */
export function printed(rs: Result[]): string[] {
  if (passDiffers(rs) && !rs.some((r) => isRefused(r.value))) return rs.map((r) => (r.pass === 1 ? "Pass" : "Fail"));
  const distinct = (q: Q[]) => new Set(q.map((v) => formatAt(v, 12))).size;
  const values = rs.map((r) => r.value);
  let out = values.map(format);
  for (let p = 3; p <= 12 && new Set(out).size < distinct(values); p++) out = values.map((v) => formatAt(v, p));
  return out;
}

/** Does this result match the printed one? */
export function matches(r: Result, target: string): boolean {
  const t = target.trim().toLowerCase();
  if (t === "pass" || t === "fail") return r.pass === (t === "pass" ? 1 : 2);
  if (t === "not accepted" || isRefused(r.value)) return t === "not accepted" && isRefused(r.value);
  const m = /^(-?\d+(?:\.(\d+))?)\s*%?$/.exec(t);
  if (!m) return false;
  const want = fromNumber(Number(m[1]));
  if (cmp(r.value, want) === 0) return true;
  // A printed value is rounded only when the exact one is too long to write out.
  const places = m[2]?.length ?? 0;
  return !isShownExactly(r.value) && formatAt(r.value, places) === formatAt(want, places);
}
