/**
 * Runs the app's AI calls through the Claude Code CLI, on the plan of whoever is signed in.
 * For tests by hand only. The site never uses this: it has its own key and its own model.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AiError, SAY, type Transport } from "../lib/ai/client";
import { SYSTEM } from "../lib/ai/prompts";

/** On Windows, set CLAUDE_EXE to the full path of claude.exe. */
const EXE = process.env.CLAUDE_EXE ?? "claude";

export type PlanUse = { calls: number; failed: number; models: Set<string>; /** The plan's limit was reached. What follows is missing data. */ spent: boolean };

/** `effort` overrides what each call asks for. */
export function claudeCode(model: string, effort?: "low" | "medium" | "high"): { transport: Transport; use: PlanUse } {
  const use: PlanUse = { calls: 0, failed: 0, models: new Set(), spent: false };
  // An empty folder, so that no project files or instructions reach the model.
  const cwd = mkdtempSync(join(tmpdir(), "grade-appeal-"));
  const transport: Transport = (request) =>
    new Promise((resolve, reject) => {
      if (use.spent) return reject(new AiError("RATE_LIMITED", SAY.spent));
      use.calls += 1;
      const fail = (error: AiError) => { use.failed += 1; reject(error); };
      const child = spawn(EXE, [
        "-p", "--safe-mode", "--model", model, "--effort", effort ?? request.effort, "--tools", "", "--strict-mcp-config", "--no-session-persistence",
        "--system-prompt", SYSTEM, "--output-format", "json", "--json-schema", JSON.stringify(request.schema),
      ], { cwd, env: { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(request.maxTokens) }, signal: request.signal, windowsHide: true });
      let out = "";
      child.stdout.on("data", (part) => { out += part; });
      child.on("error", () => fail(new AiError("AI_DOWN", SAY.down, true)));
      child.on("close", () => {
        try {
          const reply = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: unknown; modelUsage?: Record<string, unknown> };
          if (reply.is_error || !reply.structured_output) {
            use.spent ||= /usage limit|hit your limit|limit reached/i.test(reply.result ?? "");
            return fail(use.spent ? new AiError("RATE_LIMITED", SAY.spent) : new AiError("AI_DOWN", SAY.down, true));
          }
          Object.keys(reply.modelUsage ?? {}).forEach((name) => use.models.add(name));
          resolve({ stopReason: "end_turn", text: JSON.stringify(reply.structured_output), model, host: "Claude Code" });
        } catch {
          fail(new AiError("AI_DOWN", SAY.down, true));
        }
      });
      child.stdin.end(request.prompt);
    });
  return { transport, use };
}
