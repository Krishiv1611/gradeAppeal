/** Sentences filled in from data. No AI writes any of these. */
import type { Affected, Edit, Finding, Policy, Student, WhoPays } from "@/lib/contract";

export const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
const isNumber = (result: string) => /^-?\d/.test(result);

/** "earned 80, 2 days late, skipped with no excuse" */
function describe(policy: Policy, student: Student): string {
  return policy.fields
    .flatMap((field) => {
      const value = student[field.id];
      if (value === undefined) return [];
      if (field.kind === "status") return field.values.find((v) => v.id === value)?.label.toLowerCase() ?? [];
      if (typeof value !== "number") return [];
      if (field.id === "work_mark") return `work worth ${value}`;
      if (field.id === "days_late") return value === 0 ? "on time" : plural(value, "day") + " late";
      return `${field.label.toLowerCase()} ${value}${field.unit === "percent" ? "%" : ""}`;
    })
    .join(", ");
}

const got = (result: string, tense: "was" | "is") => {
  if (isNumber(result) || /^[A-F][+-]?$/.test(result)) return `${tense === "was" ? "got" : "gets"} ${result}`;
  if (/^not accepted$/i.test(result)) return `${tense === "was" ? "was" : "is"} not accepted`;
  if (/^the rules do not say$/i.test(result)) return tense === "was" ? "wasn't covered by the rules" : "isn't covered by the rules";
  return `${tense === "was" ? "got" : "gets"} "${result}"`;
};

/** One dot, as a person. */
export function meet(policy: Policy, dot: Affected): string {
  const who = describe(policy, dot.student);
  const start = who.charAt(0).toUpperCase() + who.slice(1);
  if (dot.effect === "same") return `${start}. ${dot.before === dot.after ? `Still ${dot.after}` : `Was ${dot.before}, now ${dot.after}`}. Nothing changes.`;
  return `${start}. Before, this ${got(dot.before, "was")}. Now it ${got(dot.after, "is")}.`;
}

/**
 * What the headline number means beyond marks: whose work is turned away or let
 * in, and who couldn't be compared. Each is only said when it is above zero.
 */
export function beyondMarks(pays: WhoPays): string[] {
  const all = (n: number, group: number) => (n === group ? "For all of them" : `For ${count(n)} of them`);
  return [
    pays.nowRefused > 0 ? `${all(pays.nowRefused, pays.lose)}, the work is no longer accepted at all.` : null,
    pays.nowAccepted > 0 ? `${all(pays.nowAccepted, pays.gain)}, work that was refused is now accepted.` : null,
    pays.notCompared > 0 ? `${plural(pays.notCompared, "student")} couldn't be compared, because the rules don't say what they get.` : null,
  ].filter((line) => line !== null);
}

/** Only the words a rewrite adds, when it keeps the old ones and carries on. */
export function newWords(edit: Edit): string {
  const kept = edit.old.trim().replace(/[.;,]$/, "");
  const added = edit.new.trim();
  if (!added.startsWith(kept)) return added;
  return added.slice(kept.length).replace(/^[\s.,;]+/, "") || added;
}

/**
 * For a student to send. It quotes, asks, and allows for being wrong. It never
 * says anyone made a mistake.
 */
export function questionForTeacher(finding: Finding): string {
  const pair = finding.sides.slice(0, 2);
  const quotes = [...new Set(pair.flatMap((side) => side.spans.map((span) => span.quote.trim())))];
  const results = pair.map((side) => `${side.label}: ${side.result}`);
  return [
    "Hello,",
    `I have a question about how one part of the grading rules works. ${quotes.length === 1 ? "The rules say:" : "These are the parts I mean:"}`,
    ...quotes.map((quote) => `"${quote}"`),
    `Here is the case I was thinking of. ${finding.situation}`,
    `This is how I read the result:\n${results.join("\n")}`,
    "Is that how it's meant to work? I may have misread it, so I wanted to ask.",
    "Thank you.",
  ].join("\n\n");
}
