/** Straight to the Anthropic API, for a deployment that has its own key. Claude models only. */
import Anthropic from "@anthropic-ai/sdk";
import { AiError, CALL_MS, SAY, type Transport } from "./client";
import { ceiling } from "./models";
import { SYSTEM } from "./prompts";

function makeClient(key: string): Anthropic {
  // Every setting is spelled out, so stray ANTHROPIC_* variables can't redirect a key.
  // The session retries and counts every call itself. Hidden SDK retries would break the limit.
  return new Anthropic({ apiKey: key, authToken: null, baseURL: "https://api.anthropic.com", maxRetries: 0 });
}

function toAiError(error: unknown): unknown {
  if (!(error instanceof Anthropic.APIError)) return error;
  if (error.status === 402 || /credit balance is too low/i.test(JSON.stringify(error.error ?? ""))) {
    return new AiError("RATE_LIMITED", SAY.spent);
  }
  if (error instanceof Anthropic.RateLimitError) return new AiError("RATE_LIMITED", SAY.busy, true);
  if (error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.InternalServerError) {
    return new AiError("AI_DOWN", SAY.down, true);
  }
  // Bad key, unknown model, rejected request: trying again won't help.
  return new AiError("AI_DOWN", SAY.down);
}

export function anthropicTransport(key: string, model: string): Transport {
  const client = makeClient(key);
  const price = ceiling(`anthropic/${model.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`);
  return async (request) => {
    try {
      // No tools, no prefill, no temperature. Thinking is always on for Sonnet 5.6, so effort is set.
      // No fallback model on purpose: results are labelled with the one that was chosen.
      const message = await client.messages.create(
        {
          model,
          max_tokens: request.maxTokens,
          system: SYSTEM,
          messages: [{ role: "user", content: request.prompt }],
          output_config: { effort: request.effort, format: { type: "json_schema", schema: request.schema } },
        },
        { signal: request.signal, timeout: CALL_MS },
      );
      const { input_tokens, output_tokens } = message.usage;
      return {
        stopReason: message.stop_reason,
        text: message.content.map((block) => (block.type === "text" ? block.text : "")).join(""),
        model: message.model,
        host: "Anthropic",
        usd: (input_tokens * price.usdIn + output_tokens * price.usdOut) / 1e6,
        usdIsExact: false,
        tokens: { in: input_tokens, out: output_tokens },
      };
    } catch (error) {
      throw toAiError(error);
    }
  };
}

/** Looks the model up. Generates nothing, so it costs nothing. */
export async function anthropicReachable(key: string, model: string): Promise<boolean> {
  try {
    await makeClient(key).models.retrieve(model, null, { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}
