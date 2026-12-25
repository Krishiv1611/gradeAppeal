import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiRequest, JsonSchema } from "./client";
import { FIELDS } from "./fake";
import { geminiAllowed } from "./gemini";
import { BACKUP_MODEL, DEFAULT_MODEL, GEMINI_MODEL, isModel, isSetup, modelId } from "./models";
import { applyRulesPrompt, findExamplesPrompt, rewritePrompt, translatePrompt, vocabularyPrompt } from "./prompts";
import { makeTransport, reach, readAccount, type Account } from "./provider";
import { metered, Purse } from "./script";

const SHAPES = [
  findExamplesPrompt("r"), applyRulesPrompt("r", "s"), vocabularyPrompt("r"),
  translatePrompt("r", "work", FIELDS), rewritePrompt("r", "p", "w", null),
];
const request = (): AiRequest => ({ ...findExamplesPrompt("Rules."), signal: new AbortController().signal });
const provider = (status: number, body: object) => {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  return calls;
};
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const SONNET = "anthropic/claude-sonnet-5.6";
const FLASH = "deepseek/deepseek-v4.1-flash-1214";
const DIRECT: Account = { via: "anthropic", key: "test-direct" };
const ROUTER: Account = { via: "openrouter", key: "test-router" };
const chat = (model: string, extra: object = {}) => ({
  model, provider: "SomeHost",
  choices: [{ finish_reason: "stop", message: { role: "assistant", content: '{"examples":[]}' } }],
  usage: { prompt_tokens: 1_000, completion_tokens: 100, cost: 0.0123 },
  ...extra,
});

describe("choosing an account", () => {
  it("is null without a key", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", " ");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(readAccount()).toBeNull();
    expect(makeTransport()).toBeNull();
  });

  it("uses the Anthropic key for Claude only", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "r");
    vi.stubEnv("ANTHROPIC_API_KEY", "a");
    expect(readAccount(SONNET)).toEqual({ via: "anthropic", key: "a" });
    expect(readAccount(FLASH)).toEqual({ via: "openrouter", key: "r" });
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(readAccount(FLASH)).toBeNull();
  });

  it("takes the model from AI_MODEL", () => {
    vi.stubEnv("AI_MODEL", FLASH);
    expect(modelId()).toBe(FLASH);
    vi.stubEnv("AI_MODEL", "");
    expect(modelId()).toBe(DEFAULT_MODEL);
  });

  it("knows a dated name from another model", () => {
    expect(isModel("deepseek/deepseek-v4.1-flash-20261214", FLASH)).toBe(true);
    expect(isModel("claude-sonnet-5-6", SONNET)).toBe(true);
    expect(isModel("deepseek/deepseek-v4-pro-20260813", FLASH)).toBe(false);
    expect(isModel("anthropic/claude-sonnet-5.5", SONNET)).toBe(false);
    expect(isSetup(`${DEFAULT_MODEL} + ${BACKUP_MODEL}`)).toBe(true);
    expect(isSetup(`${DEFAULT_MODEL} + someone/else`)).toBe(false);
  });
});

