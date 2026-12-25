/**
 * For scripts run by hand, never for the site: loads .env.local, prints what
 * each call cost, and refuses any call that could go over --max-usd.
 */
import { AiError, type AiRequest, type Transport } from "./client";
import { ceiling, modelId, type Price } from "./models";
import { SYSTEM } from "./prompts";
import { makeTransport, readAccount } from "./provider";

export const DEFAULT_MAX_USD = 0.5;

/** Node reads the file itself. Nothing here looks at or prints what is in it. */
export function loadLocalEnv(): void {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // No such file. The missing key is reported by the caller.
  }
}

export function option(name: string, argv = process.argv): string | undefined {
  const at = argv.indexOf(`--${name}`);
  return at === -1 ? undefined : argv[at + 1];
}

/** The most one call can cost. Three characters a token is on the safe side. */
export function worstCase(request: AiRequest, price: Price): number {
  const input = (request.prompt.length + SYSTEM.length + JSON.stringify(request.schema).length) / 3 + 500;
  return (input * price.usdIn + request.maxTokens * price.usdOut) / 1e6;
}

/** One purse for a whole script. Money for calls that are still running is held back. */
export class Purse {
  spent = 0;
  held = 0;
  /** True once a call was refused. What follows is missing data, not a bad answer. */
  empty = false;
  constructor(readonly maxUsd: number) {
    if (!(maxUsd > 0)) throw new Error("--max-usd needs a number above 0");
  }
}

export type Meter = { transport: Transport; spent: () => number };

export function metered(inner: Transport, price: Price, purse: Purse, log: (line: string) => void): Meter {
  let mine = 0;
  const pay = (usd: number) => {
    mine += usd;
    purse.spent += usd;
  };
  return {
    spent: () => mine,
    transport: Object.assign(async (request: AiRequest) => {
      const worst = worstCase(request, price);
      if (purse.spent + purse.held + worst > purse.maxUsd) {
        purse.empty = true;
        log(`  stopped: ${request.name} could go over --max-usd ${purse.maxUsd}`);
        throw new AiError("RATE_LIMITED", `The script's own limit of $${purse.maxUsd} was reached.`);
      }
      purse.held += worst;
      const started = Date.now();
      try {
        const reply = await inner(request);
        const usd = reply.usd ?? worst;
        pay(usd);
        log(
          `  ${request.name}: $${usd.toFixed(5)}${reply.usdIsExact ? "" : " (estimate)"}, ` +
            `${reply.tokens?.in ?? "?"} in, ${reply.tokens?.out ?? "?"} out, ${reply.stopReason}, ${reply.host ?? "?"}. Total $${purse.spent.toFixed(4)}`,
        );
        return reply;
      } catch (error) {
        // A cut-off call may still be charged for what it had written. No host writes 400 tokens a second.
        const written = Math.min(request.maxTokens, ((Date.now() - started) / 1000) * 400);
        if (request.signal.aborted) pay(worstCase({ ...request, maxTokens: written }, price));
        log(`  ${request.name}: failed. Total up to $${purse.spent.toFixed(4)}`);
        throw error;
      } finally {
        purse.held -= worst;
      }
    }, { hasBackup: inner.hasBackup }),
  };
}

/** Null when there is no key. */
export function scriptMeter(model?: string): Meter | null {
  loadLocalEnv();
  const id = model ?? modelId();
  const account = readAccount(id);
  const inner = makeTransport(id, account);
  if (!account || !inner) return null;
  const given = option("max-usd");
  const purse = new Purse(given === undefined ? DEFAULT_MAX_USD : Number(given));
  console.error(`Using ${id} through ${account.via}, limit $${purse.maxUsd}`);
  return metered(inner, ceiling(id), purse, console.error);
}
