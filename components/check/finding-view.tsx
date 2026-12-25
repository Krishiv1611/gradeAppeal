"use client";

import type { ReactNode } from "react";
import { Button, ChoiceButtons, CopyButton, Disclosure, Notice } from "@/components/ui";
import type { Choice, Finding, Wish } from "@/lib/contract";
import { AnotherStudent } from "./another-student";
import { NotChecked, WhatWeTried } from "./coverage";
import { Fixed } from "./fixed";
import { answeredChoice, chosenFix, correctedRules, isSoft, notChecked, repairKey, stepOf, type CheckState } from "./model";
import { policyCode } from "./policy-code";
import { RepairProgress } from "./repair-panel";
import { ShareLink } from "./share-link";
import { AddItUp, Sides } from "./sides";
import { TradeOff } from "./trade-off";
import { noteForStudents } from "./words";

export function FindingView({
  state,
  finding,
  intended,
  freshReader,
  next,
  onSelect,
  onChoose,
  onPickFix,
  onRetry,
  onUnanswer,
  onBringBack,
}: {
  state: CheckState;
  finding: Finding;
  /** The teacher already said this one is meant to be so. */
  intended: boolean;
  /** Whether fixes here are really re-read by an AI, now or in a recorded run. */
  freshReader: boolean;
  /** Where to go once this one is dealt with. */
  next: ReactNode;
  onSelect: (id: string) => void;
  onChoose: (choice: Choice) => void;
  onPickFix: (id: Wish["id"] | undefined) => void;
  onRetry: (choice: Choice, wish?: Wish) => void;
  onUnanswer: () => void;
  onBringBack: () => void;
}) {
  const step = stepOf(state, finding);
  const choice = answeredChoice(state, finding);
  const fix = chosenFix(state, finding.id);
  const corrected = correctedRules(state, finding.id);
  const total = state.findings.length;
  const place = state.findings.indexOf(finding);
  const other = state.findings[place + 1] ?? state.findings[place - 1];

  const position =
    total > 1 ? (
      <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-muted">
        <p>
          {place + 1} of {total}, worst first
        </p>
        {other ? (
          <Button variant="quiet" onClick={() => onSelect(other.id)}>
            {place + 1 < total ? "Skip to the next" : "Back to the previous"}
          </Button>
        ) : null}
      </div>
    ) : null;

  if (intended) {
    return (
      <article>
        {position}
        <h1 data-focus tabIndex={-1} className="text-[2rem] leading-[1.08] font-extrabold outline-none sm:text-[3rem]">
          You said this is intended.
        </h1>
        <p className="mt-4 text-muted">{shortHeadline(finding)}</p>
        <p className="mt-4">We&rsquo;ll remember that on this device and won&rsquo;t raise it again.</p>
        <div className="mt-5 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
          {finding.type === "CONDUCT" || finding.type === "DROP" ? (
            <div>
              <CopyButton text={noteForStudents(finding)} label="Copy a note for students" variant="secondary" />
            </div>
          ) : null}
          <Button variant="quiet" onClick={onBringBack}>
            Ask me again
          </Button>
        </div>
        <div className="mt-8 border-t border-line pt-6">{next}</div>
      </article>
    );
  }

  if (step === "fixed" && fix && corrected) {
    return (
      <article>
        {position}
        <Fixed
          key={fix.key}
          finding={finding}
          repair={fix.repair}
          before={state.policy}
          pays={state.counts[fix.key]}
          corrected={corrected}
          freshReader={freshReader}
          unchecked={notChecked(state)}
        />
        <div className="mt-8 empty:hidden">
          <ShareLink state={state} finding={finding} />
        </div>
        <div className="mt-8 border-t border-line pt-6">{next}</div>
        <div className="mt-2 max-sm:text-center">
          <Button variant="quiet" onClick={() => (choice?.wishes ? onPickFix(undefined) : onUnanswer())}>
            {choice?.wishes ? "Compare the two fixes again" : "Choose a different answer"}
          </Button>
        </div>
      </article>
    );
  }

  if (step === "trade" && choice?.wishes) {
    const allFailed = choice.wishes.every(
      (wish) => state.repairs[repairKey(finding.id, choice.id, wish.id)]?.kind === "failed",
    );
    return (
      <article>
        <TradeOff
          state={state}
          finding={finding}
          choice={{ ...choice, wishes: choice.wishes }}
          onPick={onPickFix}
          onRetry={(wish) => onRetry(choice, wish)}
          onBack={onUnanswer}
        />
        {/* A saved example without a fix is still worth moving on from. */}
        {allFailed && state.source !== "paste" ? <div className="mt-8 border-t border-line pt-6">{next}</div> : null}
      </article>
    );
  }

  const repair = choice ? state.repairs[repairKey(finding.id, choice.id)] : undefined;
  return (
    <article>
      {position}
      {!finding.agreed ? (
        <div className="mb-5">
          <Notice title="We're not sure about this one.">
            We read your rules more than once and the readings disagreed. Treat this as a question about the wording.
          </Notice>
        </div>
      ) : finding.type === "OMISSION" ? (
        <div className="mb-5">
          <Notice title="Your rules leave something out.">
            This isn&rsquo;t a contradiction. The rules allow more than one answer, and only your example settles it.
          </Notice>
        </div>
      ) : null}

      {isSoft(finding) ? null : <p className="ga-pen-note mb-1 text-3xl sm:text-4xl" aria-hidden="true">See me.</p>}
      <h1
        data-focus
        tabIndex={-1}
        className={`outline-none ${
          isSoft(finding) ? "text-2xl leading-[1.2] font-semibold sm:text-[2rem]" : "text-[2.125rem] leading-[1.06] font-extrabold sm:text-[3.5rem] sm:leading-[1.02]"
        }`}
      >
        {shortHeadline(finding)}
      </h1>
      {finding.headline.includes(finding.situation.replace(/\.$/, "")) ? null : (
        <p className="mt-4 text-lg text-muted sm:text-xl">{finding.situation}</p>
      )}

      <div className="mt-6 sm:mt-8">
        <Sides finding={finding} text={state.text} isSample={state.source !== "paste"} />
      </div>
      {finding.assumptions.length > 0 ? (
        <p className="my-4 text-sm text-muted">{assumed(finding.assumptions)}</p>
      ) : null}
      {finding.sides.some((side) => side.steps.length > 0) ? (
        <Disclosure summary="Add it up yourself">
          <AddItUp sides={finding.sides} />
        </Disclosure>
      ) : null}

      <section className="mt-8 rounded-2xl bg-sky p-4 sm:p-8" aria-labelledby="question">
        <h2 id="question" className="text-2xl leading-[1.15] font-extrabold sm:text-[2rem]">
          {finding.question}
        </h2>
        <div className="mt-4">
          {choice && repair && repair.kind !== "fixed" ? (
            <>
              <p className="mb-4 text-muted">You chose: {choice.label}</p>
              <RepairProgress
                repair={repair}
                isSample={state.source === "saved"}
                onRetry={() => onRetry(choice)}
                onClear={onUnanswer}
              />
            </>
          ) : (
            <ChoiceButtons
              choices={finding.choices}
              onChoose={(id) => {
                const picked = finding.choices.find((c) => c.id === id);
                if (picked) onChoose(picked);
              }}
            />
          )}
        </div>
      </section>

      {state.policy && finding.agreed ? <AnotherStudent finding={finding} policy={state.policy} text={state.text} /> : null}
      {state.policy ? (
        <div className="mt-8">
          <Disclosure summary="See the rules as code">
            <p className="text-muted">
              Code tests this, not the sentences. If a sentence was misread, it shows here.
            </p>
            <pre tabIndex={0} aria-label="The rules as code" className="ga-board mt-3 overflow-x-auto font-mono text-sm leading-relaxed">
              {policyCode(state.policy)}
            </pre>
          </Disclosure>
        </div>
      ) : null}

      {repair?.kind === "failed" && state.source !== "paste" ? (
        <div className="mt-8 border-t border-line pt-6">{next}</div>
      ) : null}
      <div className="mt-8 empty:hidden">
        <ShareLink state={state} finding={finding} />
      </div>
      <ScopeNote state={state} />
    </article>
  );
}

/** What stands behind the result, and what is missing from it. Folded away: results come first. */
function ScopeNote({ state }: { state: CheckState }) {
  if (state.streaming || state.searching) return null;
  const missing = notChecked(state).length;
  if (!state.search && !state.selfExam && missing === 0) return null;
  return (
    <div className="mt-8">
      <Disclosure summary={missing > 0 ? "What we tried, and what we couldn't check" : "What we tried"}>
        <div className="space-y-6">
          <WhatWeTried state={state} />
          <NotChecked state={state} />
        </div>
      </Disclosure>
    </div>
  );
}

/** The rows right below carry the marks, so here the first sentence is enough. */
function shortHeadline(finding: Finding): string {
  return finding.type === "CONDUCT" ? finding.headline.split(/(?<=\.)\s/)[0] : finding.headline;
}

/** Whole sentences are kept word for word. Bare phrases are joined into one. */
function assumed(items: string[]): string {
  const sentences = items.filter((item) => item.trim().endsWith("."));
  const phrases = items.filter((item) => !item.trim().endsWith("."));
  return [...sentences, ...(phrases.length > 0 ? [`Assumes ${phrases.join("; ")}.`] : [])].join(" ");
}