describe("the Anthropic API", () => {
  it("asks for strict JSON, with no tools and nothing it would reject", async () => {
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://elsewhere.example");
    const calls = provider(200, {
      type: "message", model: "claude-sonnet-5-6", stop_reason: "end_turn",
      usage: { input_tokens: 1_000, output_tokens: 100 },
      content: [{ type: "thinking", thinking: "", signature: "" }, { type: "text", text: '{"examples":[]}' }],
    });
    await expect(makeTransport(SONNET, DIRECT)?.(request())).resolves.toMatchObject({
      stopReason: "end_turn", text: '{"examples":[]}', usd: 0.003, usdIsExact: false,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer test-direct");
    const body = calls[0]?.body ?? {};
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system"]);
    expect(body).toMatchObject({ model: "claude-sonnet-5-6", output_config: { effort: "low", format: { type: "json_schema" } } });
  });

  it("knows when the credit is gone", async () => {
    provider(400, { error: { message: "Your credit balance is too low to access the API." } });
    await expect(makeTransport(SONNET, DIRECT)?.(request())).rejects.toMatchObject({ code: "RATE_LIMITED", transient: false });
  });
});

describe("OpenRouter", () => {
  it("demands the schema, a host that keeps nothing, and a price", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "must-not-be-sent");
    const calls = provider(200, chat("deepseek/deepseek-v4.1-flash-20261214"));
    await expect(makeTransport(FLASH, ROUTER)?.(request())).resolves.toEqual({
      stopReason: "end_turn", text: '{"examples":[]}', model: "deepseek/deepseek-v4.1-flash-20261214", host: "SomeHost",
      usd: 0.0123, usdIsExact: true, tokens: { in: 1_000, out: 100 },
    });
    expect(calls[0]?.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer test-router");
    expect(calls[0]?.body).toMatchObject({
      model: FLASH,
      reasoning: { effort: "low" },
      response_format: { type: "json_schema", json_schema: { strict: true, name: "find_examples" } },
      provider: { require_parameters: true, data_collection: "deny", only: ["fireworks/ultrafast"], max_price: { prompt: 0.375, completion: 1.5 } },
    });
    for (const key of ["tools", "models", "temperature", "plugins"]) expect(calls[0]?.body).not.toHaveProperty(key);
  });

  it("keeps Claude at Anthropic", async () => {
    const calls = provider(200, chat(SONNET));
    await makeTransport(SONNET, ROUTER)?.(request());
    expect(calls[0]?.body).toMatchObject({ provider: { only: ["anthropic"] } });
  });

  it("sends a backup call to the second model", async () => {
    const calls = provider(200, chat(BACKUP_MODEL));
    const transport = makeTransport(FLASH, ROUTER);
    expect(transport?.hasBackup).toBe(true);
    await transport?.({ ...request(), backup: true });
    expect(calls[0]?.body).toMatchObject({ model: BACKUP_MODEL, reasoning: { effort: "low" }, provider: { data_collection: "deny", only: ["amazon-bedrock"] } });
  });

  it("throws away an answer from another model", async () => {
    provider(200, chat("anthropic/claude-haiku-5.5"));
    await expect(makeTransport(SONNET, ROUTER)?.(request())).rejects.toMatchObject({ code: "AI_DOWN", transient: false });
  });

  it.each([
    ["length", "max_tokens"], ["content_filter", "refusal"], ["error", "error"], [null, "unknown"],
  ])("turns finish reason %s into %s", async (finish_reason, stopReason) => {
    provider(200, chat(FLASH, { choices: [{ finish_reason, message: { content: "x" } }] }));
    await expect(makeTransport(FLASH, ROUTER)?.(request())).resolves.toMatchObject({ stopReason });
  });

  it("unwraps a code fence", async () => {
    provider(200, chat(FLASH, { choices: [{ finish_reason: "stop", message: { content: '```json\n{"a":1}\n```' } }] }));
    await expect(makeTransport(FLASH, ROUTER)?.(request())).resolves.toMatchObject({ text: '{"a":1}' });
  });

  it.each([
    [429, "RATE_LIMITED", true], [503, "AI_DOWN", true], [500, "AI_DOWN", true],
    [401, "AI_DOWN", false], [404, "AI_DOWN", false], [402, "RATE_LIMITED", false],
  ])("turns HTTP %i into %s, without a hidden retry", async (status, code, transient) => {
    const calls = provider(status, { error: { code: status, message: "raw provider words" } });
    const error = await makeTransport(FLASH, ROUTER)?.(request()).catch((e: unknown) => e);
    expect(error).toMatchObject({ code, transient });
    expect(String(error)).not.toContain("raw provider words");
    expect(calls).toHaveLength(1);
  });

  it.each([
    [403, { error: { code: 403, metadata: { limit_source: "openrouter_key_limit" } } }, "RATE_LIMITED", false],
    [402, { error: { code: 402, metadata: { limit_source: "openrouter_in_flight_budget" } } }, "RATE_LIMITED", true],
    [200, { error: { code: 502, message: "host failed" } }, "AI_DOWN", true],
    [200, { nothing: "useful" }, "AI_DOWN", true],
  ])("reads the reason behind HTTP %i", async (status, body, code, transient) => {
    provider(status, body);
    await expect(makeTransport(FLASH, ROUTER)?.(request())).rejects.toMatchObject({ code, transient });
  });
});

describe("Gemini", () => {
  const answer = { ...chat("gemini-3.8-flash"), provider: undefined, usage: { prompt_tokens: 1_000, completion_tokens: 100 } };

  it("steps in as the backup when it has a key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    const calls = provider(200, answer);
    const transport = makeTransport(FLASH, ROUTER, true);
    expect(transport?.backupPaysItself).toBe(true);
    await expect(transport?.({ ...request(), backup: true })).resolves.toMatchObject({ model: "gemini-3.8-flash", host: "Google", usd: 0.001125 });
    expect(calls[0]?.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer g");
    expect(calls[0]?.body).toMatchObject({ model: "gemini-3.8-flash", reasoning_effort: "low", response_format: { type: "json_schema" } });
    expect(isSetup(`${DEFAULT_MODEL} + gemini-3.8-flash`)).toBe(true);
  });

  it("never sees the text of someone with their own key, or someone its terms leave out", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    const calls = provider(200, chat(BACKUP_MODEL));
    await makeTransport(FLASH, { ...ROUTER, own: true }, true)?.({ ...request(), backup: true });
    await makeTransport(FLASH, ROUTER, false)?.({ ...request(), backup: true });
    expect(calls.map((c) => new URL(c.url).host)).toEqual(["openrouter.ai", "openrouter.ai"]);
    const from = (country?: string) => geminiAllowed(new Request("https://x.test", { headers: country ? { "x-vercel-ip-country": country } : {} }));
    expect([from("IN"), from("US"), from("DE"), from("GB"), from()]).toEqual([true, true, false, false, false]);
  });

  it("says that the day's free allowance is gone, not to try again", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    provider(429, { error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } });
    await expect(makeTransport(GEMINI_MODEL)?.(request())).rejects.toMatchObject({ code: "RATE_LIMITED", transient: false });
  });
});

