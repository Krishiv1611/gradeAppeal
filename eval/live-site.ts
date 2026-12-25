/**
 * Does the deployed site work? No key needed, because the site uses its own.
 *
 *   npx tsx eval/live-site.ts [--url https://grade-appeal.vercel.app] [--rounds 1] [--only two-meanings]
 *
 * Sends the three live examples to the real /api/check, judges the answers with
 * the same rules as eval/final-setup.ts, and asks /api/repair for both fixes of
 * the first one. It spends the site's own credit, and one round uses 4 of the
 * 10 visits that one address gets in 10 minutes.
 *
 * NOT an accuracy result: the prompts were developed on these texts.
 */
import { LIVE_EXAMPLES } from "../components/check/live-examples";
import { CheckEventSchema, RepairEventSchema, type CallLog, type CheckEvent, type RepairEvent, type RepairRequest } from "../lib/contract";
import { option } from "../lib/ai/script";
import { LIVE_CHECKS, miss, read } from "./judges";

const SITE = option("url") ?? "https://grade-appeal.vercel.app";
const ROUNDS = Number(option("rounds") ?? 1);
const only = option("only")?.split(",");

async function lines(path: string, body: unknown): Promise<unknown[]> {
  const r = await fetch(`${SITE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(130_000),
  });
  return (await r.text()).split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l) as unknown);
}

/** Every call that did not simply work, and the slowest one that did. */
function trouble(log: CallLog[] = []): void {
  const slowest = Math.max(0, ...log.filter((l) => l.end === "ok").map((l) => l.ms));
  const bad = log.filter((l) => l.end !== "ok" && l.end !== "dropped");
  console.log(`     ${log.length} calls, slowest good one ${(slowest / 1000).toFixed(1)}s. ${bad.map((l) => `${l.call}${l.backup ? " (backup)" : ""}: ${l.end} after ${(l.ms / 1000).toFixed(1)}s, ${l.tokensOut ?? "?"} tokens`).join("; ")}`);
}

let failed = 0;
function report(ok: boolean, name: string, started: number, note: string): void {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "MISS"} ${name} ${((Date.now() - started) / 1000).toFixed(1)}s ${note}`);
}

async function repair(request: RepairRequest, name: string): Promise<void> {
  const started = Date.now();
  try {
    const events: RepairEvent[] = (await lines("/api/repair", request)).map((e) => RepairEventSchema.parse(e));
    const fixed = events.find((e) => e.type === "fixed");
    const error = events.find((e) => e.type === "error");
    report(
      Boolean(fixed), name, started,
      fixed ? fixed.edits.map((e) => `"${e.old}" -> "${e.new}"`).join("; ") : error ? `error ${error.code}` : `no fix passed: ${events.map((e) => (e.type === "not_fixed" ? e.reason : "")).join("")}`,
    );
    trouble(events.find((e) => e.type === "done")?.log);
  } catch (error) {
    report(false, name, started, error instanceof Error ? error.message.slice(0, 200) : "unknown error");
  }
}

async function check(id: string, text: string, round: number): Promise<void> {
  const started = Date.now();
  const judge = LIVE_CHECKS[id];
  if (!judge) return;
  try {
    const events: CheckEvent[] = (await lines("/api/check", { text })).map((e) => CheckEventSchema.parse(e));
    const seen = read(events);
    const verdict = typeof seen === "string" ? miss(seen) : judge(seen);
    const done = events.find((e) => e.type === "done");
    report(verdict.ok, `${id} #${round}`, started, `${verdict.disqualified ? `[${verdict.disqualified}] ` : ""}${verdict.note} (${done?.model ?? "no model"})`);
    trouble(done?.log);
    if (typeof seen === "string" || !seen.policy) return;
    const { policy } = seen;
    const finding = seen.searched.find((f) => f.type === "CONDUCT");
    const choice = finding?.choices.find((c) => c.wishes);
    if (!finding || !choice) return;
    await Promise.all(
      (["lower", "raise"] as const).map((wishId) =>
        repair({ text, policy, finding, choiceId: choice.id, wishId }, `${id} #${round} fix: ${wishId}`),
      ),
    );
  } catch (error) {
    report(false, `${id} #${round}`, started, error instanceof Error ? error.message.slice(0, 200) : "unknown error");
  }
}

async function main(): Promise<void> {
  for (let round = 1; round <= ROUNDS; round += 1) {
    await Promise.all(LIVE_EXAMPLES.filter((e) => !only || only.includes(e.id)).map((e) => check(e.id, e.text, round)));
  }
  console.log(failed === 0 ? "\nThe live site passed." : `\n${failed} failed.`);
  process.exitCode = failed === 0 ? 0 : 1;
}

void main();
