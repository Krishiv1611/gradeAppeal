/**
 * Tests A and B call the real AI. Without a key they stop here, before writing anything.
 * With one, the app's own script meter prints what each call cost and refuses to go
 * over --max-usd (0.50 unless given).
 */
import { scriptMeter, type Meter } from "../lib/ai/script";

export function meterOrExit(test: string): Meter {
  const meter = scriptMeter();
  if (meter) return meter;
  console.error(
    `Test ${test} did not run: there is no AI key (ANTHROPIC_API_KEY or OPENROUTER_API_KEY, in the environment or .env.local).\n` +
    "It calls the real AI, so there is no result without a key. Nothing was written.",
  );
  process.exit(2);
}
