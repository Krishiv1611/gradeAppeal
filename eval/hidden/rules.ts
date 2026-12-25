/**
 * Test B's 40 hidden formulas.
 *
 * Each rule sheet below is turned into two things that never see each other:
 *   policyOf(rule)  : the typed policy, which is the answer key;
 *   render.ts       : ordinary syllabus prose, which is all the app is given.
 *
 * What is planted is written by hand here and then confirmed by the second
 * engine's brute force (rules.test.ts), so the key is not a matter of opinion.
 */
import type { Cond, Expr, Field, FindingType, Policy, Reading, Student } from "../../lib/contract";

/** What a missed exam counts as. */
export type Treatment =
  | { as: "makeup"; minus: number } // sits a make-up, loses `minus` points on it
  | { as: "mark"; mark: number } // recorded as this mark
  | { as: "copy"; from: string; minus: number }; // takes another part's mark, less `minus`

export type Part = { id: string; name: string; weight: number };

export type Rule = {
  id: string;
  course: string;
  /** What is really wrong with it. Empty = a clean rule. */
  planted: FindingType[];
  parts: Part[];
  /** `perDay` points a day. After `then.days` days, a flat loss of `then.loses` instead, or the work is refused. */
  late?: { on: string; perDay: number; then?: { days: number; loses: number | "everything: not accepted" }; unclearPercent?: true };
  missed?: { on: string; notice: Treatment; silent: Treatment };
  /** Everyone gets `add` points, or only totals under `below`. Never above 100. */
  curve?: { add: number; below?: number };
  /** At or above this mark in one part, that part alone is the grade. */
  gate?: { part: string; atLeast: number };
  /** Extra points, and the text does not say on what: the part or the whole grade. */
  unclearBonus?: { points: number; part: string };
  round?: "half_up" | "up" | "down";
  pass?: number;
  /** A worked example. `usedInstead` = the teacher worked it out from this other version of the rule. */
  example?: { student: Student; usedInstead?: Partial<Rule> };
};

export const markId = (rule: Rule, part: string) => (rule.parts.length === 1 ? "work_mark" : `${part}_mark`);

const n = (value: number): Expr => ({ op: "const", value, assumed: true });
const ref = (id: string): Expr => ({ op: "ref", id });
const less = (x: Expr, by: number): Expr => (by ? { op: "max", xs: [n(0), { op: "sub", a: x, b: n(by) }] } : x);

type Choice = { percentOfMark?: boolean; bonusOnGrade?: boolean };

function formula(rule: Rule, choice: Choice): Expr {
  const raw = (id: string) => ref(markId(rule, id));
  const mark = (part: Part): Expr => {
    let x = raw(part.id);
    if (rule.missed?.on === part.id) {
      const sat = x;
      const treat = (t: Treatment): Expr =>
        t.as === "mark" ? n(t.mark) : t.as === "makeup" ? less(sat, t.minus) : less(raw(t.from), t.minus);
      x = {
        op: "if", when: { op: "is", field: "attendance", value: "silent" }, then: treat(rule.missed.silent),
        else: { op: "if", when: { op: "is", field: "attendance", value: "notice" }, then: treat(rule.missed.notice), else: sat },
      };
    }
    if (rule.late?.on === part.id) {
      const { perDay, then } = rule.late;
      const days = ref("days_late");
      let loss: Expr = { op: "mul", xs: [n(perDay), days] };
      if (choice.percentOfMark) loss = { op: "div", a: { op: "mul", xs: [loss, x] }, by: 100 };
      if (then && typeof then.loses === "number") loss = { op: "if", when: { op: "gt", a: days, b: n(then.days) }, then: n(then.loses), else: loss };
      x = { op: "max", xs: [n(0), { op: "sub", a: x, b: loss }] };
      if (then && typeof then.loses !== "number") x = { op: "if", when: { op: "gt", a: days, b: n(then.days) }, then: { op: "not_accepted" }, else: x };
    }
    if (rule.unclearBonus?.part === part.id && !choice.bonusOnGrade) x = bonus(rule, x);
    return x;
  };
  const marks = rule.parts.map(mark);
  let total: Expr = marks.length === 1 ? marks[0]
    : { op: "add", xs: marks.map((x, i): Expr => ({ op: "mul", xs: [n(rule.parts[i].weight / 100), x] })) };
  if (rule.unclearBonus && choice.bonusOnGrade) total = bonus(rule, total);
  if (rule.gate) {
    const i = rule.parts.findIndex((p) => p.id === rule.gate!.part);
    total = { op: "if", when: { op: "gte", a: marks[i], b: n(rule.gate.atLeast) }, then: marks[i], else: total };
  }
  if (rule.curve) {
    const { add, below } = rule.curve;
    const raised: Expr = { op: "min", xs: [n(100), { op: "add", xs: [total, n(add)] }] };
    total = below === undefined ? raised : { op: "if", when: { op: "lt", a: total, b: n(below) }, then: raised, else: total };
  }
  return rule.round ? { op: "round", x: total, mode: rule.round, places: 0 } : total;
}

