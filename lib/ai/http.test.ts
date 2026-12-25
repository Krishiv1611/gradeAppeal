import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as check } from "@/app/api/check/route";
import { POST as repair } from "@/app/api/repair/route";
import { createLimiter, createPairs, readJson, streamEvents } from "./http";

const post = (body: string) => new Request("http://localhost/api", { method: "POST", body });
const lines = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l) as unknown);

afterEach(() => vi.unstubAllEnvs());

describe("routes", () => {
  it.each([
    ["nonsense", "{", 400, "BAD_REQUEST"],
    ["no text", "{}", 400, "BAD_REQUEST"],
    ["empty text", '{"text":""}', 400, "EMPTY"],
    ["long text", JSON.stringify({ text: "word ".repeat(3_000) }), 413, "TOO_LONG"],
    ["a huge body", JSON.stringify({ text: "word ".repeat(60_000) }), 413, "TOO_LONG"],
    ["no key", JSON.stringify({ text: "Late work loses 10 points per day." }), 503, "NO_KEY"],
  ])("check answers %s plainly", async (_, body, status, code) => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const response = await check(post(body));
    expect(response.status).toBe(status);
    expect(await lines(response)).toMatchObject([{ type: "error", code }]);
  });

  it("uses a visitor's own key, tells them if it fails, and never repeats it", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "site-key");
    const own = "sk-or-v1-visitor0000000000";
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_: unknown, init?: RequestInit) => {
      sent.push(new Headers(init?.headers).get("authorization") ?? "");
      return new Response("{}", { status: 401 });
    });
    const ask = (key: string) =>
      check(new Request("http://localhost/api", { method: "POST", headers: { "x-openrouter-key": key }, body: JSON.stringify({ text: "Late work loses 10 points per day." }) }));
    // More often than the shared allowance permits.
    for (let i = 0; i < 12; i += 1) {
      const text = await (await ask(own)).text();
      expect(text).toContain('"code":"BAD_KEY"');
      expect(text).not.toContain("visitor0000");
    }
    expect(new Set(sent)).toEqual(new Set([`Bearer ${own}`]));
    const calls = sent.length;
    expect((await ask("not a key")).status).toBe(401);
    expect(sent).toHaveLength(calls);
    vi.unstubAllGlobals();
  });

  it("repair refuses a body that isn't a repair", async () => {
    expect(await lines(await repair(post('{"text":"x"}')))).toMatchObject([{ type: "error", code: "BAD_REQUEST" }]);
  });
});

describe("streamEvents", () => {
  it("sends each line before the next one exists", async () => {
    let next = () => {};
    const gate = new Promise<void>((r) => { next = r; });
    const response = streamEvents(post(""), async (emit) => { emit({ type: "one" }); await gate; emit({ type: "two" }); });
    const reader = response.body?.getReader();
    const first = await reader?.read();
    expect(new TextDecoder().decode(first?.value)).toBe('{"type":"one"}\n');
    next();
    expect(new TextDecoder().decode((await reader?.read())?.value)).toBe('{"type":"two"}\n');
    expect((await reader?.read())?.done).toBe(true);
  });

  it("cancels the work when the visitor leaves", async () => {
    let signal: AbortSignal | undefined;
    const response = streamEvents(post(""), (_, s) => { signal = s; return new Promise(() => {}); });
    await response.body?.cancel();
    expect(signal?.aborted).toBe(true);
  });

  it("turns a crash into an error event and logs no text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = streamEvents(post(""), async () => { throw new Error("secret pasted words"); });
    expect(await lines(response)).toMatchObject([{ type: "error", code: "AI_DOWN" }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    log.mockRestore();
  });
});

it("stops reading a body at the limit", async () => {
  expect(await readJson(post("x".repeat(50)), 10)).toEqual({ ok: false, tooBig: true });
});

it("limits one visitor and lets them back in later", () => {
  let now = 0;
  const allow = createLimiter({ max: 2, windowMs: 100, now: () => now });
  expect([allow("a"), allow("a"), allow("a"), allow("b")]).toEqual([true, true, false, true]);
  now = 101;
  expect(allow("a")).toBe(true);
});

describe("createPairs", () => {
  it("counts the two repairs of one tap once, and never splits them", () => {
    const allow = createPairs(createLimiter({ max: 2, windowMs: 100, now: () => 0 }), { now: () => 0 });
    expect([allow("v", "f:no", "lower"), allow("v", "f:no", "raise")]).toEqual([true, true]);
    expect([allow("v", "f:no", "raise"), allow("v", "f:no", "lower")]).toEqual([true, true]);
    expect([allow("v", "f:no", "lower"), allow("v", "f:no", "raise")]).toEqual([false, false]);
  });

  it("does not give the same half a free ride", () => {
    const allow = createPairs(createLimiter({ max: 1, windowMs: 100, now: () => 0 }), { now: () => 0 });
    expect([allow("v", "p", "lower"), allow("v", "p", "lower"), allow("v", "p", "raise"), allow("v", "p", "lower")])
      .toEqual([true, false, true, false]);
  });
});
