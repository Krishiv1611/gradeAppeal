/**
 * One session per check or repair. It counts every call, stops hard at the
 * limit, times each call and the whole run, and retries a bad answer once.
 *
 * The transport is injected, so tests run with a fake model and no key.
 */
import { MAX_AI_CALLS_PER_CHECK, type ErrorCode } from "@/lib/contract";

/** The only model the prompts were tested with. */
export const MODEL = "claude-sonnet-5-6";

/** The routes allow 120 s. Stop earlier, so the last event still gets out. */
export const TOTAL_MS = 110_000;
export const CALL_MS = 50_000;

export type Effort = "low" | "medium" | "high";
export type JsonSchema = Record<string, unknown>;

export type AiRequest = {
  name: string;
  prompt: string;
  schema: JsonSchema;
  effort: Effort;
  maxTokens: number;
  signal: AbortSignal;
};
/** `model` is what the provider says it ran. Results are labelled with it. */
export type AiReply = { stopReason: string | null; text: string; model?: string };
export type Transport = (request: AiRequest) => Promise<AiReply>;

export type AiErrorCode = Extract<ErrorCode, "AI_DOWN" | "RATE_LIMITED" | "BAD_AI_OUTPUT"> | "STOPPED";

/** `message` is safe to show: it never contains pasted text, a key or a raw provider error. */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    readonly transient = false,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export const SAY = {
  down: "The AI isn't answering right now. Nothing was checked. Your text is still here, so try again in a minute.",
  slow: "The AI took too long to answer. Try again in a minute.",
  busy: "Too many checks are running right now. Try again in a minute.",
  bad: "The AI's answer didn't hold together, twice, so we threw it away. Try again.",
  declined: "The AI declined to read this text.",
  limit: "This text needs more AI calls than one check allows.",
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
  /** `last` is true on the final attempt, so a parser may drop a bad item instead of the whole answer. */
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
  private reported: string | undefined;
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

  get model(): string {
    return this.reported ?? MODEL;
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

  private async run<T>(spec: Parameters<Ask>[0], allowed: () => boolean): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const last = attempt === 1;
      if (this.signal.aborted) throw this.abortError();
      if (this.used >= this.maxCalls || !allowed()) {
        throw attempt === 0 ? new AiError("BAD_AI_OUTPUT", SAY.limit) : new AiError("BAD_AI_OUTPUT", SAY.bad);
      }
      this.used += 1;

      let reply: AiReply;
      try {
        const signal = AbortSignal.any([this.signal, AbortSignal.timeout(this.callMs)]);
        reply = await untilAborted(
          this.transport({
            name: spec.name,
            prompt: spec.prompt,
            schema: spec.schema,
            effort: spec.effort,
            // A second try after running out of room needs more room.
            maxTokens: spec.maxTokens * (attempt + 1),
            signal,
          }),
          signal,
        );
      } catch (error) {
        if (this.signal.aborted) throw this.abortError();
        const known = error instanceof AiError ? error : new AiError("AI_DOWN", SAY.slow, true);
        if (last || !known.transient) throw known;
        await this.pause();
        continue;
      }

      this.reported = reply.model ?? this.reported;
      if (reply.stopReason === "refusal") throw new AiError("BAD_AI_OUTPUT", SAY.declined);
      // max_tokens, schema_enforcement_failed and anything new: the text can't be trusted.
      if (reply.stopReason !== "end_turn") continue;
      try {
        return spec.parse(JSON.parse(reply.text), last) as T;
      } catch {
        // Broken JSON, wrong shape or an untrustworthy quote. Never logged: it may hold pasted text.
      }
    }
    throw new AiError("BAD_AI_OUTPUT", SAY.bad);
  }

  private abortError(): AiError {
    return this.stopped ? new AiError("STOPPED", "Stopped.") : new AiError("AI_DOWN", SAY.slow);
  }

  private async pause(): Promise<void> {
    await untilAborted(new Promise((r) => setTimeout(r, this.retryDelayMs)), this.signal).catch(() => {});
  }
}
