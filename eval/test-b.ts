/**
 * Test B: 40 hidden formulas, and who pays for each fix.
 *
 *   npx tsx eval/test-b.ts [--only <id>] [--no-fixes] [--at-once 4] [--max-usd 0.50]
 *
 * Each hidden rule (eval/hidden/rules.ts) is turned into syllabus prose and given to
 * the app's real check, runCheck in lib/ai, followed by the search the browser runs.
 * What it reports is compared with what was planted. Then, for each reported problem
 * that can be fixed two ways, both real repairs run (lower one student, or raise the
 * other). We record whether each passed the app's re-check, and who gains and loses.
 *
 * THE PROSE IS WRITTEN BY TEMPLATES (eval/hidden/render.ts), NOT BY AN AI. The earlier
 * measurement in the plan used syllabuses written by a different AI. This is not a
 * repeat of it.
 *
 * Writes evidence/results/test-b.json. A run with --only or --no-fixes, or one that hit a
 * spending or rate limit, is partial and goes to test-b.partial.json, which nothing publishes.
 * Needs an AI key. Without one: a message, exit 2, nothing written.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { MODEL } from "../lib/ai/client";
import { meterOrExit } from "./needs-key";
import { render } from "./hidden/render";
import { RULES } from "./hidden/rules";
import { score, type Row } from "./hidden/score";
import { runFixes, type Fix } from "./hidden/fixes";
import { check, repair } from "./run-check";

const option = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1]; };

async function main() {
  const { transport, spent } = meterOrExit("B");
  const only = option("only");
  const withFixes = !process.argv.includes("--no-fixes");
  const cases = RULES.map(render).filter((c) => !only || c.rule.id === only);
  if (!cases.length) throw new Error(`No hidden rule is called ${only}`);
  const atOnce = Math.max(1, Number(option("at-once") ?? 4) || 4);
  console.log(`Test B. ${cases.length} hidden rules, ${atOnce} at a time. Model ${MODEL}.`);

  const rows: (Row & { fixes: Fix[] })[] = [];
  const queue = [...cases];
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      let row: Row;
      let fixes: Fix[] = [];
      try {
        const events = await check(c.text, transport);
        row = score(c, events);
        if (withFixes) fixes = await runFixes(row, events, c.text, (r) => repair(r, transport));
      } catch (e) {
        row = { ...score(c, []), error: `threw: ${(e as Error).message}` };
      }
      rows.push({ ...row, fixes });
      for (const f of fixes) console.log(`    ${row.id} ${f.finding.type} ${f.wish}: ${f.outcome}${f.whoPays ? `, ${f.whoPays.gain} gain, ${f.whoPays.lose} lose` : ""}`);
      console.log(`  ${row.id}: ${row.error ? `error (${row.error})` : `found ${row.found.length}, missed ${row.missed.length}, wrong ${row.wrong.length}`}`);
    }
  }));
  rows.sort((a, b) => RULES.findIndex((r) => r.id === a.id) - RULES.findIndex((r) => r.id === b.id));

  const errors = rows.filter((r) => r.error);
  if (errors.length === rows.length) {
    console.error("Test B did not run: every check ended in an error. Nothing was written.");
    console.error([...new Set(errors.map((r) => r.error))].join("\n"));
    process.exitCode = 2;
    return;
  }
  const sum = (f: (r: Row) => number) => rows.reduce((k, r) => k + f(r), 0);
  const clean = rows.filter((r) => !r.planted.length);
  const byType = Object.fromEntries((["CONDUCT", "DROP", "CONTRADICTION", "SPLIT", "OMISSION"] as const).map((t) => [t, {
    planted: rows.filter((r) => r.planted.includes(t)).length,
    found: rows.filter((r) => r.found.includes(t)).length,
    wrong: rows.filter((r) => r.wrong.includes(t)).length,
  }]));
  const fixes = rows.flatMap((r) => r.fixes);
  /** Never the published result: some rules or fixes were not really asked. */
  const limited = [...rows.map((r) => r.error), ...fixes.map((f) => f.reason)].some((w) => w?.startsWith("RATE_LIMITED"));
  const partial = only !== undefined || !withFixes || limited;
  const OUT = partial ? "evidence/results/test-b.partial.json" : "evidence/results/test-b.json";
  const fixTally = (of: Fix[]) => {
    const counted = of.filter((f) => f.whoPays);
    const add = (k: "students" | "changed" | "gain" | "lose" | "nowRefused" | "nowAccepted" | "notCompared") => counted.reduce((n, f) => n + f.whoPays![k], 0);
    return {
      tried: of.length, passed: of.filter((f) => f.outcome === "passed").length,
      notFixed: of.filter((f) => f.outcome === "not_fixed").length, errors: of.filter((f) => f.outcome === "error").length,
      counted: counted.length, brokeNobodyLoses: counted.filter((f) => f.nobodyLoses === false).length,
      secondEngineAgreed: counted.filter((f) => f.secondEngineAgrees).length,
      /** Added up over every counted fix. The students are invented. */
      invented: { students: add("students"), changed: add("changed"), gain: add("gain"), lose: add("lose"), nowRefused: add("nowRefused"), nowAccepted: add("nowAccepted"), notCompared: add("notCompared") },
    };
  };
  const summary = {
    rules: rows.length,
    planted: sum((r) => r.planted.length), found: sum((r) => r.found.length), missed: sum((r) => r.missed.length), wrong: sum((r) => r.wrong.length),
    cleanRules: clean.length, cleanLeftAlone: clean.filter((r) => !r.wrong.length && !r.error).length,
    /** Errors count as missed above. They are never dropped from the totals. */
    errors: errors.length, couldNotRunFullSearch: rows.filter((r) => r.notChecked).length, byType,
    fixes: { ...fixTally(fixes), lower: fixTally(fixes.filter((f) => f.wish === "lower")), raise: fixTally(fixes.filter((f) => f.wish === "raise")) },
  };
  mkdirSync("evidence/results", { recursive: true });
  writeFileSync(OUT, JSON.stringify({
    test: "B",
    what: "Hidden formulas with known problems, turned into prose and given to the app's own check. Then both ways to fix each reported problem, and who changed.",
    prose: "Written by templates, not by an AI. The earlier measurement in the plan used syllabuses written by a different AI, with scripts that are not in this repo. The two are different tests.",
    scoring: "By kind of problem per rule. A finding that the two AI readings disagreed on is not counted, because the app does not show it as fact.",
    command: "npx tsx eval/test-b.ts", usd: Number(spent().toFixed(4)), model: MODEL, at: new Date().toISOString(),
    ...(partial ? { partial: `${only ? `Only ${only} was run.` : "All rules were checked."}${withFixes ? "" : " No fixes were run."}${limited ? " A spending or rate limit stopped some calls." : ""}` } : {}),
    summary, cases: rows,
  }, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Written to ${OUT}`);
}

void main();
