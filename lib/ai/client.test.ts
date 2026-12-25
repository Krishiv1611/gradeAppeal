import { describe, expect, it } from "vitest";
import { MAX_AI_CALLS_PER_CHECK } from "@/lib/contract";
import { AiError, BadOutput, Session, type AiReply, type AiRequest, type Ask } from "./client";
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

  describe("with a second model", () => {
    const run = (first: unknown[], second: unknown[] = [{ n: 9 }], options = {}, backupPaysItself = false) => {
      const seen: string[] = [];
      const [a, b] = [fakeModel({ x: first }), fakeModel({ x: second })];
      const transport = Object.assign(
        async (r: AiRequest) => {
          seen.push(r.backup ? "second" : "first");
          return { ...(await (r.backup ? b : a).transport(r)), model: r.backup ? "m/second" : "m/first" };
        },
        { hasBackup: true, backupPaysItself },
      );
      return { seen, session: new Session(transport, { ...fast, ...options }) };
    };

    it("asks it after two unusable answers, and says that both were used", async () => {
      const { seen, session } = run([stop("end_turn", "no")]);
      await expect(session.ask(spec)).resolves.toBe(9);
      expect(seen).toEqual(["first", "first", "second"]);
      expect(session.model).toBe("m/first + m/second");
      expect(session.calls).toBe(3);
    });

    it("asks it at once when the first is down, missing or refuses", async () => {
      for (const bad of [new AiError("AI_DOWN", "", true), new AiError("AI_DOWN", ""), stop("refusal")]) {
        const { seen, session } = run([bad]);
        await expect(session.ask(spec)).resolves.toBe(9);
        expect(seen).toEqual(["first", "second"]);
      }
    });

    it("asks it when the first is too slow", async () => {
      const session = new Session(
        Object.assign(async (r: AiRequest) => (r.backup ? stop("end_turn", '{"n":9}') : new Promise<AiReply>(() => {})), { hasBackup: true }),
        { ...fast, callMs: 10 },
      );
      await expect(session.ask(spec)).resolves.toBe(9);
      expect(session.calls).toBe(2);
    });

    it("moves over for good when the credit is gone and the second has its own account", async () => {
      const { seen, session } = run([new AiError("RATE_LIMITED", "")], [{ n: 9 }, new AiError("RATE_LIMITED", "", true), { n: 9 }], {}, true);
      await expect(session.ask(spec)).resolves.toBe(9);
      await expect(session.ask(spec)).resolves.toBe(9);
      expect(seen).toEqual(["first", "second", "second", "second"]);
    });

    it("does not ask it when the credit is gone, and asks it only once", async () => {
      const broke = run([new AiError("RATE_LIMITED", "")]);
      await expect(broke.session.ask(spec)).rejects.toMatchObject({ code: "RATE_LIMITED" });
      expect(broke.seen).toEqual(["first"]);
      const both = run([stop("end_turn", "no")], [stop("end_turn", "no")]);
      await expect(both.session.ask(spec)).rejects.toMatchObject({ code: "BAD_AI_OUTPUT" });
      expect(both.seen).toEqual(["first", "first", "second"]);
    });

    it("names only the first when it was enough", async () => {
      const { session } = run([{ n: 1 }]);
      await session.ask(spec);
      expect(session.model).toBe("m/first");
    });
  });
});
