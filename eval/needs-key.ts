/** Tests A and B call the real AI. Without a key they stop here, before writing anything. */
import { anthropicTransport } from "../lib/ai/anthropic";
import type { Transport } from "../lib/ai/client";

export function transportOrExit(test: string): Transport {
  const transport = anthropicTransport();
  if (transport) return transport;
  console.error(
    `Test ${test} did not run: ANTHROPIC_API_KEY is not set.\n` +
    "It calls the real AI, so there is no result without a key. Nothing was written.",
  );
  process.exit(2);
}
