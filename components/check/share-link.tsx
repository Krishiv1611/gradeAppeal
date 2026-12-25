"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "@/components/ui";
import { applyEdits, packShared, type Packed, type Shared } from "@/lib/client/share";
import type { Finding } from "@/lib/contract";
import { chosenFix, type CheckState } from "./model";

const PROBLEMS = {
  unsupported: "This browser can't make a link to this result.",
  too_long: "This result is too long to fit in a link.",
  doubtful: "We couldn't make a link that opens to exactly this result, so we don't offer one.",
};

/** For a colleague: the whole result, inside the link itself. */
export function ShareLink({ state, finding }: { state: CheckState; finding: Finding }) {
  // A prepared example, or a result that came by link, already has an address.
  const ready = state.source !== "saved" && !state.streaming && !state.searching;
  const [packed, setPacked] = useState<Packed | null>(null);

  // Made ahead of the tap: some browsers only allow copying right when it happens.
  useEffect(() => {
    if (!ready) return;
    let current = true;
    void packShared(toShared(state, finding)).then((result) => {
      if (current) setPacked(result);
    });
    return () => {
      current = false;
    };
  }, [ready, state, finding]);

  if (!ready || !packed) return null;
  if ("problem" in packed) return <p className="text-sm text-muted">{PROBLEMS[packed.problem]}</p>;
  const leftOut = [
    chosenFix(state, finding.id) && !packed.fix ? "the fix" : null,
    packed.findings < state.findings.length ? "the other problems" : null,
  ].filter((part) => part !== null);
  return (
    <div>
      <div>
        <CopyButton
          text={`${window.location.origin}/shared#${packed.data}`}
          label="Copy a link to this result"
          variant="secondary"
        />
      </div>
      <p className="mt-2 max-w-[62ch] text-sm text-muted">
        The link holds your rules and this result. We don&rsquo;t store it. Anyone with the link can read it.
        {leftOut.length > 0 ? ` It leaves out ${leftOut.join(" and ")}.` : null}
      </p>
    </div>
  );
}

function toShared(state: CheckState, finding: Finding): Shared {
  const answer = state.answers[finding.id];
  const repair = chosenFix(state, finding.id)?.repair;
  // Whoever opens the link works the fix out again, so it goes in only if that can be done.
  const again = repair?.policyAfter && applyEdits(state.text, repair.edits) === repair.newText;
  return {
    text: state.text,
    policy: state.policy,
    findings: [finding, ...state.findings.filter((other) => other.id !== finding.id)],
    fix: again
      ? { choiceId: answer.choiceId, wishId: answer.wishId, edits: repair.edits, policyAfter: repair.policyAfter! }
      : undefined,
  };
}
