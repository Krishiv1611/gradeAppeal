/**
 * Test C: two engines, written separately, on the same random policies.
 *
 *   npx tsx eval/test-c.ts [--seed 20261225] [--policies 2000] [--students 60]
 *
 * Writes evidence/results/test-c.json, or the file named by --out. Exits 1 if anything disagreed.
 *
 *   npx tsx eval/test-c.ts --sum a.json b.json ...
 *
 * Adds up runs with other seeds into evidence/results/test-c-repeat.json.
 * The only file here that touches lib/engine, and only through its public functions.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { FindingSchema, MAX_FINDINGS, PolicySchema, type EngineApi, type Expr, type Finding, type FindingType, type Outcome, type Policy, type Student, type WhoPays } from "../lib/contract";
import * as firstEngine from "../lib/engine";
import { whoPaysStudents } from "../lib/engine/who-pays";
import { bruteForce, checkFinding, checkStep, countStudents, everyStudent, printAnswer, printedMatches, survivors, valuesOf, type Exists } from "./second-engine/checker";
import { ALTERNATIVES, compilePolicy, DEFAULT, gapsMet, type Answer, type Convention } from "./second-engine/machine";
import { makePolicy, nudge, rng, studentsFor } from "./second-engine/generate";
import { COUNTS, effectOf, policyAnswer, recount } from "./second-engine/recount";
import { compare, fromNumber } from "./second-engine/rational";

const sumAt = process.argv.indexOf("--sum");
if (sumAt >= 0) {
  const files = process.argv.slice(sumAt + 1);
  if (!files.length) throw new Error("--sum needs the result files of the runs to add up");
  const runs = files.map((f) => JSON.parse(readFileSync(f, "utf8")));
  if (new Set(runs.map((r) => r.seed)).size !== runs.length) throw new Error("--sum: the same seed twice");
  const line = (r: (typeof runs)[number]) => ({
    seed: r.seed as number, policies: r.policies as number, evaluations: r.evaluations as number, agreed: r.agreed as number,
    disagreements: r.disagreements.total as number,
    findingsReported: r.search.findingsTotal as number, findingsNotConfirmed: r.search.findingsNotConfirmed as number,
    printedSumsChecked: r.search.printedSteps.sumsChecked as number, printedSumsWrong: r.search.printedSteps.wrong as number,
    saidExhaustiveButWasNot: r.search.saidExhaustiveButWasNot as number, gapListsWrong: r.gapLists.wrong as number,
    whoPaysStudents: r.whoPays.students as number, whoPaysWrong: r.whoPays.wrong as number,
    smallPoliciesEveryStudentTried: r.everyStudentTried.policies as number,
    problemsExisting: r.everyStudentTried.problemsExisting as number, problemsReported: r.everyStudentTried.problemsReported as number,
    missed: r.everyStudentTried.missed as number, missedBecauseListWasFull: r.everyStudentTried.missedBecauseListWasFull as number,
  });
  const perSeed = runs.map(line);
  const totals = perSeed.slice(1).reduce((t, x) => {
    for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += x[k];
    return t;
  }, { ...perSeed[0] });
  const { seed: _seed, ...total } = totals;
  const firstFew = runs.flatMap((r) => ["disagreements", "findingsNotConfirmed", "wrongSteps", "wrongWhoPays", "wrongGaps", "falseExhaustive"]
    .flatMap((kind) => r.details[kind].slice(0, 3).map((found: unknown) => ({ seed: r.seed as number, kind, found })))).slice(0, 10);
  mkdirSync("evidence/results", { recursive: true });
  writeFileSync("evidence/results/test-c-repeat.json", JSON.stringify({
    test: "C, repeated",
    what: "Test C run again with other seeds, chosen before the runs, and added up.",
    commands: runs.map((r) => r.command as string),
    seeds: perSeed.map((x) => x.seed),
    at: new Date().toISOString(),
    ...total,
    perSeed,
    firstFew,
  }, null, 1) + "\n");
  console.log(JSON.stringify({ ...total, perSeed, firstFew }, null, 1));
  const wrong = total.disagreements + total.findingsNotConfirmed + total.printedSumsWrong + total.whoPaysWrong + total.gapListsWrong + total.saidExhaustiveButWasNot;
  process.exit(wrong ? 1 : 0);
}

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
const outAt = process.argv.indexOf("--out");
const outFile = outAt < 0 ? undefined : process.argv[outAt + 1];
if (outAt >= 0 && !outFile) throw new Error("--out needs a file");
const OUT = outFile ?? (FULL_RUN ? "evidence/results/test-c.json" : "evidence/results/test-c.partial.json");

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
const badGaps: { policyIndex: number; notListed: string[]; notReached: string[] }[] = [];
let gapChecks = 0;
const badWhoPays: { policyIndex: number; readings: number; why: string[]; after: Policy; confirmedIf?: Partial<Convention> }[] = [];
const pays = { pairs: 0, pairsWithSeveralReadings: 0, students: 0, changed: 0, gain: 0, lose: 0, nowRefused: 0, nowAccepted: 0, notCompared: 0 };

/** The same policy with one thing changed in each reading, as a rewrite would. Sometimes work is newly refused or newly accepted. */
function rewritten(r: ReturnType<typeof rng>, before: Policy): Policy {
  return { ...before, readings: before.readings.map((x) => {
    const mark = before.fields.find((f) => f.kind === "number")!;
    const span = { quote: "not accepted", start: 0, end: 12 };
    if (r.chance(0.2)) {
      const result: Expr = { op: "if", when: { op: "lt", a: { op: "ref", id: mark.id }, b: { op: "const", value: r.int(1, 8) * 10, assumed: true } }, then: { op: "not_accepted", span }, else: x.result };
      return { ...x, result };
    }
    if (r.chance(0.3)) {
      const accepts = (_: string, v: unknown): unknown => (v && typeof v === "object" && "op" in v && v.op === "not_accepted" ? { op: "const", value: 40, assumed: true } : v);
      return { ...x, result: JSON.parse(JSON.stringify(x.result), accepts) as Expr };
    }
    return { ...x, result: nudge(r, x.result).expr };
  }) };
}

