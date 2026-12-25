import { connection } from "next/server";
import { reach, readAccount, type Reach } from "@/lib/ai/provider";
import { modelId } from "@/lib/ai/models";

const KEEP_MS = 60_000;
let last: { at: number; reach: Promise<Reach> } | null = null;

/**
 * Is there a key, does it still have credit, and does the provider know the
 * model? Never prints a key. It generates nothing, so it costs nothing, and it
 * asks at most once a minute however often it is opened.
 */
export async function GET(): Promise<Response> {
  await connection();
  const account = readAccount();
  let answer: Reach = "unreachable";
  if (account) {
    if (!last || Date.now() - last.at > KEEP_MS) last = { at: Date.now(), reach: reach(account) };
    answer = await last.reach;
  }
  const ok = answer === "ok";
  return Response.json(
    { ok, keyPresent: account !== null, modelReachable: ok, limitReached: answer === "limit_reached", model: modelId() },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
