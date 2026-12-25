/**
 * The numbers the prepared samples show, worked out again by the second engine.
 *
 *   npx tsx eval/samples.ts
 *
 * Writes evidence/results/samples.json. Exits 1 if anything disagreed. No AI, no key.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SampleSchema, type Outcome, type Policy, type Sample, type Student } from "../lib/contract";
import { evaluateReading, whoPays } from "../lib/engine";
import { whoPaysStudents } from "../lib/engine/who-pays";
import { bruteForce, countStudents, everyStudent, order, printAnswer, printedMatches } from "./second-engine/checker";
import { compilePolicy, type Answer } from "./second-engine/machine";
import { COUNTS, effectOf, policyAnswer, recount } from "./second-engine/recount";
import { compare } from "./second-engine/rational";

const problems: string[] = [];
const expect = (ok: boolean, what: string) => { if (!ok) problems.push(what); };
const read = (id: Sample["id"]) => SampleSchema.parse(JSON.parse(readFileSync(`evidence/samples/${id}.json`, "utf8")));

const same = (o: Outcome, a: Answer) => o.kind !== "value" || a.kind !== "value"
  ? o.kind === a.kind
  : compare({ p: o.value.n, q: o.value.d }, a.value) === 0 && o.passed === a.passed;

/** Every reading, both engines, on each student. */
function both(policy: Policy, students: Iterable<Student>) {
  const second = compilePolicy(policy);
  const n = { students: 0, evaluations: 0, agreed: 0 };
  for (const s of students) {
    n.students++;
    policy.readings.forEach((r, k) => {
      n.evaluations++;
      if (same(evaluateReading(policy, r, s), second[k](s))) n.agreed++;
    });
  }
  return n;
}

/** A printed result, against the second engine's answer for the same student. */
function printed(policy: Policy, reading: number, student: Student, shown: string) {
  const answer = compilePolicy(policy)[reading](student);
  expect(printedMatches(shown.replace(/^at most\s+/i, ""), answer), `shows "${shown}" for ${JSON.stringify(student)}, second engine ${printAnswer(answer)}`);
  return { student, shown, secondEngine: printAnswer(answer) };
}

/* ------------------------------ handbook ------------------------------ */

const handbook = read("handbook");
const rules = handbook.policy!;
const every = both(rules, everyStudent(rules));
expect(every.students === 3333 && every.agreed === every.evaluations, `handbook: ${every.agreed} of ${every.evaluations} agree on ${every.students} students`);

const home = handbook.findings.find((f) => f.type === "CONDUCT")!;
expect(home.sides.length === 3, "the home page finding does not have three sides");
const twoDaysLate = home.sides.map((side) => printed(rules, 0, side.student!, side.result));
// The home page works out "one day later" with the app's engine, so that is what is shown.
const threeDaysLate = home.sides.map((side) => {
  const student = { ...side.student!, days_late: Number(side.student!.days_late) + 1 };
  const o = evaluateReading(rules, rules.readings[0], student);
  return printed(rules, 0, student, o.kind === "value" || o.kind === "not_accepted" ? o.text : "undecided");
});

/** Students who skipped and beat the identical student who came to class: all 101 marks, 11 days. */
function skippedBeatsCame(policy: Policy) {
  const answer = policyAnswer(policy);
  let n = 0;
  for (const s of everyStudent(policy)) {
    if (s.status === "unexcused" && order(answer(s), answer({ ...s, status: "came_to_class" })) === 1) n++;
  }
  return n;
}

/** What the screen is expected to say for each fix. */
const EXPECTED = {
  lower: { lose: 479, nowRefused: 460 },
  raise: { gain: 502, lose: 0, nowAccepted: 467 },
};

