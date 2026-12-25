/**
 * Replaces the prepared samples with real runs. By hand, with a key:
 *
 *   npx tsx lib/ai/record.ts [handbook own-example ...] [--max-usd 0.50]
 *
 * For every text in evidence/samples it runs the real check, the engine's
 * search, and every repair the page offers for the worst finding. A sample file
 * is replaced only if all of it holds together and it still shows the problem the
 * page promises. Otherwise the old file stays and the reason is printed.
 *
 * If a run is refused and you try again, say so where the sample is described:
 * a sample that took three tries is not a first try.
 */
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  MAX_FINDINGS,
  SampleSchema,
  type CheckEvent,
  type EngineApi,
  type Finding,
  type RepairEvent,
  type Sample,
} from "@/lib/contract";
import * as engine from "@/lib/engine";
import { runCheck } from "./check";
import { SAY, type Transport } from "./client";
import { isModel, modelId } from "./models";
import { WORK_ASSUMPTION } from "./prompts";
import { applyEdits, runRepair } from "./repair";
import { scriptMeter } from "./script";
import { prepare } from "./spans";

const DIR = join("evidence", "samples");

export class Refused extends Error {}
const must: (ok: unknown, why: string) => asserts ok = (ok, why) => {
  if (!ok) throw new Refused(why);
};

/** Every span must be the text's own characters. The new rules inside a repair refer to the new text. */
function checkSpans(text: string, value: unknown): void {
  if (value === null || typeof value !== "object") return;
  const v = value as Record<string, unknown>;
  if (typeof v.quote === "string" && typeof v.start === "number" && typeof v.end === "number") {
    must(text.slice(v.start, v.end) === v.quote, "a highlight does not match the text");
  }
  Object.values(v).forEach((x) => checkSpans(text, x));
}

function last<T extends { type: string }>(events: T[], what: string): Extract<T, { type: "done" }> {
  const error = events.find((e): e is Extract<T, { type: "error" }> => e.type === "error");
  must(!error, `${what}: ${error && "message" in error ? String(error.message) : "failed"}`);
  const end = events.at(-1);
  must(end?.type === "done", `${what}: it did not finish`);
  return end as Extract<T, { type: "done" }>;
}

const checkModel = (model: string) => must(isModel(model, modelId()), `an unexpected model answered: ${model}`);

type Deps = { transport: Transport; engine: Pick<EngineApi, "evaluateReading" | "searchPolicy" | "compareRepair"> };

/** Runs everything and returns the new sample. Throws Refused instead of returning a doubtful one. */
export async function recordSample(prior: Sample, text: string, deps: Deps): Promise<Sample> {
  const events: CheckEvent[] = [];
  await runCheck(text, (e) => events.push(e), deps);
  const done = last(events, "check");
  checkModel(done.model);
  const exam = events.find((e) => e.type === "self_exam");
  must(exam, "the self-exam did not run");
  const typed = events.find((e) => e.type === "policy");
  must(typed?.agreed !== false, "the two readings of the rules disagreed");

  const searched = typed ? deps.engine.searchPolicy(typed.policy, { seed: 1, agreed: true }).findings : [];
  // The scenario given to the model, said out loud next to every result that rests on it.
  const usesScenario = typed?.policy.fields.some((f) => f.id === "work_mark");
  const findings: Finding[] = [
    ...exam.findings,
    ...searched.map((f) => ({ ...f, assumptions: usesScenario ? [WORK_ASSUMPTION, ...f.assumptions] : f.assumptions })),
  ].sort((a, b) => b.harm - a.harm).slice(0, MAX_FINDINGS);

  const shows = (f: Finding | undefined) => (f ? `${f.type} ${f.sides.map((s) => s.result).join(" / ")}` : "no problem");
  const [worst] = findings;
  must(
    shows(worst) === shows(prior.findings[0]),
    `the page promises "${shows(prior.findings[0])}", but this run found "${shows(worst)}"`,
  );

  const repairs: Record<string, RepairEvent[]> = {};
  const offers = (worst?.choices ?? []).flatMap((choice) => {
    if (choice.wanted === null) return [];
    const wishes = choice.wishes?.map((w) => w.id) ?? [undefined];
    return wishes.map((wishId) => ({ choiceId: choice.id, wishId }));
  });
  await Promise.all(
    offers.map(async ({ choiceId, wishId }) => {
      if (!worst) return;
      const key = [worst.id, choiceId, wishId].filter(Boolean).join(":");
      const steps: RepairEvent[] = [];
      await runRepair({ text, finding: worst, choiceId, wishId, policy: typed?.policy }, (e) => steps.push(e), deps);
      checkModel(last(steps, `repair ${key}`).model);
      const fixed = steps.find((e) => e.type === "fixed");
      must(fixed, `repair ${key}: the rewrite did not pass`);
      must(applyEdits(prepare(text), fixed.edits).newText === fixed.newText, `repair ${key}: the edits do not give the new text`);
      checkSpans(fixed.newText, [fixed.sides, fixed.policyAfter]);
      repairs[key] = steps;
    }),
  );

  const sample = SampleSchema.parse({
    ...prior,
    provenance: { kind: "recorded", model: done.model, at: done.at },
    text,
    policy: typed?.policy,
    findings,
    repairs,
  } satisfies Sample);
  checkSpans(text, [sample.policy, sample.findings]);
  return sample;
}

async function main(): Promise<number> {
  const meter = scriptMeter();
  if (!meter) {
    console.error(`${SAY.noKey} Nothing was recorded.`);
    return 2;
  }
  const args = process.argv.slice(2);
  const cap = args.indexOf("--max-usd");
  const wanted = args.filter((_, i) => cap === -1 || (i !== cap && i !== cap + 1));
  const names = readdirSync(DIR).filter((f) => f.endsWith(".txt")).map((f) => f.slice(0, -4));
  let refused = 0;
  for (const name of names.filter((n) => wanted.length === 0 || wanted.includes(n))) {
    const file = join(DIR, `${name}.json`);
    const before = meter.spent();
    try {
      must(existsSync(file), "there is no prepared sample to take the title and source from");
      const prior = SampleSchema.parse(JSON.parse(readFileSync(file, "utf8")));
      const text = readFileSync(join(DIR, `${name}.txt`), "utf8").replace(/\r\n/g, "\n").trimEnd();
      const sample = await recordSample(prior, text, { transport: meter.transport, engine });
      writeFileSync(`${file}.tmp`, `${JSON.stringify(sample, null, 2)}\n`);
      renameSync(`${file}.tmp`, file);
      console.log(`${name}: recorded, ${sample.findings.length} finding(s), ${Object.keys(sample.repairs).length} repair(s), $${(meter.spent() - before).toFixed(4)}`);
    } catch (error) {
      refused += 1;
      const why = error instanceof Refused ? error.message : error instanceof Error ? error.name : "unknown error";
      console.log(`${name}: NOT written. ${why} ($${(meter.spent() - before).toFixed(4)})`);
    }
  }
  console.log(`Total $${meter.spent().toFixed(4)}`);
  return refused > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => { process.exitCode = code; },
    (error: unknown) => {
      console.error("The run failed:", error instanceof Error ? error.message : "unknown error");
      process.exitCode = 1;
    },
  );
}
