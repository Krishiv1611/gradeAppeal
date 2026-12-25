/**
 * Does the setup we ship work on the texts the page shows? By hand, with a key:
 *
 *   npx tsx eval/final-setup.ts [--max-usd 0.40] [--only two-meanings,clean]
 *
 * NOT an accuracy result. The prompts were developed on these same texts.
 * eval/schools is never used here.
 *
 * Three rounds. In each: a full check of the four samples and of the three
 * made-up texts in components/check/live-examples.ts, and both fixes of the
 * handbook problem and of the first made-up text. What counts as right for the
 * samples is written at the top of eval/bakeoff.ts. For the made-up texts:
 *
 *  late-or-absent        Work worth 100, two days late: 50 if in class, 70 if absent,
 *                        shown as CONDUCT, and two translations agree.
 *  rule-against-example  The self-exam says the rule gives 60 and the example prints
 *                        70, and nothing else is reported.
 *  two-meanings          Work worth 80, four days late: 60 in one reading and 64 in
 *                        another, shown as SPLIT, and two translations agree.
 *  live-fix-*            From that run's own finding, the fix ends in "fixed".
 *
 * "Wrong fact" is a false statement shown as agreed. "False alarm" is any finding
 * on the clean text. Both are worse than a miss and are counted apart.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LIVE_EXAMPLES } from "../components/check/live-examples";
import { SampleSchema, type CheckEvent, type Finding, type Policy, type RepairEvent } from "../lib/contract";
import { runCheck } from "../lib/ai/check";
import type { Transport } from "../lib/ai/client";
import { ceiling, modelId } from "../lib/ai/models";
import { makeTransport, readAccount } from "../lib/ai/provider";
import { runRepair } from "../lib/ai/repair";
import { loadLocalEnv, metered, option, Purse } from "../lib/ai/script";
import { CHECKS, engine, LIVE_CHECKS, miss, read, type Verdict } from "./judges";

const OUT = "evidence/results/final-setup.json";
const ROUNDS = 3;
const AT_ONCE = 3;

type Run = Verdict & {
  task: string;
  round: number;
  kind: "check" | "fix";
  model: string;
  seconds: number;
  firstResultSeconds?: number;
  usd: number;
  aiCalls: number;
  /** Failed calls inside the run, even if a later try saved it. */
  trouble: string[];
};

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? NaN : ((s[Math.floor((s.length - 1) / 2)] ?? 0) + (s[Math.ceil((s.length - 1) / 2)] ?? 0)) / 2;
};

