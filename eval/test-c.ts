/**
 * Test C: two engines, written separately, on the same random policies.
 *
 *   npx tsx eval/test-c.ts [--seed 20261225] [--policies 2000] [--students 60]
 *
 * Writes evidence/results/test-c.json. Exits 1 if anything disagreed.
 * The only file here that touches lib/engine, and only through its public functions.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { FindingSchema, MAX_FINDINGS, PolicySchema, type EngineApi, type Finding, type FindingType, type Outcome, type Policy, type Student } from "../lib/contract";
import * as firstEngine from "../lib/engine";
import { whoPaysStudents } from "../lib/engine/who-pays";
import { bruteForce, checkFinding, checkStep, countStudents, printAnswer, printedMatches, type Exists } from "./second-engine/checker";
import { ALTERNATIVES, compilePolicy, DEFAULT, type Answer, type Convention } from "./second-engine/machine";
import { makePolicy, nudge, rng, studentsFor } from "./second-engine/generate";
import { COUNTS, effectOf, policyAnswer, recount } from "./second-engine/recount";
import { compare, fromNumber } from "./second-engine/rational";

const engine: Pick<EngineApi, "evaluateReading" | "searchPolicy" | "whoPays"> = firstEngine;
const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  const n = i < 0 ? fallback : Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a whole number above 0`);
  return n;
};
const SEED = arg("seed", 20261225);
const POLICIES = arg("policies", 2000);
const STUDENTS = arg("students", 60);
const BRUTE_LIMIT = 4000;
const FULL_RUN = POLICIES >= 2000 && STUDENTS >= 60;
/** A smaller run is never the published result: /how reads test-c.json only. */
const OUT = FULL_RUN ? "evidence/results/test-c.json" : "evidence/results/test-c.partial.json";

const printFirst = (o: Outcome) => o.kind === "undecided" ? `undecided (${o.why})` : o.kind === "not_accepted" ? "not accepted"
  : `${o.value.n}${o.value.d === 1n ? "" : `/${o.value.d}`}${o.passed === undefined ? "" : o.passed ? " pass" : " fail"}`;

const same = (o: Outcome, a: Answer) => o.kind !== "value" || a.kind !== "value"
  ? o.kind === a.kind
  : compare({ p: o.value.n, q: o.value.d }, a.value) === 0 && o.passed === a.passed;

/** Outcome.value must be in lowest terms with d > 0, and text must be the same number. */
function malformed(o: Outcome): string | null {
  if (o.kind !== "value") return null;
  let [a, b] = [o.value.n < 0n ? -o.value.n : o.value.n, o.value.d];
  if (b <= 0n) return "denominator is not above zero";
  while (b) [a, b] = [b, a % b];
  if (a !== 1n) return "fraction is not in lowest terms";
  if (/^-?\d+(\.\d+)?$/.test(o.text)) {
    const shown = fromNumber(Number(o.text));
    const p = shown.p * o.value.d - o.value.n * shown.q;
    const places = (o.text.split(".")[1] ?? "").length;
    // Exact when it can be; otherwise within one unit of the last place shown.
    if (p !== 0n && (p < 0n ? -p : p) * 10n ** BigInt(places) >= shown.q * o.value.d) return `text "${o.text}" is not the value`;
  }
  return null;
}

type Kind = "answer" | "unwritten_rule" | "crash" | "malformed_outcome";
type Disagreement = {
  kind: Kind; policyIndex: number; reading: string; student: Student; first: string; second: string;
  /** Set when the second engine agrees once one unwritten convention is changed. */
  agreesIf?: Partial<Convention>;
};
type FindingProblem = { policyIndex: number; finding: unknown; why: string; confirmedIf?: Partial<Convention> };
type BadStep = { policyIndex: number; type: FindingType; line: string; steps: string[] };
type Missed = { policyIndex: number; type: FindingType; exhaustive: boolean; tried: number;
  /** The search already returned three findings, the most it may return. */
  listFull: boolean; found: string[]; witness: Exists[FindingType] };

const changedOnly = (c: Convention) =>
  Object.fromEntries(Object.entries(c).filter(([k, v]) => DEFAULT[k as keyof Convention] !== v)) as Partial<Convention>;

const started = Date.now();
const random = rng(SEED);
console.log(`Test C. Seed ${SEED}, ${POLICIES} policies, ${STUDENTS} students each.`);

const disagreements: Disagreement[] = [];
const badFindings: FindingProblem[] = [];
const missed: Missed[] = [];
const badSteps: BadStep[] = [];
const badWhoPays: { policyIndex: number; readings: number; why: string[]; after: Policy }[] = [];
const pays = { pairs: 0, pairsWithSeveralReadings: 0, students: 0, changed: 0, gain: 0, lose: 0, nowRefused: 0, nowAccepted: 0, notCompared: 0 };

