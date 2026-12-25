/**
 * One session per check or repair. It counts every call, stops hard at the
 * limit, times each call and the whole run, and retries a bad answer.
 *
 * The transport is injected, so tests run with a fake model and no key.
 */
import { MAX_AI_CALLS_PER_CHECK, type CallLog, type ErrorCode } from "@/lib/contract";
import { modelId } from "./models";

/** The routes allow 200 s. Stop earlier, so the last event still gets out. */
export const TOTAL_MS = 190_000;
/** Four calls in a row, two for each try of a repair, still fit in the total. */
export const CALL_MS = 45_000;

export type Effort = "low" | "medium" | "high";
export type JsonSchema = Record<string, unknown>;

export type AiRequest = {
  name: string;
  prompt: string;
  schema: JsonSchema;
  effort: Effort;
  maxTokens: number;
  signal: AbortSignal;
  /** Ask the second model instead of the first. */
  backup?: boolean;
};
/** `model` is what the provider says it ran. Results are labelled with it. */
export type AiReply = {
  stopReason: string | null;
  text: string;
  model?: string;
  /** Who ran the model. It saw the text. */
  host?: string;
  /** What the call cost. Exact if the provider said so, otherwise worked out from the tokens. */
  usd?: number;
  usdIsExact?: boolean;
  tokens?: { in: number; out: number };
};
export type Transport = ((request: AiRequest) => Promise<AiReply>) & {
  hasBackup?: boolean;
  /** The second model has its own account, so it can answer when the first one's credit is gone. */
  backupPaysItself?: boolean;
};

export type AiErrorCode = Extract<ErrorCode, "AI_DOWN" | "BAD_KEY" | "RATE_LIMITED" | "BAD_AI_OUTPUT"> | "STOPPED";

/** `message` is safe to show: it never contains pasted text, a key or a raw provider error. */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    readonly transient = false,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export const SAY = {
  down: "The AI isn't answering right now. Nothing was checked. Your text is still here, so try again in a minute.",
  slow: "The AI took too long to answer. Try again in a minute.",
  spent: "The AI is unavailable: the limit for live checks has been reached. Your text is still here, and the saved examples still work.",
  busy: "Too many checks are running right now. Try again in a minute.",
  bad: "The AI's answer didn't hold together, twice, so we threw it away. Try again.",
  declined: "The AI declined to read this text.",
  limit: "This text needs more AI calls than one check allows.",
  badKey: "OpenRouter didn't accept your key. Nothing was checked.",
  ownSpent: "Your OpenRouter key has no credit left, or has reached its limit.",
  noKey: "This copy of Grade Appeal has no AI key, so it can't check new rules. The samples still work.",
} as const;

/** Thrown by a parser when the answer has the right shape but can't be trusted. */
export class BadOutput extends Error {}

export type Ask = <T>(spec: {
  name: string;
  prompt: string;
  schema: JsonSchema;
  effort: Effort;
  maxTokens: number;
  /** Lets the caller drop this call, for example once two others agree. */
  signal?: AbortSignal;
  /** `last` is true from the second try on, so a parser may drop a bad item instead of the whole answer. */
  parse: (raw: unknown, last: boolean) => T;
}) => Promise<T>;

export type SessionOptions = {
  signal?: AbortSignal;
  maxCalls?: number;
  totalMs?: number;
  callMs?: number;
  retryDelayMs?: number;
};

/** Rejects as soon as the signal fires, even if the transport ignores it. */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) {
      work.catch(() => {});
      return stop();
    }
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

export class Session {
  private used = 0;
  /** How every call went. Names and times only, never any text. */
  readonly log: CallLog[] = [];
  private readonly models = new Set<string>();
  /** The first model's credit is gone, so later calls start with the second. */
  private broke = false;
  private readonly own = new AbortController();
  private readonly signal: AbortSignal;
  private readonly maxCalls: number;
  private readonly callMs: number;
  private readonly retryDelayMs: number;

  constructor(
    private readonly transport: Transport,
    private readonly options: SessionOptions = {},
  ) {
    this.maxCalls = Math.min(options.maxCalls ?? MAX_AI_CALLS_PER_CHECK, MAX_AI_CALLS_PER_CHECK);
    this.callMs = options.callMs ?? CALL_MS;
    this.retryDelayMs = options.retryDelayMs ?? 700;
    this.signal = AbortSignal.any([
      this.own.signal,
      AbortSignal.timeout(options.totalMs ?? TOTAL_MS),
      ...(options.signal ? [options.signal] : []),
    ]);
  }

