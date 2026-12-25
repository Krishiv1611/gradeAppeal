/**
 * By hand, with the real model. Prints each call's cost on stderr.
 *
 *   npx tsx lib/ai/live.ts --smoke                      one tiny call: do the key and the schema work?
 *   npx tsx lib/ai/live.ts policy.txt [--max-usd 0.50]  one full check, every event as one JSON line
 *
 * AI_MODEL=vendor/model picks another model.
 *
 * Without a key it says so and exits. It never prints a made-up result.
 */
import { readFileSync } from "node:fs";
import { evaluateReading } from "@/lib/engine";
import { runCheck } from "./check";
import { AiError, SAY, Session } from "./client";
import { findExamples } from "./self-exam";
import { prepare } from "./spans";
import { scriptMeter } from "./script";

async function smoke(): Promise<number> {
  const meter = scriptMeter();
  if (!meter) {
    console.error(SAY.noKey);
    return 1;
  }
  const text = "Late work loses 10 points per day. For example, a 90 handed in one day late becomes an 80.";
  const session = new Session(meter.transport, { maxCalls: 1 });
  const { cases } = await findExamples(prepare(text), session.ask);
  console.log(JSON.stringify({ model: session.model, cases, usd: meter.spent() }));
  return 0;
}

async function check(file: string): Promise<number> {
  const meter = scriptMeter();
  const started = Date.now();
  let failed = false;
  await runCheck(
    readFileSync(file, "utf8"),
    (event) => {
      if (event.type === "error") failed = true;
      const detail = event.type === "stage" ? ` ${event.stage} ${event.status}` : "";
      console.error(`${((Date.now() - started) / 1000).toFixed(1)}s ${event.type}${detail}`);
      console.log(JSON.stringify(event));
    },
    { transport: meter?.transport ?? null, engine: { evaluateReading } },
  );
  if (meter) console.error(`This check cost $${meter.spent().toFixed(4)}`);
  return failed ? 1 : 0;
}

async function main(): Promise<number> {
  const [first] = process.argv.slice(2);
  if (first === "--smoke") return smoke();
  if (first && !first.startsWith("--")) return check(first);
  console.error("Usage: npx tsx lib/ai/live.ts --smoke | <file> [--max-usd 0.50]");
  return 2;
}

main().then(
  (code) => { process.exitCode = code; },
  (error: unknown) => {
    const why = error instanceof AiError ? `${error.code}: ${error.message}` : error instanceof Error ? error.message : "unknown error";
    console.error("The run failed:", why);
    process.exitCode = 1;
  },
);
