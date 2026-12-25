/**
 * Reads the newline-delimited JSON that /api/check and /api/repair send.
 *
 * Every line is validated against the contract. A line that does not match is
 * a failure, never something to guess at.
 */
import type { z } from "zod";
import {
  CheckEventSchema,
  RepairEventSchema,
  type CheckEvent,
  type ErrorCode,
  type RepairEvent,
  type RepairRequest,
} from "@/lib/contract";
import { OWN_KEY_HEADER, ownKey } from "./own-key";

export type Failure = {
  /** NETWORK: never reached the server. CUT_OFF: the answer stopped half way. */
  code: ErrorCode | "NETWORK" | "CUT_OFF";
  message?: string;
};

/** How a stream ended. `aborted` is the person's own choice, so it is not a failure. */
export type StreamEnd = { ok: true } | { ok: false; aborted: true } | { ok: false; aborted: false; failure: Failure };

type LineResult<T> = { ok: true; event: T } | { ok: false; line: string };

/** Turns text chunks, cut anywhere, into validated events. */
export function createLineReader<T>(schema: z.ZodType<T>) {
  let rest = "";

  function parse(line: string): LineResult<T> | null {
    const trimmed = line.trim();
    if (trimmed === "") return null;
    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch {
      return { ok: false, line: trimmed };
    }
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, event: parsed.data } : { ok: false, line: trimmed };
  }

  return {
    push(chunk: string): LineResult<T>[] {
      rest += chunk;
      const lines = rest.split("\n");
      rest = lines.pop() ?? "";
      return lines.map(parse).filter((r) => r !== null);
    },
    /** The last line may arrive without a newline. */
    flush(): LineResult<T>[] {
      const last = parse(rest);
      rest = "";
      return last ? [last] : [];
    },
  };
}

type StreamOptions<T> = {
  signal?: AbortSignal;
  onEvent: (event: T) => void;
  fetcher?: typeof fetch;
};

const BY_STATUS: Record<number, ErrorCode> = {
  400: "BAD_REQUEST",
  401: "BAD_KEY",
  413: "TOO_LONG",
  429: "RATE_LIMITED",
};

async function postNdjson<T extends { type: string }>(
  url: string,
  body: unknown,
  schema: z.ZodType<T>,
  isLast: (event: T) => boolean,
  { signal, onEvent, fetcher = fetch }: StreamOptions<T>,
): Promise<StreamEnd> {
  const aborted: StreamEnd = { ok: false, aborted: true };
  const fail = (failure: Failure): StreamEnd => ({ ok: false, aborted: false, failure });

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/x-ndjson",
        ...(ownKey.get() ? { [OWN_KEY_HEADER]: ownKey.get() } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    return signal?.aborted ? aborted : fail({ code: "NETWORK" });
  }

  const reader = response.body?.getReader();
  if (!reader) return fail({ code: BY_STATUS[response.status] ?? "CUT_OFF" });

  const decoder = new TextDecoder();
  const lines = createLineReader(schema);
  let finished = false;
  let reported: Failure | null = null;
  let unreadable = false;

  const take = (results: LineResult<T>[]) => {
    for (const result of results) {
      if (!result.ok) {
        unreadable = true;
        return;
      }
      const event = result.event as T & { code?: ErrorCode; message?: string };
      if (event.type === "error" && event.code) {
        reported = { code: event.code, message: event.message };
        return;
      }
      if (isLast(event)) finished = true;
      onEvent(event);
    }
  };

  try {
    while (!reported && !unreadable) {
      const { done, value } = await reader.read();
      if (signal?.aborted) return aborted;
      if (done) {
        take(lines.push(decoder.decode()));
        if (!reported && !unreadable) take(lines.flush());
        break;
      }
      take(lines.push(decoder.decode(value, { stream: true })));
    }
  } catch {
    if (signal?.aborted) return aborted;
    return finished ? { ok: true } : fail({ code: "CUT_OFF" });
  } finally {
    // Frees the connection when we stop early. Nothing to do if it is already closed.
    reader.cancel().catch(() => {});
  }

  if (reported) return fail(reported);
  // A proxy or crash page is not our format, so go by the status instead.
  if (!response.ok) return fail({ code: BY_STATUS[response.status] ?? "AI_DOWN" });
  if (unreadable) return fail({ code: "BAD_AI_OUTPUT" });
  return finished ? { ok: true } : fail({ code: "CUT_OFF" });
}

export function streamCheck(text: string, options: StreamOptions<CheckEvent>): Promise<StreamEnd> {
  return postNdjson("/api/check", { text }, CheckEventSchema, (e) => e.type === "done", options);
}

export function streamRepair(request: RepairRequest, options: StreamOptions<RepairEvent>): Promise<StreamEnd> {
  return postNdjson(
    "/api/repair",
    request,
    RepairEventSchema,
    (e) => e.type === "done" || e.type === "fixed" || e.type === "not_fixed",
    options,
  );
}
