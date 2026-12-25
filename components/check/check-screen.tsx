"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, Disclosure, LinkButton, Notice, PolicyText, Provenance, Steps } from "@/components/ui";
import type { Sample } from "@/lib/contract";
import { dismissed } from "@/lib/client/dismissed";
import { ownKeyHelps, problemFor, STAGES } from "./copy";
import { CoverUp } from "./cover-up";
import { NotChecked, WhatWeTried } from "./coverage";
import { FindingView } from "./finding-view";
import {
  chosenFix, currentFinding, marksOf, nextProblem, notChecked, playsCoverUp, repairKey, screenOf, stepOf, type CheckState, type Tag,
} from "./model";
import { OwnKey } from "./own-key-field";
import { PasteForm, SampleLinks } from "./paste-form";
import { useCheck } from "./use-check";

/** Results get their own address, so Back returns to the box and "Paste my own" always works. */
const RESULTS_URL = "/check?view=results";

export function CheckScreen({
  sample,
  missingSample = false,
  initial,
  held = false,
}: {
  sample: Sample | null;
  missingSample?: boolean;
  /** A state to start from: a result that came by link, or the page that shows every state. */
  initial?: CheckState;
  held?: boolean;
}) {
  const { state, dispatch, check, repair, answer, stopEverything } = useCheck(sample, initial);
  const intendedIds = useSyncExternalStore(dismissed.subscribe, dismissed.get, dismissed.getServer);
  const screen = screenOf(state, intendedIds);
  const finding = currentFinding(state);
  const isIntended = finding !== null && intendedIds.includes(finding.id);
  const busy = state.streaming || state.searching;

  /* The address: leaving the results address means "back to the box". */
  const atResults = useSearchParams().get("view") === "results";
  const wasAtResults = useRef(atResults);
  useEffect(() => {
    const left = wasAtResults.current && !atResults;
    wasAtResults.current = atResults;
    if (!left) return;
    stopEverything();
    dispatch({ do: "paste_again" });
  }, [atResults, dispatch, stopEverything]);

  /* Focus follows the content when it is replaced, and never otherwise. */
  const page = useRef<HTMLDivElement>(null);
  const place = placeOf(state, screen, isIntended);
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    // The last one is the newest: a fix in progress sits below its finding.
    const target = [...(page.current?.querySelectorAll<HTMLElement>("[data-focus]") ?? [])].at(-1);
    if (!target) return;
    target.focus({ preventScroll: true });
    // The header stays on screen, so what is new has to land below it.
    const header = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
    const { top, bottom } = target.getBoundingClientRect();
    if (top < header || bottom > window.innerHeight) window.scrollBy({ top: top - header - 24 });
  }, [place]);

  function go(text: string) {
    if (!atResults) window.history.pushState(null, "", RESULTS_URL);
    void check(text, "paste");
  }

  function backToBox() {
    // Undoes the pushState above, which resets the screen.
    if (atResults) window.history.back();
    else {
      stopEverything();
      dispatch({ do: "paste_again" });
    }
  }

  if (screen === "paste") {
    return (
      <Page innerRef={page} wide>
        {missingSample ? (
          <div className="mb-8">
            <Notice tone="problem" title="That saved example isn't here.">
              It couldn&rsquo;t be opened. You can still paste your own rules.
            </Notice>
          </div>
        ) : null}
        <PasteForm
          text={state.text}
          failure={state.failure}
          onType={(text) => dispatch({ do: "type", text })}
          onGo={go}
        />
      </Page>
    );
  }

  const source =
    sample && state.source === "saved" ? (
      <SourceLine>
        <p>{sample.title}</p>
        <Provenance sample={sample} onRunLive={() => void check(sample.text, "live-sample")} />
      </SourceLine>
    ) : sample ? (
      <SourceLine>
        <p>{sample.title}. {busy ? "Running live now." : "This was a live run."}</p>
        <Button
          variant="quiet"
          onClick={() => {
            stopEverything();
            dispatch({ do: "open_sample", sample });
          }}
        >
          Back to the saved example
        </Button>
      </SourceLine>
    ) : null;

  if (screen === "cover_up" && finding && playsCoverUp(finding)) {
    return (
      <Page innerRef={page}>
        {source}
        <CoverUp
          key={finding.id}
          example={finding.example}
          held={held}
          onDone={() => dispatch({ do: "cover_done" })}
        />
      </Page>
    );
  }

  const fix = finding && !isIntended ? chosenFix(state, finding.id) : null;
  const shownText = fix ? fix.repair.newText : state.text;
  const shownSides = fix ? fix.repair.sides : finding && !isIntended ? finding.sides : [];

  return (
    <Page innerRef={page}>
      {source}
      {result()}
      {screen === "checking" && state.source === "saved" ? null : (
        <div className="mt-8">
          <WholePolicy
            summary={fix ? "Read the corrected rules" : "Read the whole policy"}
            text={shownText}
            marks={marksOf(shownText, shownSides)}
          />
        </div>
      )}
      <Announcer count={state.findings.length} />
    </Page>
  );

  function result(): ReactNode {
    if (screen === "finding" && finding) {
      const id = finding.id;
      return (
        <>
          <FindingView
            key={id}
            state={state}
            finding={finding}
            intended={isIntended}
            freshReader={state.source !== "saved" || sample?.provenance.kind === "recorded"}
            next={
              <WhatNext
                state={state}
                sample={sample}
                intended={intendedIds}
                onSelect={(next) => dispatch({ do: "select", id: next })}
              />
            }
            onSelect={(next) => dispatch({ do: "select", id: next })}
            onChoose={(choice) => (choice.wanted === null ? dismissed.add(id) : answer(finding, choice))}
            onPickFix={(wishId) => dispatch({ do: "pick_fix", id, wishId })}
            onRetry={(choice, wish) => void repair(finding, choice, wish, { live: true })}
            onUnanswer={() => dispatch({ do: "unanswer", id })}
            onBringBack={() => dismissed.remove(id)}
          />
          {busy ? <StillChecking state={state} /> : null}
          {state.failure ? <StoppedShort state={state} onAgain={checkAgain} /> : null}
        </>
      );
    }

    if (screen === "checking") {
      return (
        <section aria-labelledby="checking">
          <p className="ga-pen-note mb-1 text-3xl sm:text-4xl" aria-hidden="true">Marking&hellip;</p>
          <Title id="checking">Checking your rules</Title>
          <div className="mt-6 rounded-2xl bg-sky p-5 sm:mt-8 sm:p-7">
            <Steps
              items={STAGES.filter((s) => state.source !== "saved" || s.id === "search").map((s) => ({
                ...s,
                state: state.stages[s.id],
              }))}
            />
          </div>
          {state.selfExam ? <p className="mt-6">{examLine(state.selfExam)}</p> : null}
          <div className="mt-6">
            <Button variant="secondary" onClick={sample ? reopen : backToBox}>
              Stop
            </Button>
          </div>
        </section>
      );
    }

    if (screen === "failed" && state.failure) {
      const problem = problemFor(state.failure);
      const keyHelps = ownKeyHelps(state.failure.code);
      return (
        <section>
          <div data-focus tabIndex={-1} className="outline-none">
            <Notice tone="problem" title={problem.title}>
              {sample ? "The saved example still works." : `${problem.next} Your text is still here.`}
            </Notice>
          </div>
          {keyHelps ? <OwnKey onUse={checkAgain} /> : null}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button variant={keyHelps ? "secondary" : "primary"} onClick={checkAgain}>Try again</Button>
            <Button variant="quiet" onClick={sample ? reopen : backToBox}>
              {sample ? "Back to the saved example" : "Back to my text"}
            </Button>
          </div>
        </section>
      );
    }

    if (screen === "cannot_check") {
      return (
        <section aria-labelledby="cannot">
          <Title id="cannot">We can&rsquo;t check this.</Title>
          <p className="mt-3 text-muted">
            {state.selfExam?.examplesFound
              ? "Your worked example held up, but the rest depends on something the rules leave open."
              : "These rules depend on something we can't add up."}
          </p>
          <div className="mt-6 border-t border-line pt-6">
            <NotChecked state={state} />
          </div>
          <AfterResult onBack={backToBox} sample={sample} />
        </section>
      );
    }

    if (state.source === "saved" && !state.search) {
      return (
        <section>
          <Title>This saved example has no result yet.</Title>
          <p className="mt-3">Run it live to check it now, or paste your own rules.</p>
          <AfterResult onBack={backToBox} sample={sample} />
        </section>
      );
    }

    const missing = notChecked(state).length > 0;
    return (
      <section aria-labelledby="nothing">
        <Title id="nothing">We didn&rsquo;t find a problem in what we could check.</Title>
        <p className="mt-3 text-muted">That isn&rsquo;t a promise that there isn&rsquo;t one. Here is what we did.</p>
        <h2 className="mt-8 border-t border-line pt-6 text-xl font-bold">What we tried</h2>
        <div className="mt-3">
          <WhatWeTried state={state} />
        </div>
        {missing ? (
          <>
            <h2 className="mt-8 border-t border-line pt-6 text-xl font-bold">What we couldn&rsquo;t check</h2>
            <div className="mt-4">
              <NotChecked state={state} />
            </div>
          </>
        ) : null}
        {state.failure ? <StoppedShort state={state} onAgain={checkAgain} /> : null}
        <AfterResult onBack={backToBox} sample={sample} />
      </section>
    );
  }

  function checkAgain() {
    void check(state.text, sample ? "live-sample" : "paste");
  }

  function reopen() {
    if (!sample) return;
    stopEverything();
    dispatch({ do: "open_sample", sample });
  }
}