/** What the account was really charged, dropped calls included. */
async function charged(): Promise<number | null> {
  const account = readAccount();
  if (account?.via !== "openrouter") return null;
  const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${account.key}` } });
  return r.ok ? ((await r.json()) as { data: { usage: number } }).data.usage : null;
}

async function main(): Promise<void> {
  loadLocalEnv();
  const inner = makeTransport();
  if (!inner) throw new Error("There is no AI key. Nothing was run.");
  const purse = new Purse(Number(option("max-usd") ?? 0.4));
  const only = option("only")?.split(",");
  const before = await charged();
  const runs: Run[] = [];

  const run = async (task: string, round: number, kind: Run["kind"], work: (t: Transport, first: () => void) => Promise<Verdict & { model: string; aiCalls: number }>) => {
    const trouble: string[] = [];
    const watched: Transport = Object.assign(
      async (request: Parameters<Transport>[0]) => {
        const started = Date.now();
        const about = () => `${request.name}${request.backup ? " (backup)" : ""} after ${((Date.now() - started) / 1000).toFixed(0)}s`;
        try {
          const reply = await inner(request);
          if (reply.stopReason !== "end_turn") trouble.push(`${reply.stopReason}: ${about()}`);
          else {
            try {
              JSON.parse(reply.text);
            } catch {
              trouble.push(`broken JSON: ${about()}`);
            }
          }
          if (request.backup) trouble.push(`backup model used: ${request.name}`);
          return reply;
        } catch (error) {
          // A call dropped because two others agreed is not trouble.
          const late = Date.now() - started > 24_000;
          if (!request.signal.aborted || late) trouble.push(`${late ? "timeout" : "failed"}: ${about()}`);
          throw error;
        }
      },
      { hasBackup: inner.hasBackup },
    );
    const meter = metered(watched, ceiling(modelId()), purse, () => {});
    const started = Date.now();
    let first: number | undefined;
    const result = await work(meter.transport, () => { first ??= (Date.now() - started) / 1000; });
    if (purse.empty && !result.ok) return;
    const done: Run = {
      task, round, kind, ...result, seconds: (Date.now() - started) / 1000,
      ...(first === undefined ? {} : { firstResultSeconds: first }), usd: meter.spent(), trouble,
    };
    runs.push(done);
    console.log(
      `${done.ok ? "ok  " : "MISS"} ${task} #${round} ${done.seconds.toFixed(1)}s $${done.usd.toFixed(4)} ${done.aiCalls} calls ` +
        `${done.disqualified ? `[${done.disqualified}] ` : ""}${done.note.slice(0, 200)}${trouble.length ? ` {${trouble.join("; ")}}` : ""}`,
    );
  };

  const fix = (task: string, round: number, text: string, policy: Policy | undefined, finding: Finding, choiceId: string, wishId: "lower" | "raise") =>
    run(task, round, "fix", async (transport) => {
      const events: RepairEvent[] = [];
      await runRepair({ text, policy, finding, choiceId, wishId }, (e) => events.push(e), { transport, engine });
      const done = events.find((e) => e.type === "done");
      const about = { model: done?.model ?? "none", aiCalls: done?.aiCalls ?? 0 };
      const fixed = events.find((e) => e.type === "fixed");
      if (fixed) return { ok: true, note: fixed.edits.map((e) => `"${e.old}" -> "${e.new}"`).join("; "), ...about };
      const error = events.find((e) => e.type === "error");
      return { ...miss(error ? `error ${error.code}` : "the re-check refused both tries"), ...about };
    });

  const check = (task: string, round: number, text: string, judge: (typeof CHECKS)[string], then?: (policy: Policy, findings: Finding[]) => Promise<void>) =>
    async () => {
      let after: (() => Promise<void>) | undefined;
      await run(task, round, "check", async (transport, first) => {
        const events: CheckEvent[] = [];
        await runCheck(text, (e) => {
          events.push(e);
          if (e.type === "policy" || (e.type === "self_exam" && e.findings.length > 0)) first();
        }, { transport, engine });
        const done = events.find((e) => e.type === "done");
        const seen = read(events);
        if (typeof seen !== "string" && seen.policy && then) {
          const { policy, searched } = seen;
          after = () => then(policy, searched);
        }
        return { ...(typeof seen === "string" ? miss(seen) : judge(seen)), model: done?.model ?? "none", aiCalls: done?.aiCalls ?? 0 };
      });
      await after?.();
    };

  const sample = (name: string) => SampleSchema.parse(JSON.parse(readFileSync(`evidence/samples/${name}.json`, "utf8")));
  const handbook = sample("handbook");
  const [problem] = handbook.findings;
  const no = problem?.choices.find((c) => c.wishes);
  if (!problem || !no) throw new Error("The prepared handbook has no two-way fix.");

  const jobs: { task: string; go: () => Promise<void> }[] = [];
  for (let round = 1; round <= ROUNDS; round += 1) {
    for (const [name, judge] of Object.entries(CHECKS)) jobs.push({ task: name, go: check(name, round, sample(name).text, judge) });
    for (const { id, text } of LIVE_EXAMPLES) {
      const judge = LIVE_CHECKS[id];
      if (!judge) continue;
      jobs.push({
        task: id,
        go: check(id, round, text, judge, id !== "late-or-absent" ? undefined : async (policy, findings) => {
          const finding = findings.find((f) => f.type === "CONDUCT");
          const choice = finding?.choices.find((c) => c.wishes);
          if (!finding || !choice) return;
          await Promise.all((["lower", "raise"] as const).map((w) => fix(`live-fix-${w}`, round, text, policy, finding, choice.id, w)));
        }),
      });
    }
    jobs.push({
      task: "fix",
      go: async () => {
        await Promise.all((["lower", "raise"] as const).map((w) => fix(`fix-${w}`, round, handbook.text, handbook.policy, problem, no.id, w)));
      },
    });
  }
  const queue = jobs.filter((j) => !only || only.includes(j.task));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job.go();
    }),
  );

  await new Promise((r) => setTimeout(r, 3_000));
  const after = await charged();
  const checks = runs.filter((r) => r.kind === "check");
  const summary = {
    passed: runs.filter((r) => r.ok).length,
    ran: runs.length,
    falseAlarms: runs.filter((r) => r.disqualified === "false alarm").length,
    wrongFacts: runs.filter((r) => r.disqualified === "wrong fact").length,
    usedBackup: runs.filter((r) => r.trouble.some((t) => t.startsWith("backup"))).length,
    medianCheckSeconds: Number(median(checks.map((r) => r.seconds)).toFixed(1)),
    worstCheckSeconds: Number(Math.max(...checks.map((r) => r.seconds)).toFixed(1)),
    medianFirstResultSeconds: Number(median(checks.flatMap((r) => r.firstResultSeconds ?? [])).toFixed(1)),
    usdPerCheck: Number((checks.reduce((n, r) => n + r.usd, 0) / Math.max(1, checks.length)).toFixed(5)),
    usdCharged: before !== null && after !== null ? Number((after - before).toFixed(4)) : null,
    stoppedByLimit: purse.empty,
  };
  const earlier: unknown[] = [];
  if (existsSync(OUT)) {
    const { earlier: old = [], ...latest } = JSON.parse(readFileSync(OUT, "utf8")) as { earlier?: unknown[] };
    earlier.push(...old, latest);
  }
  mkdirSync("evidence/results", { recursive: true });
  writeFileSync(OUT, `${JSON.stringify({
    what: "The shipped setup on the texts the page shows. The prompts were developed on these texts, so this is not an accuracy result.",
    rule: "See the top of eval/final-setup.ts", at: new Date().toISOString(), setup: modelId(), only, summary, runs, earlier,
  }, null, 2)}\n`);
  console.log(JSON.stringify(summary));
}

main().catch((error: unknown) => {
  console.error("The run failed:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});
