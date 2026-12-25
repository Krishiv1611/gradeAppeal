/** Picks the way to the model from the keys that are set. Server only. A key is never printed or logged. */
import { anthropicReachable, anthropicTransport } from "./anthropic";
import type { AiRequest, Transport } from "./client";
import { BACKUP_MODEL, directName, modelId } from "./models";
import { isKeyShaped, OWN_KEY_HEADER } from "@/lib/client/own-key";
import { openRouterReach, openRouterTransport } from "./openrouter";

export type Account = { via: "anthropic" | "openrouter"; key: string; /** The visitor's own key. */ own?: boolean };

/** The Anthropic key is used only when the chosen model is a Claude model. */
export function readAccount(model: string = modelId()): Account | null {
  const direct = process.env.ANTHROPIC_API_KEY?.trim();
  if (direct && directName(model)) return { via: "anthropic", key: direct };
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

/** Null when there is no key for this model. The caller must say so, never invent a result. */
export function makeTransport(model: string = modelId(), account: Account | null = readAccount(model)): Transport | null {
  if (!account) return null;
  if (account.via === "openrouter") {
    const main = openRouterTransport(account.key, model, account.own);
    if (model === BACKUP_MODEL) return main;
    const backup = openRouterTransport(account.key, BACKUP_MODEL, account.own);
    return Object.assign((request: AiRequest) => (request.backup ? backup : main)(request), { hasBackup: true });
  }
  const name = directName(model);
  return name ? anthropicTransport(account.key, name) : null;
}

export type Reach = "ok" | "limit_reached" | "unreachable";

export async function reach(account: Account, model: string = modelId()): Promise<Reach> {
  if (account.via === "openrouter") return openRouterReach(account.key, model);
  return (await anthropicReachable(account.key, directName(model) ?? model)) ? "ok" : "unreachable";
}
