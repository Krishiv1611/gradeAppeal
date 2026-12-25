/**
 * Turns a hidden rule into ordinary syllabus prose. Same rule in, same words out.
 *
 * THIS PROSE IS WRITTEN BY TEMPLATES, NOT BY AN AI. The earlier measurement quoted in
 * the plan used syllabuses written by a different AI, with scripts that are not in this
 * repo. Template prose is more regular, so a score here is not a repeat of that one
 * and the two must not be added together or presented as the same test.
 */
import type { Policy, Span, Student } from "../../lib/contract";
import { compileReading } from "../second-engine/machine";
import { lowest } from "../second-engine/rational";
import { markId, policyOf, type Rule, type Treatment } from "./rules";

export type HiddenCase = {
  rule: Rule;
  /** The answer key, with the worked example's position filled in. */
  policy: Policy;
  text: string;
  /** What the text's own example states, and what the rule really gives. */
  example?: { stated: string; ruleGives: string[] };
};

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const decimal = (rule: Rule, reading: number, s: Student): string => {
  const a = compileReading(policyOf(rule).readings[reading])(s);
  if (a.kind !== "value") throw new Error(`${rule.id}: the example has no answer`);
  const v = lowest(a.value);
  return String(Number(v.p) / Number(v.q));
};

const plural = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export function render(rule: Rule): HiddenCase {
  const seed = hash(rule.id);
  let turn = 0;
  /** A different wording each time, fixed by the rule's id. */
  const say = (...options: string[]) => options[(seed >>> (turn++ % 5) * 3) % options.length];
  const name = (id: string) => rule.parts.find((p) => p.id === id)!.name;
  const only = rule.parts.length === 1;
  const whole = only ? `${rule.parts[0].name} mark` : "course grade";

  const paragraphs: string[] = [];
  paragraphs.push(`${rule.course}: course information`);
  paragraphs.push(say(
    "Welcome. This page sets out how your grade is worked out. Please read it before the first class and ask if anything is unclear.",
    "Bring your textbook and a notebook to every class. The rules below explain how you are graded.",
    "Office hours are on Tuesdays after school. The grading rules for this course are given below.",
  ));

  const scale = say("Every piece of work is marked out of 100.", "All marks in this course are on a scale from 0 to 100.", "Marks run from 0 to 100.");
  paragraphs.push(`Grading. ${scale} ` + (only
    ? say(`Your grade for this unit is your mark on the ${rule.parts[0].name}.`, `This unit is graded on the ${rule.parts[0].name} alone.`)
    : say(
      `Your course grade is made up of ${list(rule.parts.map((p) => `the ${p.name} (${p.weight}%)`))}.`,
      `${list(rule.parts.map((p, i) => `${i ? "the" : "The"} ${p.name} counts for ${p.weight}%`))} of the course grade.`,
      `We weight your work as follows: ${list(rule.parts.map((p) => `${p.name} ${p.weight}%`))}.`,
    )));

  if (rule.late) {
    const { on, perDay, then, unclearPercent } = rule.late;
    const it = name(on);
    let s = unclearPercent
      ? say(`Late work: ${perDay}% is taken off the ${it} for each day it is late.`, `The ${it} loses ${perDay}% per day late.`)
      : say(`Late work: the ${it} loses ${plural(perDay, "point")} for each day it is late.`,
        `If you hand in the ${it} late, ${plural(perDay, "point")} are deducted from its mark per day.`,
        `For every day the ${it} is late, take ${plural(perDay, "point")} off its mark.`);
    if (then && typeof then.loses !== "number") s += ` Work that is more than ${plural(then.days, "day")} late is not accepted.`;
    else if (then) s += " " + say(
      `Once it is more than ${plural(then.days, "day")} late, the deduction is a flat ${then.loses} points instead, however late it is.`,
      `Work that is more than ${plural(then.days, "day")} late loses ${then.loses} points in total rather than the daily deduction.`);
    paragraphs.push(`${s} ${say("A mark cannot go below 0.", "No mark goes below zero.")}`);
  }

  if (rule.missed) {
    const it = name(rule.missed.on);
    const does = (t: Treatment) =>
      t.as === "mark" ? say(`receives a mark of ${t.mark} for it`, `has ${t.mark} recorded as the mark for it`)
        : t.as === "copy" ? `is given their ${name(t.from)} mark for it${t.minus ? `, less ${t.minus} points` : ""}`
          : t.minus ? `may take a make-up, and ${t.minus} points are taken off the make-up mark (never below 0)` : "may take a make-up, which is marked in the usual way with no penalty";
    paragraphs.push(say("Absence. ", "Missed work. ", "") + say(
      `A student who misses the ${it} and tells the teacher beforehand ${does(rule.missed.notice)}. A student who misses it without telling anyone ${does(rule.missed.silent)}.`,
      `If a student lets the teacher know in advance that they will miss the ${it}, the student ${does(rule.missed.notice)}. If a student misses it and gave no notice, the student ${does(rule.missed.silent)}.`));
  }

  if (rule.unclearBonus) {
    paragraphs.push(say(
      `Students who come to the review session receive ${rule.unclearBonus.points} extra points, up to a maximum of 100. The session covers the ${name(rule.unclearBonus.part)}.`,
      `There is a review session before the ${name(rule.unclearBonus.part)}. Coming to it earns you ${rule.unclearBonus.points} bonus points (100 is the maximum).`));
  }
  if (rule.gate) {
    paragraphs.push(say(
      `If you score ${rule.gate.atLeast} or more on the ${name(rule.gate.part)}, your ${name(rule.gate.part)} mark is your course grade and nothing else is counted.`,
      `A student with at least ${rule.gate.atLeast} on the ${name(rule.gate.part)} receives that mark as the course grade, and the other work is ignored.`));
  }
  if (rule.curve) {
    const { add, below } = rule.curve;
    paragraphs.push(below === undefined
      ? say(`At the end, ${add} points are added to everyone's ${whole}, up to a maximum of 100.`, `Every student's ${whole} is raised by ${add} points at the end. It cannot go above 100.`)
      : say(`At the end, any ${whole} below ${below} is raised by ${add} points. A ${whole} of ${below} or more is left as it is.`,
        `Students whose ${whole} comes out under ${below} have ${add} points added to it. Nobody else's is changed.`));
  }
  if (rule.round) {
    paragraphs.push({
      half_up: say(`The final ${whole} is rounded to the nearest whole number, and a half is rounded up.`, `We round the ${whole} to the nearest whole number (.5 goes up).`),
      up: `The final ${whole} is always rounded up to the next whole number.`,
      down: `The final ${whole} is always rounded down to a whole number.`,
    }[rule.round]);
  }
  if (rule.pass !== undefined) {
    paragraphs.push(say(`You need a ${whole} of at least ${rule.pass} to pass.`, `The pass mark is ${rule.pass}: a ${whole} of ${rule.pass} or more is a pass.`));
  }

  const policy = policyOf(rule);
  let example: HiddenCase["example"];
  let sentence = "";
  if (rule.example) {
    const s = rule.example.student;
    const from = { ...rule, ...rule.example.usedInstead };
    const stated = decimal(from, 0, s);
    example = { stated, ruleGives: policy.readings.map((_, i) => decimal(rule, i, s)) };
    const marks = list(rule.parts.map((p) => {
      const missedIt = rule.missed?.on === p.id && s.attendance !== "sat";
      return missedIt ? "" : `${s[markId(rule, p.id)]} on the ${p.name}`;
    }).filter(Boolean));
    const extras: string[] = [];
    if (rule.missed && s.attendance === "notice") extras.push(`told the teacher beforehand about missing the ${name(rule.missed.on)} and scored ${s[markId(rule, rule.missed.on)]} on the make-up`);
    if (rule.missed && s.attendance === "silent") extras.push(`missed the ${name(rule.missed.on)} without telling anyone`);
    if (rule.late) extras.push(`handed in the ${name(rule.late.on)} ${plural(s.days_late as number, "day")} late`);
    if (rule.unclearBonus) extras.push(s.review === "went" ? "came to the review session" : "did not come to the review session");
    const who = `a student who ${list([`scored ${marks}`, ...extras])}`;
    sentence = say(`For example, ${who} receives a ${whole} of ${stated}.`, `Example: ${who} ends with a ${whole} of ${stated}.`);
    paragraphs.push(sentence);
  }
  paragraphs.push(say(
    "Phones stay in your bag during class. Please be kind to each other.",
    "Copying someone else's work is not allowed and will be reported to the school office.",
    "Extra help is available in the library at lunchtime.",
  ));

  const text = paragraphs.join("\n\n");
  if (rule.example && example) {
    const start = text.indexOf(sentence);
    const span: Span = { quote: sentence, start, end: start + sentence.length };
    policy.examples.push({ span, student: rule.example.student, expected: example.stated });
  }
  return { rule, policy, text, ...(example ? { example } : {}) };
}
