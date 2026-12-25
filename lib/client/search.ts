/** Runs the engine's heavy work in a Web Worker, so the page never freezes. */
import type { Policy, SearchResult, WhoPays, WorkerRequest } from "@/lib/contract";

export type SearchOptions = { seed?: number; maxStudents?: number; agreed?: boolean };

type Reply<T> = { id: string; result: T } | { id: string; error: string };

type RunOptions = { signal?: AbortSignal; timeoutMs?: number; createWorker?: () => WorkerLike };

export type WorkerLike = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;

const startWorker = (): WorkerLike =>
  new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });

let count = 0;

export function runSearch(policy: Policy, options: SearchOptions, run?: RunOptions): Promise<SearchResult> {
  return ask<SearchResult>((id) => ({ id, kind: "search", policy, options }), run);
}

/** The same invented students, under the old rules and the new ones. */
export function runWhoPays(before: Policy, after: Policy, run?: RunOptions): Promise<WhoPays> {
  return ask<WhoPays>((id) => ({ id, kind: "who_pays", before, after }), run);
}

function ask<T>(
  request: (id: string) => WorkerRequest,
  { signal, timeoutMs = 30_000, createWorker = startWorker }: RunOptions = {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Stopped", "AbortError"));
      return;
    }
    const id = `job-${++count}`;
    let worker: WorkerLike;
    try {
      worker = createWorker();
    } catch (error) {
      reject(error);
      return;
    }

    const finish = (settle: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
      settle();
    };
    const onAbort = () => finish(() => reject(new DOMException("Stopped", "AbortError")));
    const timer = setTimeout(
      () => finish(() => reject(new Error("The search took too long, so it was stopped."))),
      timeoutMs,
    );
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<Reply<T>>) => {
      const reply = event.data;
      if (reply?.id !== id) return;
      if ("result" in reply) finish(() => resolve(reply.result));
      else finish(() => reject(new Error(reply.error)));
    };
    worker.onerror = () => finish(() => reject(new Error("The search stopped unexpectedly.")));
    worker.onmessageerror = () => finish(() => reject(new Error("The search stopped unexpectedly.")));
    worker.postMessage(request(id));
  });
}
