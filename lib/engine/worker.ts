/**
 * Runs the engine off the main thread. Only plain JSON crosses the boundary.
 * In: WorkerRequest. Out: { id, result } or { id, error }.
 */
import { PolicySchema, type SearchResult, type WhoPays, type WorkerRequest } from "../contract";
import { searchPolicy } from "./search";
import { whoPays } from "./who-pays";

export type WorkerReply = { id: string; result: SearchResult | WhoPays } | { id: string; error: string };

export function handle(request: WorkerRequest): WorkerReply {
  const { id } = request;
  try {
    const result =
      request.kind === "who_pays"
        ? whoPays(PolicySchema.parse(request.before), PolicySchema.parse(request.after), request.options)
        : searchPolicy(PolicySchema.parse(request.policy), request.options);
    return { id, result };
  } catch (e) {
    return { id, error: e instanceof Error ? e.message : String(e) };
  }
}

type Scope = { onmessage: ((e: { data: WorkerRequest }) => void) | null; postMessage(reply: WorkerReply): void };
// Only inside a worker: importing this file on a page must not touch its messages.
if (typeof self !== "undefined" && typeof document === "undefined" && "postMessage" in self) {
  const scope = self as unknown as Scope;
  scope.onmessage = (e) => scope.postMessage(handle(e.data));
}
