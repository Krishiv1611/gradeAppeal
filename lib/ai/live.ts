/**
 * One real check, with the real model. Costs a few cents. Run by hand:
 *
 *   npx tsx lib/ai/live.ts path/to/policy.txt
 *
 * Prints every event as one JSON line, with the seconds since the start on
 * stderr. Without a key it says so and exits. It never prints a made-up result.
 */
import { readFileSync } from "node:fs";
import { evaluateReading } from "@/lib/engine";
import { anthropicTransport } from "./anthropic";
import { runCheck } from "./check";

async function main(): Promise<number> {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npx tsx lib/ai/live.ts <file with grading rules>");
    return 2;
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    try {
      process.loadEnvFile(".env.local");
    } catch {
      // No such file. The check below reports the missing key.
    }
  }
  const started = Date.now();
  let failed = false;
  await runCheck(
    readFileSync(file, "utf8"),
    (event) => {
      if (event.type === "error") failed = true;
      console.error(`${((Date.now() - started) / 1000).toFixed(1)}s ${event.type}`);
      console.log(JSON.stringify(event));
    },
    { transport: anthropicTransport(), engine: { evaluateReading } },
  );
  return failed ? 1 : 0;
}

main().then(
  (code) => { process.exitCode = code; },
  (error: unknown) => {
    console.error("The run failed:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  },
);
