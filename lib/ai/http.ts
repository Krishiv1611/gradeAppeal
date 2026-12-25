/** What the two streaming routes share: reading a body safely, streaming lines, a small brake. */
import type { ErrorCode } from "@/lib/contract";

const STATUS: Partial<Record<ErrorCode, number>> = {
  BAD_REQUEST: 400,
  EMPTY: 400,
  TOO_LONG: 413,
  RATE_LIMITED: 429,
  BAD_KEY: 401,
};

const HEADERS = {
  "content-type": "application/x-ndjson; charset=utf-8",
  // no-transform and x-accel-buffering stop proxies from holding lines back.
  "cache-control": "no-store, no-transform",
  "x-accel-buffering": "no",
};

/** One error event, in the same format as a stream, so the page has one way to read answers. */
export function errorResponse(code: ErrorCode, message: string): Response {
  return new Response(`${JSON.stringify({ type: "error", code, message })}\n`, {
    status: STATUS[code] ?? 503,
    headers: HEADERS,
  });
}

/** Stops reading once the body is over the limit, whatever its headers claim. */
export async function readJson(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; value: unknown } | { ok: false; tooBig: boolean }> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, tooBig: false };
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, tooBig: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { ok: true, value: JSON.parse(text + decoder.decode()) };
  } catch {
    return { ok: false, tooBig: false };
  }
}

/**
 * Sends each event as one line, the moment it exists. If the visitor leaves,
 * the signal given to `run` fires, which cancels the AI calls.
 */
export function streamEvents<E extends { type: string }>(
  request: Request,
  run: (emit: (event: E) => void, signal: AbortSignal) => Promise<void>,
): Response {
  const gone = new AbortController();
  const signal = AbortSignal.any([gone.signal, request.signal]);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        await run(send, signal);
      } catch (error) {
        // The name only. A message could contain someone's pasted text.
        console.error("stream failed:", error instanceof Error ? error.name : "unknown");
        send({ type: "error", code: "AI_DOWN", message: "Something went wrong on our side. Your text is still here, so try again." });
      } finally {
        if (!gone.signal.aborted) controller.close();
      }
    },
    cancel() {
      gone.abort();
    },
  });
  return new Response(body, { headers: HEADERS });
}

/**
 * A best-effort brake, per server instance and forgotten on restart. It is only
 * a second layer: the real limits are the Vercel firewall rule on /api/* and the
 * hard spending cap at the AI provider.
 */
export function createLimiter({ max, windowMs, now = Date.now }: { max: number; windowMs: number; now?: () => number }) {
  const visits = new Map<string, number[]>();
  return (key: string): boolean => {
    const since = now() - windowMs;
    if (visits.size > 5_000) {
      for (const [k, times] of visits) if ((times.at(-1) ?? 0) <= since) visits.delete(k);
    }
    const recent = (visits.get(key) ?? []).filter((t) => t > since);
    const allowed = recent.length < max;
    if (allowed) recent.push(now());
    visits.set(key, recent);
    return allowed;
  };
}

/**
 * A teacher's one tap on "Who should pay?" sends two repairs at once. Together
 * they count as one visit, and a pair is never split: the partner of an allowed
 * repair always gets in, once.
 */
export function createPairs(allow: (key: string) => boolean, { windowMs = 60_000, now = Date.now } = {}) {
  const waiting = new Map<string, { half: string; at: number }>();
  return (visitor: string, pair: string, half: string): boolean => {
    for (const [k, w] of waiting) if (now() - w.at > windowMs) waiting.delete(k);
    const key = `${visitor}\u0000${pair}`;
    const partner = waiting.get(key);
    if (partner && partner.half !== half) {
      waiting.delete(key);
      return true;
    }
    if (!allow(visitor)) return false;
    waiting.set(key, { half, at: now() });
    return true;
  };
}

/** Checks and repairs share one allowance per visitor. */
export const allowVisitor = createLimiter({ max: 10, windowMs: 10 * 60_000 });
export const allowRepairPair = createPairs(allowVisitor);

export function visitorKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export const TOO_MANY = "That's a lot of checks in a short time. Wait a few minutes and try again.";