function whoPaysProblems(before: Policy, after: Policy, first: WhoPays, students: Student[], how: Convention): string[] {
  const why: string[] = [];
  const second = recount(before, after, students, how);
  for (const k of COUNTS) if (first[k] !== second[k]) why.push(`${k}: ${first[k]}, second engine ${second[k]}`);
  for (const k of ["largestGain", "largestLoss"] as const) {
    const q = second[k];
    if ((first[k] === null) !== (q === null) || (q && !printedMatches(first[k]!, { kind: "value", value: q }))) {
      why.push(`${k}: ${first[k]}, second engine ${q ? printAnswer({ kind: "value", value: q }) : null}`);
    }
  }
  const [f, g] = [policyAnswer(before, how), policyAnswer(after, how)];
  // Each dot is a real student from the set. The simplest cases only have to be possible students.
  const known = new Set(students.map((s) => JSON.stringify(s)));
  for (const a of first.dots) if (!known.has(JSON.stringify(a.student))) why.push(`a dot is a student who was not counted: ${JSON.stringify(a.student)}`);
  const simplest = [first.simplestGain, first.simplestLoss].filter((a) => a !== undefined);
  for (const a of simplest) if (before.fields.some((x) => !valuesOf(x).includes(a.student[x.id]))) why.push(`simplest student is not possible: ${JSON.stringify(a.student)}`);
  for (const a of [...first.dots, ...simplest]) {
    const effect = effectOf(f(a.student), g(a.student));
    if (effect !== a.effect) why.push(`says ${a.effect} for ${JSON.stringify(a.student)} (${a.before} to ${a.after}), second engine ${effect} (${printAnswer(f(a.student))} to ${printAnswer(g(a.student))})`);
  }
  if ((first.simplestGain !== undefined) !== first.gain > 0) why.push("simplestGain is there without a gain, or missing with one");
  if ((first.simplestLoss !== undefined) !== first.lose > 0) why.push("simplestLoss is there without a loss, or missing with one");
  // "One per 20 students, in proportion." With few students, a dot for every group that exists can need more.
  const groups = new Set(first.dots.map((a) => a.effect)).size;
  if (first.dots.length < Math.floor(students.length / 20) || first.dots.length > Math.max(Math.ceil(students.length / 20), groups)) why.push(`${first.dots.length} dots for ${students.length} students`);
  const order = first.dots.map((a) => ["lose", "gain", "same", "unknown"].indexOf(a.effect));
  if (order.some((x, j) => j > 0 && x < order[j - 1])) why.push("dots are not ordered lose, gain, same, unknown");
  return why;
}

