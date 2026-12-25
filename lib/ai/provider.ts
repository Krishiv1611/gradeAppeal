/** Picks the way to the model from the keys that are set. Server only. A key is never printed or logged. */
import { anthropicReachable, anthropicTransport } from "./anthropic";
import type { AiRequest, Transport } from "./client";
import { geminiReachable, geminiTransport } from "./gemini";
import { BACKUP_MODEL, directName, GEMINI_MODEL, modelId } from "./models";
import { isKeyShaped, OWN_KEY_HEADER } from "@/lib/client/own-key";
import { openRouterReach, openRouterTransport } from "./openrouter";

export type Account = { via: "anthropic" | "openrouter" | "gemini"; key: string; /** The visitor's own key. */ own?: boolean };

export const geminiKey = (): string | null => process.env.GEMINI_API_KEY?.trim() || null;

/** The Anthropic key is used only when the chosen model is a Claude model, and Google's only for Gemini. */
export function readAccount(model: string = modelId()): Account | null {
  const direct = process.env.ANTHROPIC_API_KEY?.trim();
  if (direct && directName(model)) return { via: "anthropic", key: direct };
  const google = geminiKey();
  if (google && model === GEMINI_MODEL) return { via: "gemini", key: google };
  const router = process.env.OPENROUTER_API_KEY?.trim();
  if (router) return { via: "openrouter", key: router };
  return null;
}

/**
 * The key a visitor sent with this one request, or null. It is used for that
 * request only, and never printed, logged or kept. "bad" if it can't be a key.
 */
export function readOwnAccount(request: Request): Account | "bad" | null {
  const key = request.headers.get(OWN_KEY_HEADER)?.trim();
  if (!key) return null;
  return isKeyShaped(key) ? { via: "openrouter", key, own: true } : "bad";
}

/**
 * Null when there is no key for this model. The caller must say so, never invent a result.
 * `gemini` is false for a visitor Google's terms leave out.
 */
export function makeTransport(model: string = modelId(), account: Account | null = readAccount(model), gemini = false): Transport | null {
  if (!account) return null;
  if (account.via === "gemini") return geminiTransport(account.key);
  if (account.via === "openrouter") {
    const main = openRouterTransport(account.key, model, account.own);
    if (model === BACKUP_MODEL) return main;
    // Someone who brought an OpenRouter key chose OpenRouter. Their text goes nowhere else.
    const google = gemini && !account.own ? geminiKey() : null;
    const backup = google ? geminiTransport(google) : openRouterTransport(account.key, BACKUP_MODEL, account.own);
    return Object.assign((request: AiRequest) => (request.backup ? backup : main)(request), { hasBackup: true, backupPaysItself: google !== null });
  }
  const name = directName(model);
  return name ? anthropicTransport(account.key, name) : null;
}

export type Reach = "ok" | "limit_reached" | "unreachable";

export async function reach(account: Account, model: string = modelId()): Promise<Reach> {
  if (account.via === "gemini") return (await geminiReachable(account.key)) ? "ok" : "unreachable";
  if (account.via === "openrouter") return openRouterReach(account.key, model);
  return (await anthropicReachable(account.key, directName(model) ?? model)) ? "ok" : "unreachable";
}