  get calls(): number {
    return this.used;
  }

  /** Every model that really answered: "a", or "a + b" if the second one had to step in. */
  get model(): string {
    return [...this.models].join(" + ") || modelId();
  }

  /** True when the visitor left or `stop` was called. Nobody is waiting for more events. */
  get stopped(): boolean {
    return this.own.signal.aborted || this.options.signal?.aborted === true;
  }

  stop(): void {
    this.own.abort();
  }

  /** An `ask` with its own share of the calls, so one stage can't starve another. */
  share(max: number): Ask {
    let mine = 0;
    return (spec) =>
      this.run(spec, () => {
        if (mine >= max) return false;
        mine += 1;
        return true;
      });
  }

  readonly ask: Ask = (spec) => this.run(spec, () => true);

  /**
   * Two tries with the first model, then one with the second if there is one. If
   * the first model is down or too slow, it isn't asked twice.
   */
  private async run<T>(spec: Parameters<Ask>[0], allowed: () => boolean): Promise<T> {
    const signal = spec.signal ? AbortSignal.any([this.signal, spec.signal]) : this.signal;
    const hasBackup = this.transport.hasBackup === true;
    let room = spec.maxTokens;
    let backup = this.broke;
    for (let attempt = 1; ; attempt += 1) {
      if (signal.aborted) throw this.abortError(spec.signal);
      if (this.used >= this.maxCalls || !allowed()) {
        throw new AiError("BAD_AI_OUTPUT", attempt === 1 ? SAY.limit : SAY.bad);
      }
      this.used += 1;
      const final = attempt >= 2 && (backup || !hasBackup);
      /** The second model is still there to ask. */
      const other = hasBackup && !backup;

      const began = Date.now();
      const note = (end: string, reply?: AiReply) =>
        this.log.push({ call: spec.name, ms: Date.now() - began, end, ...(backup ? { backup } : {}), ...(reply?.tokens ? { tokensOut: reply.tokens.out } : {}) });
      let reply: AiReply;
      try {
        const timed = AbortSignal.any([signal, AbortSignal.timeout(this.callMs)]);
        reply = await untilAborted(
          this.transport({
            name: spec.name,
            prompt: spec.prompt,
            schema: spec.schema,
            effort: spec.effort,
            maxTokens: room,
            signal: timed,
            ...(backup ? { backup } : {}),
          }),
          timed,
        );
      } catch (error) {
        note(signal.aborted ? "dropped" : error instanceof AiError ? error.code : "too slow");
        if (signal.aborted) throw this.abortError(spec.signal);
        const known = error instanceof AiError ? error : new AiError("AI_DOWN", SAY.slow, true);
        // No credit left. The second model helps only if it has an account of its own.
        const spent = (known.code === "RATE_LIMITED" && !known.transient) || known.code === "BAD_KEY";
        if (spent && other && this.transport.backupPaysItself) this.broke = backup = true;
        else if (final || spent || (!other && !known.transient)) throw known;
        else if (other) backup = true;
        else await this.pause(Math.min(known.retryAfterMs ?? this.retryDelayMs, 10_000));
        continue;
      }

      if (reply.model) this.models.add(reply.model);
      // max_tokens, schema_enforcement_failed and anything new: the text can't be trusted.
      if (reply.stopReason === "end_turn") {
        try {
          const value = spec.parse(JSON.parse(reply.text), attempt >= 2) as T;
          note("ok", reply);
          return value;
        } catch (error) {
          note(error instanceof BadOutput ? `refused: ${error.message}` : error instanceof SyntaxError ? "broken JSON" : "wrong shape", reply);
          // Broken JSON, wrong shape or an untrustworthy quote. Never logged: it may hold pasted text.
        }
      } else note(reply.stopReason ?? "unknown", reply);
      if (reply.stopReason === "refusal") {
        if (final || !other) throw new AiError("BAD_AI_OUTPUT", SAY.declined);
        backup = true;
        continue;
      } else if (reply.stopReason === "max_tokens") room *= 2;
      if (final) throw new AiError("BAD_AI_OUTPUT", SAY.bad);
      if (attempt >= 2) backup = true;
    }
  }

  private abortError(dropped?: AbortSignal): AiError {
    return this.stopped || dropped?.aborted ? new AiError("STOPPED", "Stopped.") : new AiError("AI_DOWN", SAY.slow);
  }

  private async pause(ms: number): Promise<void> {
    await untilAborted(new Promise((r) => setTimeout(r, ms)), this.signal).catch(() => {});
  }
}