function checkWhoPays(before: Policy, i: number): void {
  const after = rewritten(rng(SEED + 7919 * (i + 1)), before);
  // The default number of students on every tenth policy, fewer elsewhere to save time.
  const options = { seed: SEED + i, ...(i % 10 ? { students: 200 } : {}) };
  let first: WhoPays;
  let students: Student[];
  try { first = engine.whoPays(before, after, options); students = whoPaysStudents(before, options); } catch (e) {
    badWhoPays.push({ policyIndex: i, readings: before.readings.length, why: [`threw: ${(e as Error).message}`], after });
    return;
  }
  pays.pairs++;
  if (before.readings.length > 1) pays.pairsWithSeveralReadings++;
  const second = recount(before, after, students);
  for (const k of COUNTS) pays[k] += second[k];
  const why = whoPaysProblems(before, after, first, students, DEFAULT);
  if (!why.length) return;
  const how = ALTERNATIVES.find((c) => !whoPaysProblems(before, after, first, students, c).length);
  badWhoPays.push({ policyIndex: i, readings: before.readings.length, why, after, ...(how ? { confirmedIf: changedOnly(how) } : {}) });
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
    if (result.exhaustive) {
      // Everyone was tried. A gap that decides a result must be listed, and a listed gap must have been touched.
      gapChecks++;
      const reached = new Set<string>();
      const touched = new Set<string>();
      for (const s of everyStudent(policy)) for (const k of survivors(policy, second)) {
        if (result.gaps.length) for (const w of gapsMet(policy.readings[k], s)) touched.add(w);
        const a = second[k](s);
        const why = a.kind === "undecided" ? a.why : a.kind === "value" ? a.passGap : undefined;
        if (why) reached.add(why);
      }
      const listed = new Set(result.gaps.map((g) => g.why));
      const notListed = [...reached].filter((w) => !listed.has(w));
      const notReached = [...listed].filter((w) => !touched.has(w));
      if (notListed.length || notReached.length) badGaps.push({ policyIndex: i, notListed, notReached });
    }
    const types = Object.keys(exists) as FindingType[];
    if (!types.length) brute.clean++;
    brute.problemsExisting += types.length;
    const reported = new Set(result.findings.map((f) => f.type));
    for (const type of types) {
      if (reported.has(type)) brute.problemsReported++;
      else missed.push({ policyIndex: i, type, exhaustive: result.exhaustive, tried: result.tried, listFull: result.findings.length >= MAX_FINDINGS, found: [...reported], witness: exists[type] });
    }
  }
  if ([disagreements, badFindings, missed, falseExhaustive, badSteps, badWhoPays, badGaps].some((xs) => xs.at(-1)?.policyIndex === i)) involved[i] = policy;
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
  gapLists: { note: "On small policies where the search tried everyone: is every gap that decides a result listed, and was every listed gap really met?", checked: gapChecks, wrong: badGaps.length },
  whoPays: { note: "Each policy against a copy with one thing changed, sometimes whether work is accepted. Both engines count the same students.", ...pays, wrong: badWhoPays.length, wrongByConvention: by(badWhoPays, (b) => (b.confirmedIf ? JSON.stringify(b.confirmedIf) : "none")) },
  everyStudentTried: { note: `Policies with at most ${BRUTE_LIMIT} possible students, all tried by the second engine. A problem kind counts once per policy.`, ...brute, missed: missed.length, missedBecauseListWasFull: missed.filter((m) => m.listFull).length, missedWithRoom: missed.filter((m) => !m.listFull).length },
  secondEngineConventions: DEFAULT,
  details: { disagreements, findingsNotConfirmed: badFindings, wrongSteps: badSteps, wrongWhoPays: badWhoPays, wrongGaps: badGaps, falseExhaustive, missed, policies: involved },
};
mkdirSync("evidence/results", { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
const { details: _details, ...summary } = report;
console.log(JSON.stringify(summary, null, 2));
console.log(`Written to ${OUT}`);
process.exitCode = disagreements.length || badFindings.length || badSteps.length || badWhoPays.length || badGaps.length || falseExhaustive.length ? 1 : 0;