/** Changes only when the content someone is reading is replaced by something else. */
function placeOf(state: CheckState, screen: string, intended: boolean): string {
  const finding = currentFinding(state);
  if (!finding) return screen;
  const step = stepOf(state, finding);
  const answer = state.answers[finding.id];
  // Two fixes land one by one. Neither should move anyone.
  const single = step === "single" && answer ? state.repairs[repairKey(finding.id, answer.choiceId)]?.kind : "";
  return [screen, finding.id, intended ? "intended" : step, single].join(":");
}

/** Drawn when opened, so it can scroll straight to the highlight. */
function WholePolicy({
  summary,
  text,
  marks,
}: {
  summary: string;
  text: string;
  marks: { start: number; end: number; tag?: Tag }[];
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const details = box.current?.querySelector("details");
    if (!details) return;
    const onToggle = () => setOpen(details.open);
    details.addEventListener("toggle", onToggle);
    return () => details.removeEventListener("toggle", onToggle);
  }, []);
  return (
    <div ref={box}>
      <Disclosure summary={summary}>
        <div className="min-h-24 [--policy-height:65dvh]">
          {open ? <PolicyText text={text} marks={marks} scrollToFirst /> : null}
        </div>
      </Disclosure>
    </div>
  );
}

/** One sheet of paper. The paste page is wider and lays out its own. */
function Page({
  innerRef,
  wide = false,
  children,
}: {
  innerRef: React.Ref<HTMLDivElement>;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main ref={innerRef} className="w-full flex-1 px-[clamp(0.75rem,4vw,3rem)] pt-6 pb-20 sm:pt-10">
      <div className={`mx-auto w-full ${wide ? "max-w-[72rem]" : "ga-card max-w-[60rem] px-4 py-6 sm:p-8 lg:px-12 lg:pt-9 lg:pb-12"}`}>
        {children}
      </div>
    </main>
  );
}

