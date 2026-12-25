import { connection } from "next/server";
import { modelReachable, readKey } from "@/lib/ai/anthropic";
import { MODEL } from "@/lib/ai/client";

const KEEP_MS = 60_000;
let last: { at: number; reachable: Promise<boolean> } | null = null;

/**
 * Is there a key, and does the provider know the model? Never prints a key.
 * It looks the model up and generates nothing, so it costs no tokens, and it
 * asks at most once a minute however often it is opened.
 */
export async function GET(): Promise<Response> {
  await connection();
  const key = readKey();
  let reachable = false;
  if (key) {
    if (!last || Date.now() - last.at > KEEP_MS) last = { at: Date.now(), reachable: modelReachable(key) };
    reachable = await last.reachable;
  }
  const ok = key !== null && reachable;
  return Response.json(
    { ok, keyPresent: key !== null, modelReachable: reachable, model: MODEL },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
