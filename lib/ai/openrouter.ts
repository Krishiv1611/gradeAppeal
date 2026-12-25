/**
 * Any vendor's model through OpenRouter's chat completions, with a strict schema.
 * Whatever a host promises about schemas, the parsers' own checks are the real gate.
 * Docs: https://openrouter.ai/docs/guides/features/structured-outputs
 */
import { z } from "zod";
import { AiError, CALL_MS, SAY, type AiRequest, type Transport } from "./client";
import { ceiling, HOSTS, isModel } from "./models";
import { SYSTEM } from "./prompts";

const API = "https://openrouter.ai/api/v1";

/** Which hosts may see the text. */
function routing(model: string) {
  const { usdIn, usdOut } = ceiling(model);
  return {
    // A host that ignores the schema, or that keeps what people paste, is not used.
    require_parameters: true,
    data_collection: "deny",
    max_price: { prompt: usdIn, completion: usdOut },
    // Someone is waiting for the answer.
    sort: "throughput",
    ...(model.startsWith("anthropic/") ? { only: ["anthropic"] } : HOSTS[model] ? { only: HOSTS[model] } : {}),
  };
}

const Reply = z.object({
  model: z.string(),
  provider: z.string().optional(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({ content: z.string().nullish(), refusal: z.string().nullish() }),
      }),
    )
    .min(1),
  usage: z
    .object({ prompt_tokens: z.number(), completion_tokens: z.number(), cost: z.number().nullish() })
    .nullish(),
});

const STOP: Record<string, string> = { stop: "end_turn", length: "max_tokens", content_filter: "refusal" };

/** Only the status and OpenRouter's own category are read. Its message could repeat pasted text. */
function toAiError(status: number, body: string, retryAfter: string | null, own: boolean): AiError {
  if (status === 401 && own) return new AiError("BAD_KEY", SAY.badKey);
  const limit = /"limit_source":\s*"(\w+)"/.exec(body)?.[1];
  const wait = Number(retryAfter);
  const retryAfterMs = Number.isFinite(wait) && wait > 0 ? wait * 1_000 : undefined;
  // Several calls at once can fill the in-flight budget for a moment.
  if (limit === "openrouter_in_flight_budget") return new AiError("RATE_LIMITED", SAY.busy, true, retryAfterMs);
  // No credit, or the key's own limit is spent. Trying again won't help.
  if (status === 402 || (status === 403 && limit)) return new AiError(own ? "BAD_KEY" : "RATE_LIMITED", own ? SAY.ownSpent : SAY.spent);
  // Google's free allowance for the day. It comes back at midnight Pacific time.
  if (status === 429 && /PerDay/.test(body)) return new AiError("RATE_LIMITED", SAY.spent);
  if (status === 429) return new AiError("RATE_LIMITED", SAY.busy, true, retryAfterMs);
  if (status === 408 || status >= 500) return new AiError("AI_DOWN", SAY.down, true, retryAfterMs);
  return new AiError("AI_DOWN", SAY.down);
}

export function requestBody(model: string, request: AiRequest) {
  return {
    model,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: request.prompt },
    ],
    max_tokens: request.maxTokens,
    reasoning: { effort: request.effort, exclude: true },
    response_format: {
      type: "json_schema",
      json_schema: { name: request.name, strict: true, schema: request.schema },
    },
    provider: routing(model),
  };
}

/** `own` is true for a visitor's own key, so that they hear what is wrong with it. */
export function openRouterTransport(key: string, model: string, own = false): Transport {
  return chatTransport(`${API}/chat/completions`, key, model, (request) => requestBody(model, request), own);
}

/** One call to anything that speaks chat completions. */
export function chatTransport(url: string, key: string, model: string, toBody: (request: AiRequest) => object, own = false): Transport {
  return async (request) => {
    let response: Response;
    let body: string;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify(toBody(request)),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(CALL_MS)]),
        cache: "no-store",
      });
      body = await response.text();
    } catch {
      throw new AiError("AI_DOWN", SAY.down, true);
    }
    if (!response.ok) throw toAiError(response.status, body, response.headers.get("retry-after"), own);

    let json: unknown = null;
    try {
      json = JSON.parse(body);
    } catch {
      // Falls through: an unreadable reply is an outage, not an answer.
    }
    // A host can fail after OpenRouter has already said 200.
    const failed = z.object({ error: z.object({ code: z.number() }) }).safeParse(json);
    if (failed.success) throw toAiError(failed.data.error.code, body, null, own);
    const parsed = Reply.safeParse(json);
    const choice = parsed.data?.choices[0];
    if (!parsed.success || !choice) throw new AiError("AI_DOWN", SAY.down, true);
    const { model: served, provider, usage } = parsed.data;
    if (!isModel(served, model)) throw new AiError("AI_DOWN", "A different AI model answered, so we threw the answer away.");

    const reason = choice.finish_reason ?? "unknown";
    return {
      stopReason: choice.message.refusal ? "refusal" : (STOP[reason] ?? reason),
      // Some models wrap JSON in a code fence whatever the schema says.
      text: (choice.message.content ?? "").trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/, "$1"),
      model: served,
      host: provider,
      usd: usage?.cost ?? undefined,
      usdIsExact: typeof usage?.cost === "number",
      tokens: usage ? { in: usage.prompt_tokens, out: usage.completion_tokens } : undefined,
    };
  };
}

/** Asks about the key and the model. Generates nothing, so it costs nothing. */
export async function openRouterReach(key: string, model: string): Promise<"ok" | "limit_reached" | "unreachable"> {
  const ask = (path: string, headers?: Record<string, string>) =>
    fetch(`${API}/${path}`, { headers, signal: AbortSignal.timeout(5_000), cache: "no-store" });
  try {
    const [account, known] = await Promise.all([
      ask("key", { authorization: `Bearer ${key}` }),
      ask(`models/${model}/endpoints`),
    ]);
    if (account.status === 402) return "limit_reached";
    if (!account.ok || !known.ok) return "unreachable";
    const { data } = (await account.json()) as { data?: { limit_remaining?: number | null } };
    return typeof data?.limit_remaining === "number" && data.limit_remaining <= 0 ? "limit_reached" : "ok";
  } catch {
    return "unreachable";
  }
}