function SourceLine({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 border-b-[1.5px] border-line pb-3 text-sm text-muted sm:mb-8">
      {children}
    </div>
  );
}

function Title({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h1 id={id} data-focus tabIndex={-1} className="text-[2rem] leading-[1.08] font-extrabold outline-none sm:text-[3rem]">
      {children}
    </h1>
  );
}

function examLine({ examplesFound, checked }: { examplesFound: number; checked: number }): string {
  if (examplesFound === 0) return "No worked example here, so we're trying invented students instead.";
  if (checked === 0) return "We found a worked example, but couldn't answer it from the rules alone.";
  return "Your rules gave the same answer as your worked example. Still looking.";
}

/** The first result is up while the rest of the check goes on. */
function StillChecking({ state }: { state: CheckState }) {
  const active = STAGES.filter((stage) => state.stages[stage.id] === "active").at(-1);
  return (
    <p className="mt-8 border-t border-line pt-5 text-muted" role="status">
      Still checking the rest{active ? `: ${active.label.charAt(0).toLowerCase()}${active.label.slice(1)}` : ""}.
    </p>
  );
}

function StoppedShort({ state, onAgain }: { state: CheckState; onAgain: () => void }) {
  if (!state.failure) return null;
  return (
    <div className="mt-8">
      <Notice tone="problem" title="The rest of the check didn't finish.">
        {problemFor(state.failure).title} What you see here still stands.
      </Notice>
      {ownKeyHelps(state.failure.code) ? <OwnKey onUse={onAgain} /> : null}
    </div>
  );
}

/** Tells a screen reader that more arrived, without moving anyone. */
function Announcer({ count }: { count: number }) {
  return (
    <p className="sr-only" role="status">
      {count > 1 ? `${count} findings so far.` : ""}
    </p>
  );
}

function WhatNext({
  state,
  sample,
  intended,
  onSelect,
}: {
  state: CheckState;
  sample: Sample | null;
  intended: readonly string[];
  onSelect: (id: string) => void;
}) {
  const waiting = nextProblem(state, intended);
  const toNext = waiting ? (
    <Button variant={sample?.id === "handbook" ? "quiet" : "secondary"} onClick={() => onSelect(waiting.id)}>
      See the next problem
    </Button>
  ) : null;

  return (
    <div className="flex flex-col items-start gap-2 max-sm:items-stretch">
      {sample?.id === "handbook" ? (
        <LinkButton href="/check?sample=own-example" variant="secondary">Next: a rule that fails its own exam</LinkButton>
      ) : null}
      {toNext}
      {sample?.id === "handbook" && toNext ? null : (
        <LinkButton href="/check" variant={toNext || sample?.id === "handbook" ? "quiet" : "secondary"}>
          {sample ? "Paste my own" : "Check different rules"}
        </LinkButton>
      )}
    </div>
  );
}

function AfterResult({ onBack, sample }: { onBack: () => void; sample: Sample | null }) {
  return (
    <div className="mt-8">
      {sample ? (
        <LinkButton href="/check">Paste my own</LinkButton>
      ) : (
        <Button variant="secondary" onClick={onBack}>
          Edit my text and check again
        </Button>
      )}
      {sample ? null : (
        <div className="mt-8 border-t border-line pt-6">
          <SampleLinks wide />
        </div>
      )}
    </div>
  );
}
