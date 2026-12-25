/**
 * Google's Gemini API, straight from Google, through its chat completions endpoint.
 * On a free key Google may use the text to improve its products, and people may read it.
 * Docs: https://ai.google.dev/gemini-api/docs/openai, terms: https://ai.google.dev/gemini-api/terms
 */
import type { AiRequest, Transport } from "./client";
import { ceiling, GEMINI_MODEL } from "./models";
import { chatTransport } from "./openrouter";
import { SYSTEM } from "./prompts";

const API = "https://generativelanguage.googleapis.com/v1beta/openai";
const NAME = GEMINI_MODEL.replace("google/", "");

const toBody = (request: AiRequest) => ({
  model: NAME,
  messages: [
    { role: "system", content: SYSTEM },
    { role: "user", content: request.prompt },
  ],
  max_tokens: request.maxTokens,
  reasoning_effort: request.effort,
  response_format: { type: "json_schema", json_schema: { name: request.name, strict: true, schema: request.schema } },
});

export function geminiTransport(key: string): Transport {
  const ask = chatTransport(`${API}/chat/completions`, key, GEMINI_MODEL, toBody);
  const { usdIn, usdOut } = ceiling(GEMINI_MODEL);
  return async (request) => {
    const reply = await ask(request);
    // What a paid key would be charged. Google doesn't say, and a free key pays nothing.
    const usd = reply.tokens && (reply.tokens.in * usdIn + reply.tokens.out * usdOut) / 1e6;
    return { ...reply, host: "Google", usd };
  };
}

/** Looks the model up. Generates nothing. */
export async function geminiReachable(key: string): Promise<boolean> {
  try {
    const found = await fetch(`${API}/models/${NAME}`, {
      headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000), cache: "no-store",
    });
    return found.ok;
  } catch {
    return false;
  }
}

/** Google's terms allow only paid keys for people in the EEA, Switzerland and the UK. */
const PAID_ONLY = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE CH GB".split(" "),
);

/** Vercel says where a visitor is. If it can't, they don't get Gemini. */
export const geminiAllowed = (request: Request): boolean => {
  const country = request.headers.get("x-vercel-ip-country");
  return country !== null && !PAID_ONLY.has(country);
};
