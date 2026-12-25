import { describe, expect, it } from "vitest";
import { MAX_AI_CALLS_PER_CHECK } from "@/lib/contract";
import { AiError, BadOutput, Session, type Ask } from "./client";
import { fakeModel, stop } from "./fake";

const spec = {
  name: "x", prompt: "p", schema: {}, effort: "low" as const, maxTokens: 100,
  parse: (raw: unknown) => (raw as { n: number }).n,
};
const fast = { retryDelayMs: 0 };

describe("Session", () => {
  it("returns a good answer after one call", async () => {
    const s = new Session(fakeModel({ x: [{ n: 1 }] }).transport, fast);
    await expect(s.ask(spec)).resolves.toBe(1);
    expect(s.calls).toBe(1);
  });

  it.each([
    ["broken JSON", stop("end_turn", '{"n":')],
    ["a failed schema", stop("schema_enforcement_failed", '{"n":5}')],
    ["running out of room", stop("max_tokens", '{"n":5}')],
    ["an unknown stop reason", stop("something_new", '{"n":5}')],
  ])("retries %s once, then uses the good answer", async (_, bad) => {
    const model = fakeModel({ x: [bad, { n: 2 }] });
    const s = new Session(model.transport, fast);
    await expect(s.ask(spec)).resolves.toBe(2);
    expect(s.calls).toBe(2);
    // Only running out of room earns more room.
    expect(model.seen[1]?.maxTokens).toBe(bad.stopReason === "max_tokens" ? 200 : 100);
  });

  it("gives up after two bad answers", async () => {
    const s = new Session(fakeModel({ x: [stop("end_turn", "no")] }).transport, fast);
    await expect(s.ask(spec)).rejects.toMatchObject({ code: "BAD_AI_OUTPUT" });
    expect(s.calls).toBe(2);
  });

  it("tells the parser which try is the last", async () => {
    const tries: boolean[] = [];
    const s = new Session(fakeModel({ x: [{}] }).transport, fast);
    const parse = (_: unknown, last: boolean) => { tries.push(last); throw new BadOutput("no"); };
    await expect(s.ask({ ...spec, parse })).rejects.toBeInstanceOf(AiError);
    expect(tries).toEqual([false, true]);
  });

  it("does not retry a refusal", async () => {
    const s = new Session(fakeModel({ x: [stop("refusal")] }).transport, fast);
    await expect(s.ask(spec)).rejects.toMatchObject({ code: "BAD_AI_OUTPUT", message: expect.stringContaining("declined") });
    expect(s.calls).toBe(1);
  });

  it("retries a passing outage once, but not a rejected key", async () => {
    const flaky = new Session(fakeModel({ x: [new AiError("AI_DOWN", "", true), { n: 3 }] }).transport, fast);
    await expect(flaky.ask(spec)).resolves.toBe(3);
    const refused = new Session(fakeModel({ x: [new AiError("AI_DOWN", "")] }).transport, fast);
    await expect(refused.ask(spec)).rejects.toMatchObject({ code: "AI_DOWN" });
    expect(refused.calls).toBe(1);
  });

  it("stops hard at the call limit, even if asked for more", async () => {
    const model = fakeModel({ x: [stop("end_turn", "bad")] });
    const s = new Session(model.transport, { ...fast, maxCalls: 99 });
    await Promise.allSettled(Array.from({ length: 12 }, () => s.ask(spec)));
    expect(s.calls).toBe(MAX_AI_CALLS_PER_CHECK);
    expect(model.seen).toHaveLength(MAX_AI_CALLS_PER_CHECK);
  });

  it("keeps one stage from using another's calls", async () => {
    const s = new Session(fakeModel({ x: [{ n: 1 }] }).transport, fast);
    const ask: Ask = s.share(2);
    const ends = await Promise.allSettled([ask(spec), ask(spec), ask(spec)]);
    expect(ends.map((e) => e.status)).toEqual(["fulfilled", "fulfilled", "rejected"]);
    await expect(s.ask(spec)).resolves.toBe(1);
  });

  it("times out a silent model", async () => {
    const s = new Session(() => new Promise(() => {}), { ...fast, callMs: 10 });
    await expect(s.ask(spec)).rejects.toMatchObject({ code: "AI_DOWN" });
    expect(s.calls).toBe(2);
  });

  it("ends the whole run at the total limit", async () => {
    const s = new Session(() => new Promise(() => {}), { ...fast, totalMs: 15 });
    await expect(s.ask(spec)).rejects.toMatchObject({ code: "AI_DOWN" });
    expect(s.calls).toBe(1);
  });

  it("passes the visitor's cancel on to the model call", async () => {
    const gone = new AbortController();
    let cancelled = false;
    const s = new Session(
      ({ signal }) => new Promise(() => signal.addEventListener("abort", () => { cancelled = true; })),
      { ...fast, signal: gone.signal },
    );
    const end = expect(s.ask(spec)).rejects.toMatchObject({ code: "STOPPED" });
    gone.abort();
    await end;
    expect(cancelled).toBe(true);
    expect(s.stopped).toBe(true);
  });
});
