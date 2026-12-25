"use client";

import { useState, type ReactNode } from "react";
import { Button, EffectDots, Notice, PolicyWords, Steps } from "@/components/ui";
import type { Affected, Choice, Finding, Policy, WhoPays, Wish } from "@/lib/contract";
import { ownKeyHelps, problemFor } from "./copy";
import { repairKey, type CheckState, type Repair } from "./model";
import { OwnKey } from "./own-key-field";
import { atMost, beyondMarks, count, meet, newWords } from "./words";

const LETTERS = ["A", "B"] as const;

type Option = {
  wish: Wish;
  letter: (typeof LETTERS)[number];
  repair: Repair | undefined;
  pays: WhoPays | "failed" | undefined;
};

/**
 * "Who pays for the fix?" The same invented students go through both fixes, so
 * the two crowds can be compared by eye. Every number comes from the engine.
 */
export function TradeOff({
  state,
  finding,
  choice,
  onPick,
  onRetry,
  onBack,
}: {
  state: CheckState;
  finding: Finding;
  choice: Choice & { wishes: Wish[] };
  onPick: (id: Wish["id"]) => void;
  onRetry: (wish: Wish) => void;
  onBack: () => void;
}) {
  const [met, setMet] = useState<{ letter: string; dot: Affected } | null>(null);
  const options = choice.wishes.map((wish, i): Option => {
    const key = repairKey(finding.id, choice.id, wish.id);
    return { wish, letter: LETTERS[i], repair: state.repairs[key], pays: state.counts[key] };
  });
  const fixed = options.filter((o) => o.repair?.kind === "fixed");
  const settled = options.every((o) => o.repair && o.repair.kind !== "running");
  const failures = options.flatMap((o) => (o.repair?.kind === "failed" ? [o.repair.failure] : []));

  // The same thing stopped both, so it is said once.
  if (failures.length === 2 && failures[0].code === failures[1].code) {
    return (
      <NoFix
        failure={failures[0]}
        saved={state.source === "saved"}
        onRetry={() => options.forEach((o) => onRetry(o.wish))}
        onBack={onBack}
      />
    );
  }

  const students = options.map((o) => o.pays).find((p): p is WhoPays => p !== undefined && p !== "failed")?.students;
  return (
    <section aria-labelledby="who-pays">
      <h1
        id="who-pays"
        data-focus
        tabIndex={-1}
        className="text-[2rem] leading-[1.08] font-extrabold outline-none sm:text-[3.25rem]"
      >
        {!settled ? (
          <Lines of={["Two ways to fix it.", "Who should pay?"]} />
        ) : fixed.length === 2 ? (
          <Lines of={["Two ways to fix it.", "Both work.", "Who should pay?"]} />
        ) : fixed.length === 1 ? (
          "Only one of the two fixes worked."
        ) : (
          "Neither fix worked. Nothing was changed."
        )}
      </h1>

      <div className="mt-6 grid gap-4 sm:mt-8 md:grid-cols-2">
        {options.map((option) => (
          <Crowd
            key={option.wish.id}
            option={option}
            picked={met?.letter === option.letter ? met.dot : undefined}
            onMeet={(dot) => setMet({ letter: option.letter, dot })}
            onRetry={() => onRetry(option.wish)}
          />
        ))}
      </div>

      {students ? (
        <div className="mt-5">
          <p className="min-h-[4.5rem] sm:min-h-12" aria-live="polite">
            {met && state.policy ? (
              <>
                <span className="font-semibold">With {met.letter}: </span>
                {meet(state.policy as Policy, met.dot)}
              </>
            ) : (
              <span className="text-muted">Tap any dot to meet that student.</span>
            )}
          </p>
          <p className="mt-1 text-sm text-muted">
            Each dot is {count(students / 100)} of {count(students)} students. Invented students, including some edge
            cases. Not a prediction about your class.
          </p>
        </div>
      ) : null}

      {fixed.length > 0 ? (
        <div className={`mt-6 grid gap-4 ${fixed.length === 2 ? "md:grid-cols-2" : ""}`}>
          {fixed.map(({ wish, letter, repair }) =>
            repair?.kind === "fixed" ? (
              <section key={wish.id} className="flex flex-col rounded-2xl bg-sky p-4 sm:p-6" aria-label={`Fix ${letter}`}>
                <h2 className="text-lg font-bold">With {letter}, your rules would say</h2>
                <div className="mt-2 mb-5 flex-1 space-y-3">
                  {repair.edits.map((edit) => (
                    <p key={edit.old}>
                      {edit.new.trim() === "" ? (
                        <>
                          Nothing here. This is removed: <PolicyWords>{edit.old}</PolicyWords>
                        </>
                      ) : (
                        <PolicyWords>&ldquo;{edit.new.trim()}&rdquo;</PolicyWords>
                      )}
                    </p>
                  ))}
                </div>
                <Button full onClick={() => onPick(wish.id)}>
                  Choose {letter}
                </Button>
              </section>
            ) : null,
          )}
        </div>
      ) : null}

      <div className="mt-6">
        <Button variant="quiet" onClick={onBack}>
          Back to the question
        </Button>
      </div>
    </section>
  );
}

