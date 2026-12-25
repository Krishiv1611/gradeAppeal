import { describe, expect, it, vi } from "vitest";
import { CheckEventSchema, type CheckEvent } from "@/lib/contract";
import { createLineReader, streamCheck, streamRepair } from "./stream";
import { CONTRADICTION } from "@/components/check/__fixtures__";

const START: CheckEvent = { type: "stage", stage: "find_examples", status: "start" };
const NOTE: CheckEvent = { type: "cannot_check", why: "Résumé – “discretion” 測試" };
const DONE: CheckEvent = { type: "done", model: "m", at: "2026-01-01T00:00:00Z", aiCalls: 1, ms: 5 };
const lines = (...events: unknown[]) => events.map((e) => `${JSON.stringify(e)}\n`).join("");

/** Sends the bytes in pieces of `size`, so lines and characters are cut anywhere. */
function reply(body: string, { size = 7, status = 200, breakAt = Infinity } = {}) {
  const bytes = new TextEncoder().encode(body);
  let at = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= breakAt) return controller.error(new Error("connection lost"));
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(at, at + size));
      at += size;
    },
  });
  return vi.fn<typeof fetch>(async () => new Response(stream, { status }));
}

async function collect(fetcher: typeof fetch, signal?: AbortSignal) {
  const events: CheckEvent[] = [];
  const end = await streamCheck("rules", { fetcher, signal, onEvent: (e) => events.push(e) });
  return { events, end };
}

describe("createLineReader", () => {
  it("joins a line that arrives in pieces", () => {
    const reader = createLineReader(CheckEventSchema);
    const text = lines(START);
    expect(reader.push(text.slice(0, 10))).toEqual([]);
    expect(reader.push(text.slice(10))).toEqual([{ ok: true, event: START }]);
  });
  it("reads several lines from one chunk, skipping blank ones and Windows endings", () => {
    const reader = createLineReader(CheckEventSchema);
    const out = reader.push(`${JSON.stringify(START)}\r\n\n${JSON.stringify(DONE)}\n`);
    expect(out).toEqual([{ ok: true, event: START }, { ok: true, event: DONE }]);
  });
  it("reads a last line with no newline, once", () => {
    const reader = createLineReader(CheckEventSchema);
    reader.push(JSON.stringify(DONE));
    expect(reader.flush()).toEqual([{ ok: true, event: DONE }]);
    expect(reader.flush()).toEqual([]);
  });
  it("rejects broken JSON and events outside the contract", () => {
    const reader = createLineReader(CheckEventSchema);
    const out = reader.push(`{oops\n${lines({ type: "stage", stage: "guessing", status: "start" })}`);
    expect(out.map((r) => r.ok)).toEqual([false, false]);
  });
});

describe("streamCheck", () => {
  it.each([1, 3, 64, 100_000])("gives the same events in chunks of %i bytes", async (size) => {
    const { events, end } = await collect(reply(lines(START, NOTE, DONE), { size }));
    expect(events).toEqual([START, NOTE, DONE]);
    expect(end).toEqual({ ok: true });
  });
  it("posts the text as JSON", async () => {
    const fetcher = reply(lines(DONE));
    await collect(fetcher);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("/api/check");
    expect(JSON.parse(String(init?.body))).toEqual({ text: "rules" });
  });
  it("reports the server's own error, whatever the status", async () => {
    const error = { type: "error", code: "NO_KEY", message: "no key" };
    const { events, end } = await collect(reply(lines(START, error), { status: 503 }));
    expect(events).toEqual([START]);
    expect(end).toEqual({ ok: false, aborted: false, failure: { code: "NO_KEY", message: "no key" } });
  });
  it.each([[429, "RATE_LIMITED"], [413, "TOO_LONG"], [500, "AI_DOWN"]])(
    "understands a %i page that isn't ours", async (status, code) => {
      const { end } = await collect(reply("<html>no</html>", { status }));
      expect(end).toMatchObject({ ok: false, failure: { code } });
    });
  it("never passes on a line that breaks the contract", async () => {
    const { events, end } = await collect(reply(lines(START, { type: "policy", policy: {} }, DONE)));
    expect(events).toEqual([START]);
    expect(end).toMatchObject({ failure: { code: "BAD_AI_OUTPUT" } });
  });
  it("notices a stream that stops before it is done", async () => {
    expect((await collect(reply(lines(START)))).end).toMatchObject({ failure: { code: "CUT_OFF" } });
    expect((await collect(reply(lines(START, DONE), { breakAt: 14 }))).end).toMatchObject({ failure: { code: "CUT_OFF" } });
  });
  it("reports an unreachable server", async () => {
    const { end } = await collect(vi.fn<typeof fetch>(async () => { throw new TypeError("fetch failed"); }));
    expect(end).toMatchObject({ failure: { code: "NETWORK" } });
  });
  it("treats stopping as a choice, not a failure", async () => {
    const stop = new AbortController();
    const fetcher = vi.fn<typeof fetch>(async () => { stop.abort(); throw new DOMException("x", "AbortError"); });
    expect((await collect(fetcher, stop.signal)).end).toEqual({ ok: false, aborted: true });
  });
});

describe("streamRepair", () => {
  it("counts a refused rewrite as a complete answer", async () => {
    const events: unknown[] = [];
    const end = await streamRepair(
      { text: "rules", finding: CONTRADICTION, choiceId: "rule" },
      { fetcher: reply(lines({ type: "not_fixed", reason: "still B-" })), onEvent: (e) => events.push(e) },
    );
    expect(end).toEqual({ ok: true });
    expect(events).toEqual([{ type: "not_fixed", reason: "still B-" }]);
  });
});