const before = skippedBeatsCame(rules);
const students = whoPaysStudents(rules);
const fixes = Object.entries(handbook.repairs).map(([key, events]) => {
  const fix = key.split(":").at(-1) as keyof typeof EXPECTED;
  const event = events.find((e) => e.type === "fixed")!;
  const after = event.policyAfter!;
  const app = whoPays(rules, after);
  const second = recount(rules, after, students);
  for (const k of COUNTS) expect(app[k] === second[k], `${fix} ${k}: app ${app[k]}, second engine ${second[k]}`);
  for (const k of ["largestGain", "largestLoss"] as const) {
    const q = second[k];
    expect(q ? app[k] !== null && printedMatches(app[k], { kind: "value", value: q }) : app[k] === null, `${fix} ${k}: app ${app[k]}, second engine ${q && printAnswer({ kind: "value", value: q })}`);
  }
  // The example students on screen.
  const [f, g] = [policyAnswer(rules), policyAnswer(after)];
  const examples = [...app.dots, app.simplestGain, app.simplestLoss].filter((a) => a !== undefined);
  for (const a of examples) {
    const [was, is] = [f(a.student), g(a.student)];
    expect(effectOf(was, is) === a.effect && printedMatches(a.before, was) && printedMatches(a.after, is), `${fix}: says ${a.before} to ${a.after} for ${JSON.stringify(a.student)}, second engine ${printAnswer(was)} to ${printAnswer(is)}`);
  }
  for (const [k, v] of Object.entries(EXPECTED[fix])) expect(second[k as "gain"] === v, `${fix} ${k}: expected ${v} on screen, got ${second[k as "gain"]}`);
  const sides = event.sides.map((side) => printed(after, 0, side.student!, side.result));
  const stillBeats = skippedBeatsCame(after);
  expect(stillBeats === 0, `${fix}: ${stillBeats} students who skipped still beat one who came`);
  return {
    fix,
    ...Object.fromEntries(COUNTS.map((k) => [k, second[k]])),
    appSays: Object.fromEntries(COUNTS.map((k) => [k, app[k]])),
    largestGain: app.largestGain,
    largestLoss: app.largestLoss,
    exampleStudentsChecked: examples.length,
    sides,
    skippedBeatsCame: { before, after: stillBeats },
  };
});
expect(fixes.length === 2, `${fixes.length} prepared fixes, expected 2`);

/* ------------------------------ UK and clean ------------------------------ */

const uk = read("uk-policy");
const ukSides = uk.findings[0].sides.map((side, k) => {
  const reading = uk.policy!.readings[k];
  const o = evaluateReading(uk.policy!, reading, side.student!);
  expect(o.kind === "value" && o.text === side.result, `uk ${reading.id}: sample shows ${side.result}, app engine disagrees`);
  return { reading: reading.label, ...printed(uk.policy!, k, side.student!, side.result) };
});
expect(ukSides.map((s) => s.shown).join() === "47,53.6", `uk shows ${ukSides.map((s) => s.shown).join()}, expected 47,53.6`);

const clean = read("clean");
const cleanEvery = both(clean.policy!, everyStudent(clean.policy!));
const found = Object.keys(bruteForce(clean.policy!));
expect(countStudents(clean.policy!) === 1111 && cleanEvery.agreed === cleanEvery.evaluations, `clean: ${cleanEvery.agreed} of ${cleanEvery.evaluations} agree`);
expect(found.length === 0 && clean.findings.length === 0, `clean: ${found.join()} found`);

const report = {
  what: "The numbers the prepared samples show, worked out again by the second engine.",
  command: "npx tsx eval/samples.ts",
  at: new Date().toISOString(),
  handbook: { everyStudent: every, homePage: { twoDaysLate, threeDaysLate }, fixes },
  ukPolicy: ukSides,
  clean: { ...cleanEvery, problemsFound: found.length },
  notCovered: { "own-example": "It uses letter grades and has no typed policy, so there is nothing for code to work out again." },
  disagreements: problems,
};
mkdirSync("evidence/results", { recursive: true });
writeFileSync("evidence/results/samples.json", JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
process.exitCode = problems.length ? 1 : 0;
