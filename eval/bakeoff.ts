/**
 * Which model should read the rules? By hand, with a key:
 *
 *   npx tsx eval/bakeoff.ts [--max-usd 0.60] [--models a/b,c/d]
 *
 * This is a SELECTION TEST, not an accuracy result. The four samples are also
 * what the prompts were developed on. eval/schools is never used here.
 *
 * THE RULE, written before the first run:
 *
 * Each model does 18 tasks: a full check of each of the four texts in
 * evidence/samples, 3 times, and both fixes of the handbook problem, 3 times.
 *
 *  handbook     Work worth 100. On day 2: attended 50, unexcused 70, suspended 100.
 *               On day 3: Not accepted, 70, 100. In every reading, and the two
 *               translations must agree.
 *  own-example  The self-exam reports the printed C. Right: the rules give D
 *               (CONTRADICTION), or D and C (OMISSION). Which one is recorded.
 *  uk-policy    Two readings: 5 points off, and 5% of the mark off. They must reach
 *               the teacher, as a SPLIT from the search or an OMISSION from the
 *               self-exam, and the two translations must agree.
 *  clean        The check finishes, the translations agree, and there are no findings.
 *  fixes        Starting from the prepared handbook policy, "lower" and "raise" each
 *               end in "fixed", which means compareRepair accepted them with the wish.
 *
 * Disqualified at once:
 *  - false alarm: any finding on the clean text
 *  - wrong fact shown as agreed: agreed handbook marks other than those above in
 *    any reading, a CONTRADICTION on own-example with any answer except D, an
 *    agreed CONDUCT or DROP finding on own-example or uk-policy, or an agreed
 *    DROP on the handbook
 * Otherwise a model needs 90% of the 18 right, so one miss is allowed. An
 * unfinished check is a miss. A model is stopped as soon as it can't qualify.
 *
 * Among those that qualify: the lowest median time for a full check wins, then
 * the lowest cost. Someone is waiting for the answer, and all of these are cheap.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SampleSchema, type CheckEvent, type RepairEvent } from "../lib/contract";
import { runCheck } from "../lib/ai/check";
import type { Transport } from "../lib/ai/client";
import { ceiling } from "../lib/ai/models";
import { makeTransport } from "../lib/ai/provider";
import { runRepair } from "../lib/ai/repair";
import { loadLocalEnv, metered, option, Purse } from "../lib/ai/script";
import { CHECKS, engine, miss, read, type Verdict } from "./judges";

const MODELS = [
  "deepseek/deepseek-v4.1-flash-1214",
  "mistralai/mistral-5-flash",
  "z-ai/glm-5.3-flash",
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
];
const ROUNDS = 3;
const TASKS = ROUNDS * 6;
const MISSES_ALLOWED = 1;
const OUT = "evidence/results/bakeoff.json";

type Run = Verdict & {
  model: string;
  task: string;
  round: number;
  served: string;
  hosts: string[];
  seconds: number;
  usd: number;
  aiCalls: number;
};
/** The script's own limit was reached. That is missing data, not a wrong answer. */
class OutOfMoney extends Error {}

const sample = (name: string) => SampleSchema.parse(JSON.parse(readFileSync(`evidence/samples/${name}.json`, "utf8")));

/* ------------------------------------------------------------------ */
/* Running                                                             */
/* ------------------------------------------------------------------ */

