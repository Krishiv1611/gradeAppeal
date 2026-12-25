/** The real transport. The only file that talks to the provider. Server only. */
import Anthropic from "@anthropic-ai/sdk";
import { AiError, CALL_MS, MODEL, SAY, type Transport } from "./client";
import { SYSTEM } from "./prompts";

export function readKey(): string | null {
  return process.env.ANTHROPIC_API_KEY?.trim() || null;
}

function makeClient(key: string): Anthropic {
  // The session retries and counts every call itself. Hidden SDK retries would break the limit.
  return new Anthropic({ apiKey: key, maxRetries: 0 });
}

function toAiError(error: unknown): unknown {
  if (error instanceof Anthropic.RateLimitError) return new AiError("RATE_LIMITED", SAY.busy, true);
  if (error instanceof Anthropic.APIConnectionError) return new AiError("AI_DOWN", SAY.down, true);
  if (error instanceof Anthropic.InternalServerError) return new AiError("AI_DOWN", SAY.down, true);
  // Bad key, no credit, unknown model, rejected request: trying again won't help.
  if (error instanceof Anthropic.APIError) return new AiError("AI_DOWN", SAY.down);
  return error;
}

/** Null when there is no key. The caller must say so, never invent a result. */
export function anthropicTransport(key: string | null = readKey()): Transport | null {
  if (!key) return null;
  const client = makeClient(key);
  return async (request) => {
    try {
      // No tools, no prefill, no temperature. Thinking is always on for this model, so effort is set.
      // No fallback model on purpose: only this model was tested, and results are labelled with it.
      const message = await client.messages.create(
        {
          model: MODEL,
          max_tokens: request.maxTokens,
          system: SYSTEM,
          messages: [{ role: "user", content: request.prompt }],
          output_config: {
            effort: request.effort,
            format: { type: "json_schema", schema: request.schema },
          },
        },
        { signal: request.signal, timeout: CALL_MS },
      );
      const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      return { stopReason: message.stop_reason, text, model: message.model };
    } catch (error) {
      throw toAiError(error);
    }
  };
}

/** Looks the model up. Generates nothing, so it costs no tokens. */
export async function modelReachable(key: string): Promise<boolean> {
  try {
    await makeClient(key).models.retrieve(MODEL, null, { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}