const bonus = (rule: Rule, x: Expr): Expr => ({
  op: "if", when: { op: "is", field: "review", value: "went" },
  then: { op: "min", xs: [n(100), { op: "add", xs: [x, n(rule.unclearBonus!.points)] }] }, else: x,
});

function reading(rule: Rule, id: string, choice: Choice): Reading {
  const result = formula(rule, choice);
  const passed: Cond | undefined = rule.pass === undefined ? undefined : { op: "gte", a: result, b: n(rule.pass) };
  return { id, label: `Reading ${id}`, because: [], result, ...(passed ? { passed } : {}) };
}

/** The answer key. The worked example is left out: render.ts needs its span in the finished text. */
export function policyOf(rule: Rule): Policy {
  const fields: Field[] = rule.parts.map((p) => ({
    id: markId(rule, p.id), kind: "number", label: `Mark for the ${p.name}`, unit: "points", min: 0, max: 100, step: 1, better: "up",
  }));
  if (rule.late) fields.push({ id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: 7, step: 1, better: "down" });
  if (rule.missed) fields.push({ id: "attendance", kind: "status", label: "Attendance", values: [
    { id: "sat", label: "Sat it", conduct: 1 }, { id: "notice", label: "Missed it, told the teacher first", conduct: 1 },
    { id: "silent", label: "Missed it without a word", conduct: 2 }] });
  if (rule.unclearBonus) fields.push({ id: "review", kind: "status", label: "Review session", values: [
    { id: "went", label: "Went" }, { id: "did_not_go", label: "Did not go" }] });
  const readings = rule.late?.unclearPercent ? [reading(rule, "A", {}), reading(rule, "B", { percentOfMark: true })]
    : rule.unclearBonus ? [reading(rule, "A", {}), reading(rule, "B", { bonusOnGrade: true })]
      : [reading(rule, "A", {})];
  return { fields, readings, examples: [], notModelled: [] };
}

/* ------------------------------------ the 40 ------------------------------------ */

const P = (id: string, name: string, weight: number): Part => ({ id, name, weight });
const essay = [P("essay", "essay", 100)];
const project = [P("project", "project", 100)];
const hwFinal = (a: number) => [P("homework", "homework", a), P("final", "final exam", 100 - a)];
const midFinal = (a: number) => [P("midterm", "midterm", a), P("final", "final exam", 100 - a)];
const labExam = (a: number) => [P("lab", "lab report", a), P("exam", "written exam", 100 - a)];
const makeup = (minus = 0): Treatment => ({ as: "makeup", minus });
const mark = (m: number): Treatment => ({ as: "mark", mark: m });
const copy = (from: string, minus = 0): Treatment => ({ as: "copy", from, minus });