describe("reach", () => {
  it("looks up the key and the model and generates nothing", async () => {
    const calls = provider(200, { data: { limit_remaining: 4.2 } });
    await expect(reach(ROUTER)).resolves.toBe("ok");
    await expect(reach(DIRECT)).resolves.toBe("ok");
    expect(calls.map((c) => c.url).filter((u) => /messages|completions/.test(u))).toEqual([]);
  });

  it("knows a spent key and a refused one", async () => {
    provider(200, { data: { limit_remaining: 0 } });
    await expect(reach(ROUTER)).resolves.toBe("limit_reached");
    provider(401, {});
    await expect(reach(ROUTER)).resolves.toBe("unreachable");
    await expect(reach(DIRECT)).resolves.toBe("unreachable");
  });
});

describe("metered", () => {
  const reply = { stopReason: "end_turn", text: "{}", usd: 0.02, usdIsExact: true };
  const price = { usdIn: 2, usdOut: 10 };

  it("adds up the real cost and stops before the limit, not after it", async () => {
    let calls = 0;
    const purse = new Purse(0.1);
    const m = metered(async () => { calls += 1; return reply; }, price, purse, () => {});
    await m.transport(request());
    await expect(m.transport(request())).resolves.toBe(reply);
    expect(m.spent()).toBeCloseTo(0.04);
    // $0.04 is spent and one more call could cost over $0.06.
    await expect(m.transport(request())).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(calls).toBe(2);
    expect(purse.empty).toBe(true);
  });

  it("holds money for calls that run at the same time, across models", async () => {
    const purse = new Purse(0.1);
    const [a, b] = [1, 2].map(() => metered(async () => reply, price, purse, () => {}));
    const ends = await Promise.allSettled([a?.transport(request()), b?.transport(request())]);
    expect(ends.map((e) => e.status)).toEqual(["fulfilled", "rejected"]);
  });
});

it.each(SHAPES.map((s) => [s.name, s.schema] as const))("%s uses only schema features the provider supports", (_, schema) => {
  const allowed = ["type", "properties", "required", "additionalProperties", "items", "enum", "anyOf"];
  const walk = (s: JsonSchema): void => {
    for (const key of Object.keys(s)) expect(allowed).toContain(key);
    if (s.anyOf) expect(Object.keys(s)).toEqual(["anyOf"]);
    if (s.properties) {
      expect(s.additionalProperties).toBe(false);
      expect(s.required).toEqual(Object.keys(s.properties));
      Object.values(s.properties as Record<string, JsonSchema>).forEach(walk);
    }
    if (s.items) walk(s.items as JsonSchema);
    ((s.anyOf as JsonSchema[] | undefined) ?? []).forEach(walk);
  };
  walk(schema);
});