async function runModel(model: string, purse: Purse, save: (run: Run) => void): Promise<{ runs: Run[]; stopped: string }> {
  const inner = makeTransport(model);
  if (!inner) throw new Error("There is no key for this model. Nothing was run.");
  const runs: Run[] = [];

  const run = async (task: string, round: number, work: (t: Transport) => Promise<Verdict & { served: string; aiCalls: number }>) => {
    const hosts = new Set<string>();
    const meter = metered(
      async (request) => {
        const reply = await inner(request);
        if (reply.host) hosts.add(reply.host);
        return reply;
      },
      ceiling(model),
      purse,
      () => {},
    );
    const started = Date.now();
    const result = await work(meter.transport);
    // The purse belongs to the script. A model must not be blamed for it.
    if (purse.empty && !result.ok) throw new OutOfMoney();
    const done: Run = { model, task, round, ...result, hosts: [...hosts], seconds: (Date.now() - started) / 1000, usd: meter.spent() };
    runs.push(done);
    save(done);
    console.log(`${done.ok ? "ok  " : "MISS"} ${model} ${task} #${round} ${done.seconds.toFixed(0)}s $${done.usd.toFixed(4)} ${done.disqualified ? `[${done.disqualified}] ` : ""}${done.note}`);
  };

  const handbook = sample("handbook");
  const [problem] = handbook.findings;
  const no = problem?.choices.find((c) => c.wishes);
  if (!problem || !no?.wishes) throw new Error("The prepared handbook has no two-way fix.");

  for (let round = 1; round <= ROUNDS; round += 1) {
    const checks = Object.entries(CHECKS).map(([name, judge]) =>
      run(name, round, async (transport) => {
        const events: CheckEvent[] = [];
        await runCheck(sample(name).text, (e) => events.push(e), { transport, engine });
        const done = events.find((e) => e.type === "done");
        const seen = read(events);
        return {
          ...(typeof seen === "string" ? miss(seen) : judge(seen)),
          served: done?.model ?? "none",
          aiCalls: done?.aiCalls ?? 0,
        };
      }),
    );
    const fixes = no.wishes.map((wish) =>
      run(`fix-${wish.id}`, round, async (transport) => {
        const events: RepairEvent[] = [];
        const { text, policy } = handbook;
        await runRepair({ text, policy, finding: problem, choiceId: no.id, wishId: wish.id }, (e) => events.push(e), { transport, engine });
        const done = events.find((e) => e.type === "done");
        const end = events.find((e) => e.type === "fixed" || e.type === "not_fixed" || e.type === "error");
        const about = { served: done?.model ?? "none", aiCalls: done?.aiCalls ?? 0 };
        if (end?.type === "fixed") return { ok: true, note: end.edits.map((e) => `"${e.old}" -> "${e.new}"`).join("; "), ...about };
        return { ...miss(end?.type === "error" ? `error ${end.code}` : "the re-check refused both tries"), ...about };
      }),
    );
    const ends = await Promise.allSettled([...checks, ...fixes]);
    const broken = ends.find((e) => e.status === "rejected");
    if (broken) {
      if (broken.reason instanceof OutOfMoney) return { runs, stopped: "the script's money limit was reached" };
      throw broken.reason;
    }
    const out = runs.find((r) => r.disqualified);
    if (out) return { runs, stopped: `${out.disqualified} on ${out.task}` };
    const misses = runs.filter((r) => !r.ok).length;
    if (misses > MISSES_ALLOWED) return { runs, stopped: `${misses} misses` };
  }
  return { runs, stopped: "" };
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length / 2;
  return s.length === 0 ? NaN : s.length % 2 ? (s[Math.floor(mid)] ?? NaN) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};

async function main(): Promise<void> {
  loadLocalEnv();
  const purse = new Purse(Number(option("max-usd") ?? 0.6));
  const models = option("models")?.split(",") ?? MODELS;
  const at = new Date().toISOString();
  const runs: Run[] = [];
  // Earlier attempts stay in the file, so nobody can mistake this for a first try.
  const earlier: unknown[] = [];
  if (existsSync(OUT)) {
    const { earlier: before = [], ...latest } = JSON.parse(readFileSync(OUT, "utf8")) as { earlier?: unknown[] };
    earlier.push(...before, latest);
  }
  const write = (summary: unknown[] = []) => {
    mkdirSync("evidence/results", { recursive: true });
    writeFileSync(
      OUT,
      `${JSON.stringify({ what: "Selection test on the four samples, which the prompts were developed on. Not an accuracy result.", rule: "See the top of eval/bakeoff.ts", at, usd: Number(purse.spent.toFixed(4)), summary, runs, earlier }, null, 2)}\n`,
    );
  };
  const ends = await Promise.all(
    models.map(async (model) => ({ model, ...(await runModel(model, purse, (r) => { runs.push(r); write(); })) })),
  );
  const summary = ends.map(({ model, runs: mine, stopped }) => {
    const checks = mine.filter((r) => r.task in CHECKS);
    return {
      model,
      passed: mine.filter((r) => r.ok).length,
      ran: mine.length,
      planned: TASKS,
      falseAlarms: mine.filter((r) => r.disqualified === "false alarm").length,
      wrongFacts: mine.filter((r) => r.disqualified === "wrong fact").length,
      medianCheckSeconds: Number(median(checks.map((r) => r.seconds)).toFixed(1)),
      usdPerCheck: Number((checks.reduce((n, r) => n + r.usd, 0) / Math.max(1, checks.length)).toFixed(5)),
      qualifies: mine.length === TASKS && stopped === "",
      stopped,
    };
  });
  write(summary);
  console.table(summary);
  const [pick] = summary
    .filter((s) => s.qualifies)
    .sort((a, b) => a.medianCheckSeconds - b.medianCheckSeconds || a.usdPerCheck - b.usdPerCheck);
  console.log(pick ? `Pick: ${pick.model}` : "No model qualifies.");
  console.log(`Total $${purse.spent.toFixed(4)}. Saved to ${OUT}`);
}

main().catch((error: unknown) => {
  console.error("The bake-off failed:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});
