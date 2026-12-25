"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type { Choice, Finding, Policy, RepairEvent, Sample, Wish } from "@/lib/contract";
import { runSearch, runWhoPays } from "@/lib/client/search";
import { streamCheck, streamRepair } from "@/lib/client/stream";
import { emptyState, reduce, repairKey, sampleState, type CheckState } from "./model";

export const prefersStill = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs checks and repairs, and turns what comes back into state. Nothing is stored. */
export function useCheck(sample: Sample | null, initial?: CheckState) {
  const [state, dispatch] = useReducer(reduce, null, () => initial ?? (sample ? sampleState(sample) : emptyState()));
  const checkRun = useRef<AbortController | null>(null);
  const repairRuns = useRef(new Map<string, AbortController>());

  const stopEverything = useCallback(() => {
    checkRun.current?.abort();
    repairRuns.current.forEach((run) => run.abort());
    checkRun.current = null;
    repairRuns.current.clear();
  }, []);

  // Leaving the page stops the work. If the page is only hidden, it comes back usable.
  useEffect(
    () => () => {
      stopEverything();
      if (!initial) dispatch({ do: "interrupted" });
    },
    [initial, stopEverything],
  );

  const search = useCallback(async (policy: Policy, agreed: boolean, signal: AbortSignal) => {
    dispatch({ do: "search_started" });
    try {
      const result = await runSearch(policy, { agreed }, { signal });
      if (!signal.aborted) dispatch({ do: "search_done", result });
    } catch {
      if (!signal.aborted) {
        dispatch({ do: "search_failed", why: "The search with invented students didn't finish, so only the results above were checked." });
      }
    }
  }, []);

  const check = useCallback(
    async (text: string, source: "paste" | "live-sample") => {
      stopEverything();
      const run = new AbortController();
      checkRun.current = run;
      dispatch({ do: "start", text, source });
      let searching: Promise<void> | null = null;
      const end = await streamCheck(text, {
        signal: run.signal,
        onEvent: (event) => {
          if (run.signal.aborted) return;
          dispatch({ do: "event", event });
          if (event.type === "policy") searching = search(event.policy, event.agreed, run.signal);
        },
      });
      if (run.signal.aborted) return;
      if (end.ok) dispatch({ do: "ended" });
      else if (!end.aborted) dispatch({ do: "failed", failure: end.failure });
      await searching;
      if (checkRun.current === run) checkRun.current = null;
    },
    [search, stopEverything],
  );

  /** Runs one fix. With two on offer, both are called at once and each lands on its own. */
  const repair = useCallback(
    async (finding: Finding, choice: Choice, wish?: Wish, { live = false }: { live?: boolean } = {}) => {
      const key = repairKey(finding.id, choice.id, wish?.id);
      repairRuns.current.get(key)?.abort();
      const run = new AbortController();
      repairRuns.current.set(key, run);
      const saved = !live && state.source === "saved" ? sample?.repairs[key] : undefined;
      const before = state.policy;
      dispatch({ do: "repair_started", key });

      const onEvent = (event: RepairEvent) => {
        if (run.signal.aborted) return;
        dispatch({ do: "repair_event", key, event });
        if (event.type !== "fixed" || !wish) return;
        if (!before || !event.policyAfter) {
          dispatch({ do: "counted", key, result: "failed" });
          return;
        }
        runWhoPays(before, event.policyAfter, { signal: run.signal }).then(
          (result) => dispatch({ do: "counted", key, result }),
          () => {
            if (!run.signal.aborted) dispatch({ do: "counted", key, result: "failed" });
          },
        );
      };

      if (saved) {
        // Prepared in advance, so there is no work to act out.
        saved.forEach(onEvent);
        return;
      }
      const end = await streamRepair(
        { text: state.text, finding, choiceId: choice.id, wishId: wish?.id, policy: before ?? undefined },
        { signal: run.signal, onEvent },
      );
      if (!run.signal.aborted && !end.ok && !end.aborted) dispatch({ do: "repair_failed", key, failure: end.failure });
    },
    [sample, state.source, state.text, state.policy],
  );

  /** Takes an answer and starts whatever it needs. A fix that already worked is kept. */
  const answer = useCallback(
    (finding: Finding, choice: Choice) => {
      dispatch({ do: "answer", id: finding.id, choiceId: choice.id });
      for (const wish of choice.wishes ?? [undefined]) {
        if (state.repairs[repairKey(finding.id, choice.id, wish?.id)]?.kind !== "fixed") void repair(finding, choice, wish);
      }
    },
    [repair, state.repairs],
  );

  // A saved example with no findings still has to show what was tried, so the search really runs.
  const quiet = sample !== null && initial === undefined && state.source === "saved" && sample.findings.length === 0;
  useEffect(() => {
    if (!quiet || !sample?.policy) return;
    const run = new AbortController();
    void search(sample.policy, true, run.signal);
    return () => run.abort();
  }, [quiet, sample, search]);

  return { state, dispatch, check, repair, answer, stopEverything };
}
