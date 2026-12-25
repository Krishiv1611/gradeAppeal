/**
 * Test A: the schools' own answers.
 *
 *   npx tsx eval/test-a.ts [--only <id>] [--force]
 *
 * eval/schools/*.json holds real policies that contain a worked example. For each:
 * cut the example out of the text, ask the app's own self-exam step what the
 * remaining rules give for that situation, and compare with the school's answer.
 *
 * Writes evidence/results/test-a.json. Every case that did not match gets an empty
 * `label` for a person to fill in. Prints ids and counts only, never school text.
 * Needs ANTHROPIC_API_KEY. Without it: a message, exit 2, nothing written.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { AiError, MODEL, Session } from "../lib/ai/client";
import { askRules } from "../lib/ai/self-exam";
import { prepare } from "../lib/ai/spans";
import { compareAnswers } from "./compare-answers";
import { transportOrExit } from "./needs-key";
import { answerLeft, hiddenRanges, loadSchools, SCHOOLS_DIR as DIR } from "./schools-data";

const LABELS = ["disagreement", "rule leaves something out", "our error"] as const;

type Row = {
  id: string; sourceUrl: string; retrievedAt: string; situation: string; stated: string;
  /** The stated answer is still in the text after the example is hidden, so it was not fully hidden. */
  answerAppearsElsewhere: boolean;
  /** Everything the remaining rules can give. More than one = the wording is unclear. */
  computed: string[];
  /**
   * match     : one answer, and it is the school's.
   * unclear   : several answers, one of them the school's.
   * mismatch  : none of the answers is the school's.
   * uncompared: the two can't fairly be compared by code. A person must look.
   * failed    : the AI call failed. Not counted as a match.
   */
  outcome: "match" | "unclear" | "mismatch" | "uncompared" | "failed";
  why?: string;
  /** For a person. One of `labels`. Blank until someone has read the policy. */
  label?: "";
};

const transport = transportOrExit("A");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined;
/** A run of one policy is never the published result. */
const OUT = only ? "evidence/results/test-a.partial.json" : "evidence/results/test-a.json";

if (existsSync(OUT) && !process.argv.includes("--force")) {
  const old = JSON.parse(readFileSync(OUT, "utf8")) as { cases?: { label?: string }[] };
  if (old.cases?.some((c) => c.label)) {
    console.error(`${OUT} already has labels written by a person. Move it away, or pass --force to replace it.`);
    process.exit(2);
  }
}

const { schools: all, rejected } = loadSchools();
const schools = all.filter((s) => !only || s.id === only);
if (!schools.length) {
  console.error(`Test A did not run: no usable policy in ${DIR}/*.json${only ? ` with id ${only}` : ""}. Nothing was written.`);
  for (const r of rejected) console.error(`  ${r.file} ${r.id ?? ""}: ${r.why}`);
  process.exit(2);
}

async function main() {
console.log(`Test A. ${schools.length} policies, ${rejected.length} not usable. Model ${MODEL}.`);
const rows: Row[] = [];
let calls = 0;
for (const s of schools) {
  const base = { id: s.id, sourceUrl: s.sourceUrl, retrievedAt: s.retrievedAt, situation: s.situation, stated: s.statedAnswer, answerAppearsElsewhere: answerLeft(s, all) };
  const session = new Session(transport);
  let row: Row;
  try {
    const answers = await askRules(prepare(s.text), hiddenRanges(s, all), s.situation, session.ask);
    const computed = [...new Set(answers.map((a) => a.result))];
    const verdicts = computed.map((c) => compareAnswers(s.statedAnswer, c));
    const outcome = verdicts.includes("unsure") ? "uncompared"
      : verdicts.every((v) => v === "same") ? "match" : verdicts.includes("same") ? "unclear" : "mismatch";
    row = { ...base, computed, outcome };
  } catch (e) {
    row = { ...base, computed: [], outcome: "failed", why: e instanceof AiError ? `${e.code}: ${e.message}` : "unexpected error" };
  }
  calls += session.calls;
  if (row.outcome !== "match") row.label = "";
  rows.push(row);
  console.log(`  ${s.id}: ${row.outcome}`);
}

const tally = (of: Row[]) => {
  const total = (o: Row["outcome"]) => of.filter((r) => r.outcome === o).length;
  return { policies: of.length, match: total("match"), unclear: total("unclear"), mismatch: total("mismatch"), uncompared: total("uncompared"), failed: total("failed") };
};
const summary = {
  ...tally(rows),
  /** The fairer number: nothing left in the text could have given the answer away. */
  answerFullyHidden: tally(rows.filter((r) => !r.answerAppearsElsewhere)),
  answerAppearsElsewhere: tally(rows.filter((r) => r.answerAppearsElsewhere)),
  filesNotUsable: rejected.length, aiCalls: calls,
};
if (summary.failed === rows.length) {
  console.error("Test A did not run: every AI call failed. Nothing was written.");
  console.error([...new Set(rows.map((r) => r.why))].join("\n"));
  process.exitCode = 2;
  return;
}
mkdirSync("evidence/results", { recursive: true });
writeFileSync(OUT, JSON.stringify({
  test: "A",
  what: "Real policies with a worked example. The example was hidden, the answer worked out from the remaining rules and compared with the school's.",
  command: "npx tsx eval/test-a.ts", model: MODEL, at: new Date().toISOString(),
  ...(only ? { partial: `Only ${only} was run.` } : {}),
  summary, labels: LABELS, howToLabel: "Read the policy at sourceUrl, then fill in `label` on every case that has one. Publish all three counts.",
  cases: rows, notUsable: rejected,
}, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
console.log(`Written to ${OUT}. ${rows.length - summary.match} cases need a label from a person.`);
}

void main();