/** The same policy with one number or boundary changed in each reading, as a rewrite would. */
function checkWhoPays(before: Policy, i: number): void {
  const r = rng(SEED + 7919 * (i + 1));
  const after: Policy = { ...before, readings: before.readings.map((x) => ({ ...x, result: nudge(r, x.result).expr })) };
  // The default number of students on every tenth policy, fewer elsewhere to save time.
  const options = { seed: SEED + i, ...(i % 10 ? { students: 200 } : {}) };
  const why: string[] = [];
  const fail = (): void => { if (why.length) badWhoPays.push({ policyIndex: i, readings: before.readings.length, why, after }); };
  let first: ReturnType<EngineApi["whoPays"]>;
  let students: Student[];
  try { first = engine.whoPays(before, after, options); students = whoPaysStudents(before, options); } catch (e) {
    why.push(`threw: ${(e as Error).message}`);
    return fail();
  }
  const second = recount(before, after, students);
  pays.pairs++;
  if (before.readings.length > 1) pays.pairsWithSeveralReadings++;
  for (const k of COUNTS) {
    pays[k] += second[k];
    if (first[k] !== second[k]) why.push(`${k}: ${first[k]}, second engine ${second[k]}`);
  }
  for (const k of ["largestGain", "largestLoss"] as const) {
    const q = second[k];
    if ((first[k] === null) !== (q === null) || (q && !printedMatches(first[k]!, { kind: "value", value: q }))) {
      why.push(`${k}: ${first[k]}, second engine ${q ? printAnswer({ kind: "value", value: q }) : null}`);
    }
  }
  if (first.changed !== first.gain + first.lose) why.push("changed is not gain plus lose");
  // Every student it names must be one of the counted students, with the right effect.
  const known = new Set(students.map((s) => JSON.stringify(s)));
  const [f, g] = [policyAnswer(before), policyAnswer(after)];
  const named = [...first.dots, ...(first.simplestGain ? [first.simplestGain] : []), ...(first.simplestLoss ? [first.simplestLoss] : [])];
  for (const a of named) {
    if (!known.has(JSON.stringify(a.student))) why.push(`names a student who was not counted: ${JSON.stringify(a.student)}`);
    const effect = effectOf(f(a.student), g(a.student));
    if (effect !== a.effect) why.push(`says ${a.effect} for ${JSON.stringify(a.student)} (${a.before} to ${a.after}), second engine ${effect} (${printAnswer(f(a.student))} to ${printAnswer(g(a.student))})`);
  }
  if ((first.simplestGain !== undefined) !== first.gain > 0) why.push("simplestGain is there without a gain, or missing with one");
  if ((first.simplestLoss !== undefined) !== first.lose > 0) why.push("simplestLoss is there without a loss, or missing with one");
  if (first.dots.length !== Math.round(students.length / 20)) why.push(`${first.dots.length} dots for ${students.length} students`);
  fail();
}
const steps = { lines: 0, sumsChecked: 0, shortenedInput: 0 };
const falseExhaustive: { policyIndex: number; tried: number; possible: number }[] = [];
/** Policies named in the details below, by policyIndex. */
const involved: Record<number, Policy> = {};
const count = { evaluations: 0, bothValue: 0, bothRefused: 0, bothUndecided: 0, withPassFail: 0, belowZero: 0 };
const findings: Record<string, number> = {};
const styles: Record<string, number> = {};
const brute = { policies: 0, students: 0, clean: 0, problemsExisting: 0, problemsReported: 0 };
let searched = 0;
let searchSaidExhaustive = 0;

