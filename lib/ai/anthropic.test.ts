import { afterEach, describe, expect, it, vi } from "vitest";
import { anthropicTransport, modelReachable } from "./anthropic";
import { MODEL, type AiRequest, type JsonSchema } from "./client";
import { FIELDS } from "./fake";
import { applyRulesPrompt, findExamplesPrompt, rewritePrompt, translatePrompt, vocabularyPrompt } from "./prompts";

const SHAPES = [
  findExamplesPrompt("r"), applyRulesPrompt("r", "s"), vocabularyPrompt("r"),
  translatePrompt("r", "work", FIELDS), rewritePrompt("r", "p", "w", false),
];
const request = (): AiRequest => ({ ...findExamplesPrompt("Rules."), signal: new AbortController().signal });
const provider = (status: number, body: object) => {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  return calls;
};
afterEach(() => vi.unstubAllGlobals());

describe("anthropicTransport", () => {
  it("is null without a key", () => expect(anthropicTransport(null)).toBeNull());

  it("asks the tested model for strict JSON, with no tools and nothing it would reject", async () => {
    const calls = provider(200, {
      type: "message", stop_reason: "end_turn",
      content: [{ type: "thinking", thinking: "", signature: "" }, { type: "text", text: '{"examples":[]}' }],
    });
    await expect(anthropicTransport("test")?.(request())).resolves.toEqual({ stopReason: "end_turn", text: '{"examples":[]}' });
    expect(calls).toHaveLength(1);
    const body = calls[0]?.body ?? {};
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system"]);
    expect(body).toMatchObject({ model: MODEL, output_config: { effort: "low", format: { type: "json_schema" } } });
    expect(body.messages).toMatchObject([{ role: "user" }]);
  });

  it.each([[429, "RATE_LIMITED", true], [529, "AI_DOWN", true], [500, "AI_DOWN", true], [401, "AI_DOWN", false], [400, "AI_DOWN", false]])(
    "turns HTTP %i into %s, without a hidden retry",
    async (status, code, transient) => {
      const calls = provider(status, { type: "error", error: { type: "x", message: "raw provider words" } });
      const error = await anthropicTransport("test")?.(request()).catch((e: unknown) => e);
      expect(error).toMatchObject({ code, transient });
      expect(String(error)).not.toContain("raw provider words");
      expect(calls).toHaveLength(1);
    },
  );

  it("checks the model without generating anything", async () => {
    const calls = provider(200, { type: "model", id: MODEL });
    await expect(modelReachable("test")).resolves.toBe(true);
    expect(calls[0]?.url).toContain(`/v1/models/${MODEL}`);
  });

  it("reports an unknown model as unreachable", async () => {
    provider(404, {});
    await expect(modelReachable("test")).resolves.toBe(false);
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