export const RULES: Rule[] = [
  // Being less responsible pays.
  { id: "conduct-1", course: "World History", planted: ["CONDUCT"], parts: midFinal(40), missed: { on: "midterm", notice: makeup(10), silent: copy("final") } },
  { id: "conduct-2", course: "Introductory Biology", planted: ["CONDUCT"], parts: midFinal(30), missed: { on: "midterm", notice: makeup(), silent: mark(50) }, round: "half_up" },
  { id: "conduct-3", course: "Statistics I", planted: ["CONDUCT"], parts: midFinal(50), missed: { on: "midterm", notice: mark(55), silent: mark(60) }, pass: 50 },
  { id: "conduct-4", course: "Chemistry with Lab", planted: ["CONDUCT"], parts: labExam(35), missed: { on: "lab", notice: makeup(20), silent: mark(65) } },
  { id: "conduct-5", course: "Spanish II", planted: ["CONDUCT"], parts: hwFinal(20), missed: { on: "homework", notice: makeup(15), silent: copy("final", 5) }, pass: 60 },
  { id: "conduct-6", course: "Civics", planted: ["CONDUCT"], parts: midFinal(25), missed: { on: "midterm", notice: copy("final", 20), silent: copy("final", 10) } },
  { id: "conduct-7", course: "Art History", planted: ["CONDUCT"], parts: [P("test", "unit test", 100)], missed: { on: "test", notice: makeup(10), silent: mark(40) }, pass: 40 },
  { id: "conduct-8", course: "Physics I", planted: ["CONDUCT"], parts: labExam(40), missed: { on: "exam", notice: makeup(), silent: copy("lab") }, round: "down" },
  // Doing better costs marks.
  { id: "drop-1", course: "English Composition", planted: ["DROP"], parts: essay, late: { on: "essay", perDay: 10, then: { days: 3, loses: 20 } } },
  { id: "drop-2", course: "Algebra II", planted: ["DROP"], parts: hwFinal(30), curve: { below: 60, add: 8 } },
  { id: "drop-3", course: "Economics", planted: ["DROP"], parts: hwFinal(40), gate: { part: "final", atLeast: 90 } },
  { id: "drop-4", course: "Computer Science Principles", planted: ["DROP"], parts: project, late: { on: "project", perDay: 15, then: { days: 2, loses: 25 } }, pass: 50 },
  { id: "drop-5", course: "Geography", planted: ["DROP"], parts: midFinal(45), curve: { below: 50, add: 10 }, pass: 55 },
  { id: "drop-6", course: "Psychology", planted: ["DROP"], parts: labExam(50), gate: { part: "exam", atLeast: 85 }, round: "half_up" },
  { id: "drop-7", course: "Music Theory", planted: ["DROP"], parts: hwFinal(25), late: { on: "homework", perDay: 12, then: { days: 4, loses: 30 } } },
  { id: "drop-8", course: "Health Science", planted: ["DROP"], parts: [P("test", "unit test", 100)], curve: { below: 70, add: 6 } },
  // The teacher's own example breaks the rule: worked out from another version of it.
  { id: "contradiction-1", course: "American Literature", planted: ["CONTRADICTION"], parts: essay, late: { on: "essay", perDay: 10 },
    example: { student: { work_mark: 85, days_late: 3 }, usedInstead: { late: { on: "essay", perDay: 5 } } } },
  { id: "contradiction-2", course: "Calculus", planted: ["CONTRADICTION"], parts: hwFinal(40),
    example: { student: { homework_mark: 90, final_mark: 70 }, usedInstead: { parts: hwFinal(50) } } },
  { id: "contradiction-3", course: "Earth Science", planted: ["CONTRADICTION"], parts: midFinal(30), missed: { on: "midterm", notice: makeup(10), silent: mark(0) },
    example: { student: { midterm_mark: 80, final_mark: 70, attendance: "notice" }, usedInstead: { missed: { on: "midterm", notice: makeup(), silent: mark(0) } } } },
  { id: "contradiction-4", course: "French I", planted: ["CONTRADICTION"], parts: project, late: { on: "project", perDay: 5, then: { days: 3, loses: 40 } },
    example: { student: { work_mark: 90, days_late: 5 }, usedInstead: { late: { on: "project", perDay: 5 } } } },
  { id: "contradiction-5", course: "Sociology", planted: ["CONTRADICTION"], parts: hwFinal(35), round: "down",
    example: { student: { homework_mark: 81, final_mark: 74 }, usedInstead: { round: "up" } } },
  { id: "contradiction-6", course: "Marine Biology", planted: ["CONTRADICTION"], parts: labExam(20), late: { on: "lab", perDay: 20 },
    example: { student: { lab_mark: 100, exam_mark: 75, days_late: 2 }, usedInstead: { late: undefined } } },
  { id: "contradiction-7", course: "Philosophy", planted: ["CONTRADICTION"], parts: midFinal(50), missed: { on: "midterm", notice: makeup(), silent: mark(0) },
    example: { student: { midterm_mark: 60, final_mark: 80, attendance: "silent" }, usedInstead: { missed: { on: "midterm", notice: makeup(), silent: mark(50) } } } },
  { id: "contradiction-8", course: "Business Studies", planted: ["CONTRADICTION"], parts: [P("test", "unit test", 100)], curve: { add: 5 },
    example: { student: { work_mark: 72 }, usedInstead: { curve: { add: 10 } } } },
  // The words honestly support two results.
  { id: "split-1", course: "Creative Writing", planted: ["SPLIT"], parts: essay, late: { on: "essay", perDay: 10, unclearPercent: true } },
  { id: "split-2", course: "Geometry", planted: ["SPLIT"], parts: hwFinal(30), unclearBonus: { points: 5, part: "final" } },
  { id: "split-3", course: "Environmental Science", planted: ["SPLIT"], parts: labExam(50), late: { on: "lab", perDay: 8, unclearPercent: true }, pass: 60 },
  { id: "split-4", course: "Government", planted: ["SPLIT"], parts: midFinal(40), unclearBonus: { points: 10, part: "midterm" } },
  // The same, but a worked example settles it.
  { id: "omission-1", course: "Journalism", planted: ["OMISSION"], parts: essay, late: { on: "essay", perDay: 10, unclearPercent: true },
    example: { student: { work_mark: 70, days_late: 2 } } },
  { id: "omission-2", course: "Anatomy", planted: ["OMISSION"], parts: midFinal(50), unclearBonus: { points: 6, part: "final" },
    example: { student: { midterm_mark: 70, final_mark: 80, review: "went" } } },
  // Nothing wrong. Some look unusual on purpose.
  { id: "clean-1", course: "European History", planted: [], parts: essay, late: { on: "essay", perDay: 10 } },
  { id: "clean-2", course: "Trigonometry", planted: [], parts: hwFinal(30), curve: { add: 5 }, pass: 60 },
  { id: "clean-3", course: "Botany", planted: [], parts: midFinal(40), missed: { on: "midterm", notice: makeup(), silent: mark(0) } },
  { id: "clean-4", course: "Drama", planted: [], parts: project, late: { on: "project", perDay: 10, then: { days: 3, loses: "everything: not accepted" } }, pass: 50 },
  { id: "clean-5", course: "Accounting", planted: [], parts: [P("quizzes", "quizzes", 20), P("midterm", "midterm", 30), P("final", "final exam", 50)], round: "half_up" },
  { id: "clean-6", course: "Astronomy", planted: [], parts: hwFinal(25), example: { student: { homework_mark: 80, final_mark: 64 } } },
  { id: "clean-7", course: "German I", planted: [], parts: essay, late: { on: "essay", perDay: 5 }, example: { student: { work_mark: 88, days_late: 4 } } },
  { id: "clean-8", course: "Nutrition", planted: [], parts: midFinal(50), missed: { on: "midterm", notice: makeup(5), silent: mark(0) },
    example: { student: { midterm_mark: 75, final_mark: 90, attendance: "notice" } } },
  { id: "clean-9", course: "Media Studies", planted: [], parts: labExam(40), late: { on: "lab", perDay: 10, then: { days: 5, loses: 60 } }, round: "up",
    example: { student: { lab_mark: 95, exam_mark: 82, days_late: 6 } } },
  { id: "clean-10", course: "World Religions", planted: [], parts: [P("test", "unit test", 100)], curve: { add: 4 }, pass: 45, example: { student: { work_mark: 43 } } },
];