for (let i = 0; i < POLICIES; i++) {
  const { policy, style } = makePolicy(random, i);
  PolicySchema.parse(policy);
  styles[style] = (styles[style] ?? 0) + 1;
  const second = compilePolicy(policy);

  for (const student of studentsFor(random, policy, STUDENTS)) {
    policy.readings.forEach((reading, k) => {
      count.evaluations++;
      const b = second[k](student);
      let a: Outcome;
      try { a = engine.evaluateReading(policy, reading, student); } catch (e) {
        disagreements.push({ kind: "crash", policyIndex: i, reading: reading.id, student, first: `threw: ${(e as Error).message}`, second: printAnswer(b) });
        return;
      }
      const bad = malformed(a);
      if (bad) disagreements.push({ kind: "malformed_outcome", policyIndex: i, reading: reading.id, student, first: `${printFirst(a)}: ${bad}`, second: printAnswer(b) });
      if (same(a, b)) {
        if (b.kind === "undecided") count.bothUndecided++;
        else if (b.kind === "not_accepted") count.bothRefused++;
        else {
          count.bothValue++;
          if (b.passed !== undefined) count.withPassFail++;
          if (b.value.p < 0n) count.belowZero++;
        }
        return;
      }
      const how = ALTERNATIVES.find((c) => same(a, second[k](student, c)));
      disagreements.push({
        kind: how ? "unwritten_rule" : "answer", policyIndex: i, reading: reading.id, student,
        first: printFirst(a), second: printAnswer(b), ...(how ? { agreesIf: changedOnly(how) } : {}),
      });
    });
  }

  checkWhoPays(policy, i);

  let result;
  try { result = engine.searchPolicy(policy, { seed: SEED + i }); } catch (e) {
    badFindings.push({ policyIndex: i, finding: null, why: `searchPolicy threw: ${(e as Error).message}` });
    involved[i] = policy;
    continue;
  }
  searched++;
  if (result.exhaustive) searchSaidExhaustive++;
  for (const f of result.findings as Finding[]) {
    findings[f.type] = (findings[f.type] ?? 0) + 1;
    const shape = FindingSchema.safeParse(f);
    const verdict = shape.success ? checkFinding(policy, f) : { ok: false as const, why: `not a valid Finding: ${shape.error.message}` };
    if (!verdict.ok) badFindings.push({ policyIndex: i, finding: f, why: verdict.why, ...("okIf" in verdict && verdict.okIf ? { confirmedIf: changedOnly(verdict.okIf) } : {}) });
    for (const side of shape.success ? f.sides : []) for (const line of side.steps) {
      steps.lines++;
      const said = checkStep(line);
      if (said !== "not_a_sum") steps.sumsChecked++;
      if (said === "shortened_input") steps.shortenedInput++;
      if (said === "wrong") badSteps.push({ policyIndex: i, type: f.type, line, steps: side.steps });
    }
  }

  // Small enough to try everyone: which kinds of problem really exist?
  const possible = countStudents(policy);
  if (result.exhaustive && result.tried < possible) falseExhaustive.push({ policyIndex: i, tried: result.tried, possible });
  if (possible <= BRUTE_LIMIT) {
    brute.policies++;
    brute.students += possible;
    const exists = bruteForce(policy);
    const types = Object.keys(exists) as FindingType[];
    if (!types.length) brute.clean++;
    brute.problemsExisting += types.length;
    const reported = new Set(result.findings.map((f) => f.type));
    for (const type of types) {
      if (reported.has(type)) brute.problemsReported++;
      else missed.push({ policyIndex: i, type, exhaustive: result.exhaustive, tried: result.tried, listFull: result.findings.length >= MAX_FINDINGS, found: [...reported], witness: exists[type] });
    }
  }
  if ([disagreements, badFindings, missed, falseExhaustive, badSteps, badWhoPays].some((xs) => xs.at(-1)?.policyIndex === i)) involved[i] = policy;
  if ((i + 1) % 200 === 0) console.log(`  ${i + 1} policies, ${disagreements.length} disagreements, ${badFindings.length} bad findings, ${missed.length} missed`);
}

const by = <T>(xs: T[], key: (x: T) => string) => xs.reduce<Record<string, number>>((m, x) => ({ ...m, [key(x)]: (m[key(x)] ?? 0) + 1 }), {});
const report = {
  test: "C",
  what: "Two engines, written separately from the same contract, on random policies.",
  command: `npx tsx eval/test-c.ts --seed ${SEED} --policies ${POLICIES} --students ${STUDENTS}`,
  seed: SEED,
  at: new Date().toISOString(),
  seconds: Math.round((Date.now() - started) / 1000),
  policies: POLICIES,
  styles,
  evaluations: count.evaluations,
  agreed: count.bothValue + count.bothRefused + count.bothUndecided,
  agreedOn: count,
  disagreements: { total: disagreements.length, byKind: by(disagreements, (d) => d.kind), byConvention: by(disagreements.filter((d) => d.agreesIf), (d) => JSON.stringify(d.agreesIf)) },
  search: {
    policiesSearched: searched, saidExhaustive: searchSaidExhaustive, saidExhaustiveButWasNot: falseExhaustive.length,
    findings, findingsTotal: Object.values(findings).reduce((a, b) => a + b, 0),
    findingsNotConfirmed: badFindings.length,
    notConfirmedByConvention: by(badFindings, (b) => (b.confirmedIf ? JSON.stringify(b.confirmedIf) : "none")),
    printedSteps: { ...steps, wrong: badSteps.length },
  },
  whoPays: { note: "Each policy against a copy with one number or boundary changed. Both engines count the same students.", ...pays, wrong: badWhoPays.length },
  everyStudentTried: { note: `Policies with at most ${BRUTE_LIMIT} possible students, all tried by the second engine. A problem kind counts once per policy.`, ...brute, missed: missed.length, missedBecauseListWasFull: missed.filter((m) => m.listFull).length, missedWithRoom: missed.filter((m) => !m.listFull).length },
  secondEngineConventions: DEFAULT,
  details: { disagreements, findingsNotConfirmed: badFindings, wrongSteps: badSteps, wrongWhoPays: badWhoPays, falseExhaustive, missed, policies: involved },
};
mkdirSync("evidence/results", { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
const { details: _details, ...summary } = report;
console.log(JSON.stringify(summary, null, 2));
console.log(`Written to ${OUT}`);
process.exitCode = disagreements.length || badFindings.length || badSteps.length || badWhoPays.length || falseExhaustive.length ? 1 : 0;
