import { describe, expect, it, vi } from "vitest";
import { POLICY } from "@/components/check/__fixtures__";
import { runSearch, runWhoPays, type WorkerLike } from "./search";

const RESULT = { findings: [], tried: 3, exhaustive: true, gaps: [] };

function fakeWorker(answer?: (id: string) => unknown) {
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate: vi.fn(),
    postMessage: vi.fn((message: { id: string }) => {
      if (answer) queueMicrotask(() => worker.onmessage?.call(worker as never, { data: answer(message.id) } as MessageEvent));
    }),
  };
  return worker;
}

describe("runWhoPays", () => {
  it("asks for both versions of the rules in one message", async () => {
    const worker = fakeWorker((id) => ({ id, result: { students: 2000 } }));
    await expect(runWhoPays(POLICY, POLICY, { createWorker: () => worker })).resolves.toEqual({ students: 2000 });
    expect(worker.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "who_pays", before: POLICY, after: POLICY }),
    );
  });
});

describe("runSearch", () => {
  it("returns the result and closes the worker", async () => {
    const worker = fakeWorker((id) => ({ id, result: RESULT }));
    await expect(runSearch(POLICY, { agreed: true }, { createWorker: () => worker })).resolves.toEqual(RESULT);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("passes on the worker's error", async () => {
    const worker = fakeWorker((id) => ({ id, error: "bad policy" }));
    await expect(runSearch(POLICY, {}, { createWorker: () => worker })).rejects.toThrow("bad policy");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("closes the worker when stopped", async () => {
    const worker = fakeWorker();
    const stop = new AbortController();
    const search = runSearch(POLICY, {}, { createWorker: () => worker, signal: stop.signal });
    stop.abort();
    await expect(search).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("gives up on a search that never ends", async () => {
    const worker = fakeWorker();
    await expect(runSearch(POLICY, {}, { createWorker: () => worker, timeoutMs: 5 })).rejects.toThrow("too long");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