/** One fix: who comes out worse, in a line and in a crowd. */
function Crowd({
  option: { wish, letter, repair, pays },
  picked,
  onMeet,
  onRetry,
}: {
  option: Option;
  picked: Affected | undefined;
  onMeet: (dot: Affected) => void;
  onRetry: () => void;
}) {
  const title = (
    <h2 className="flex items-center gap-3 text-lg leading-snug font-bold sm:text-xl">
      <span className="grid size-9 flex-none place-items-center rounded-full bg-ink text-paper">{letter}</span>
      <span>{wish.label}</span>
    </h2>
  );
  const frame = (body: ReactNode) => (
    <section className="rounded-2xl border-2 border-line bg-paper p-4 sm:p-6" aria-label={`Fix ${letter}: ${wish.label}`}>
      {title}
      {body}
    </section>
  );

  if (!repair || repair.kind === "running") {
    return frame(
      <div className="mt-3 min-h-28">
        <Steps
          items={[
            { id: "rewrite", label: "Rewriting\u2026", state: repair?.stages.rewrite ?? "waiting" },
            { id: "recheck", label: "Re-checking with a fresh reader\u2026", state: repair?.stages.recheck ?? "waiting" },
          ]}
        />
      </div>,
    );
  }
  if (repair.kind !== "fixed") {
    return frame(
      <div className="mt-3">
        <Notice title={repair.kind === "not_fixed" ? "This rewrite didn't pass." : problemFor(repair.failure).title}>
          Nothing was changed.
        </Notice>
        {repair.kind === "failed" && ownKeyHelps(repair.failure.code) ? <OwnKey onUse={onRetry} action="Write it with my key" /> : null}
        <div className="mt-3">
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>,
    );
  }
  if (pays === undefined) return frame(<p className="mt-2 min-h-28 text-muted">Counting who it changes&hellip;</p>);
  if (pays === "failed") {
    return frame(<p className="mt-2 text-lg">We couldn&rsquo;t count who pays for this one.</p>);
  }

  return frame(
    <>
      <p
        className={`mt-3 text-[1.875rem] leading-[1.1] font-extrabold tracking-[-0.02em] tabular-nums sm:text-[2.25rem] ${
          pays.lose === 0 ? "text-board" : "text-pen"
        }`}
      >
        {pays.lose === 0 ? "Nobody loses" : `${count(pays.lose)} ${pays.lose === 1 ? "loses" : "lose"} marks`}
        {pays.lose > 0 && pays.largestLoss ? (
          <span className="font-normal tracking-normal text-ink">, {atMost(pays.largestLoss)}</span>
        ) : null}
      </p>
      {beyondMarks(pays).map((line) => (
        <p key={line} className="mt-1.5 leading-snug tabular-nums">
          {line}
        </p>
      ))}
      <div className="mt-3">
        <EffectDots dots={pays.dots} picked={picked} onPick={onMeet} label={`Students under fix ${letter}`} />
      </div>
      <p className="mt-2 text-[0.9375rem] text-muted tabular-nums">
        {count(pays.changed)} of {count(pays.students)} invented students change.
        {pays.gain > 0 ? ` ${count(pays.gain)} gain${pays.largestGain ? `, ${atMost(pays.largestGain)}` : ""}.` : null}
      </p>
      {pays.lose === 0 && pays.changed > 0 ? (
        <p className="mt-2">
          Not free, though: it changes what your rules allow.{" "}
          <PolicyWords>&ldquo;{repair.edits.map(newWords).join(" ")}&rdquo;</PolicyWords>
        </p>
      ) : null}
    </>,
  );
}

function Lines({ of }: { of: string[] }) {
  // Phone: a line each. Wider: the question alone on the last line.
  return of.map((line, i) => (
    <span key={line} className={i < of.length - 1 ? "block sm:inline" : "block"}>
      {line}
      {i < of.length - 1 ? " " : null}
    </span>
  ));
}

function NoFix({
  failure,
  saved,
  onRetry,
  onBack,
}: {
  failure: Extract<Repair, { kind: "failed" }>["failure"];
  saved: boolean;
  onRetry: () => void;
  onBack: () => void;
}) {
  const noKey = failure.code === "NO_KEY";
  const keyHelps = ownKeyHelps(failure.code);
  return (
    <section>
      <div data-focus tabIndex={-1} className="outline-none">
        <Notice
          tone="problem"
          title={noKey ? (saved ? "There's no saved fix for this answer." : "Live fixes aren't switched on here.") : problemFor(failure).title}
        >
          {noKey
            ? "Writing a new one needs an AI key, and this server has none. Nothing was changed."
            : "Nothing was changed."}
        </Notice>
        {keyHelps ? <OwnKey onUse={onRetry} action="Write them with my key" /> : null}
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {noKey ? null : (
          <Button variant={keyHelps ? "secondary" : "primary"} onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button variant={noKey ? "secondary" : "quiet"} onClick={onBack}>
          Back to the question
        </Button>
      </div>
    </section>
  );
}
