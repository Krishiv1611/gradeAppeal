"use client";

import { Button, Notice, Steps } from "@/components/ui";
import { ownKeyHelps, problemFor } from "./copy";
import type { Repair } from "./model";
import { OwnKey } from "./own-key-field";

/** One fix, while it runs and when it doesn't work. A finished fix gets its own view. */
export function RepairProgress({
  repair,
  isSample,
  onRetry,
  onClear,
}: {
  repair: Exclude<Repair, { kind: "fixed" }>;
  /** A saved example with no saved fix for this answer. */
  isSample: boolean;
  onRetry: () => void;
  onClear: () => void;
}) {
  if (repair.kind === "running") {
    return (
      <div data-focus tabIndex={-1} className="outline-none" aria-label="Fixing the rule" role="group">
        <Steps
          items={[
            { id: "rewrite", label: "Rewriting\u2026", state: repair.stages.rewrite },
            { id: "recheck", label: "Re-checking with a fresh reader\u2026", state: repair.stages.recheck },
          ]}
        />
      </div>
    );
  }

  const noKey = repair.kind === "failed" && repair.failure.code === "NO_KEY";
  const keyHelps = repair.kind === "failed" && ownKeyHelps(repair.failure.code);
  const title =
    repair.kind === "not_fixed"
      ? "This rewrite didn't pass our re-check."
      : noKey
        ? isSample
          ? "There's no saved fix for this answer."
          : "Live fixes aren't switched on here."
        : problemFor(repair.failure).title;
  return (
    <div data-focus tabIndex={-1} className="outline-none">
      <Notice tone="problem" title={title}>
        {noKey ? <p>Writing a new one needs an AI key, and this server has none. Nothing was changed.</p> : <p>Nothing was changed.</p>}
        {repair.kind === "not_fixed" && !/nothing was changed/i.test(repair.reason) ? <p className="mt-2 text-muted">{repair.reason}</p> : null}
      </Notice>
      {keyHelps ? <OwnKey onUse={onRetry} action="Write it with my key" /> : null}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {noKey ? null : (
          <Button variant={keyHelps ? "secondary" : "primary"} onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button variant={noKey ? "secondary" : "quiet"} onClick={onClear}>
          Choose a different answer
        </Button>
      </div>
    </div>
  );
}
