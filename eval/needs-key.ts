/**
 * Tests A and B call the real AI. Without a key they stop here, before writing anything.
 * With one, the app's own script meter prints what each call cost and refuses to go
 * over --max-usd.
 */
import { scriptMeter, type Meter } from "../lib/ai/script";

/** `models` is what the provider said it ran, not what we asked for. */
export type TestMeter = Meter & { models: () => string[] };

export function meterOrExit(test: string): TestMeter {
  const meter = scriptMeter();
  if (meter) {
    const models = new Set<string>();
    return {
      ...meter,
      models: () => [...models],
      transport: async (request) => {
        const reply = await meter.transport(request);
        if (reply.model) models.add(reply.model);
        return reply;
      },
    };
  }
  console.error(
    `Test ${test} did not run: there is no AI key (ANTHROPIC_API_KEY or OPENROUTER_API_KEY, in the environment or .env.local).\n` +
    "It calls the real AI, so there is no result without a key. Nothing was written.",
  );
  process.exit(2);
}
