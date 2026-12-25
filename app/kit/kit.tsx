"use client";

import { useState, type ReactNode } from "react";
import {
  Button,
  CauseMark,
  ChoiceButtons,
  CopyButton,
  CoverStrip,
  Disclosure,
  EffectDots,
  Grade,
  HomeworkSheet,
  LinkButton,
  Notice,
  PolicyText,
  PolicyWords,
  Provenance,
  Steps,
} from "@/components/ui";
import type { Affected, Sample } from "@/lib/contract";

/* Specimen words, written for this page. They are not from a real policy. */
const POLICY = `Specimen policy

Attendance
Each unexcused absence lowers the final grade by one step.
A student who misses three classes cannot earn above a B.

Late work
Work handed in late with no excuse is marked out of 70. Work missed during a suspension may be made up for full credit, and work missed while present is marked out of 50 once it is two days late.

Example
An A- student who misses one class receives a B+.

Extra credit
No extra credit is offered in this course.

Questions
Ask before the deadline, not after it. Bring the marked work with you.`;

function spanOf(words: string) {
  const start = POLICY.indexOf(words);
  return { start, end: start + words.length };
}

const base = {
  id: "handbook",
  title: "Specimen",
  sourceUrl: "",
  text: POLICY,
  findings: [],
  repairs: {},
} satisfies Partial<Sample>;
const recorded: Sample = {
  ...base,
  provenance: { kind: "recorded", model: "specimen-model", at: "2026-01-02T00:00:00Z" },
};
const handEncoded: Sample = {
  ...base,
  provenance: { kind: "hand_encoded", at: "2026-01-02T00:00:00Z", note: "" },
};

/* Made-up crowds, only to show the shapes. */
function crowd(lose: number, gain: number, unknown: number): Affected[] {
  return Array.from({ length: 100 }, (_, i): Affected => {
    const student = { specimen: i };
    if (i < lose) return { student, before: "70", after: "50", effect: "lose" };
    if (i < lose + gain) return { student, before: "50", after: "70", effect: "gain" };
    if (i < 100 - unknown) return { student, before: "100", after: "100", effect: "same" };
    return {
      student,
      before: "The rules do not say",
      after: "The rules do not say",
      effect: "unknown",
    };
  });
}
const LOWER = crowd(23, 0, 6);
const RAISE = crowd(0, 38, 6);
const MIXED = crowd(12, 9, 4);

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-line py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <h2 className="text-lg font-bold">{name}</h2>
      <div className="grid min-w-0 gap-6">{children}</div>
    </section>
  );
}

export function Kit() {
  const [landed, setLanded] = useState(false);
  const [covered, setCovered] = useState(true);
  const [redraw, setRedraw] = useState(0);
  const [picked, setPicked] = useState<Affected>();
  const rows = [
    { who: "Came to class", mark: "50", tag: "A" as const },
    { who: "Skipped, no excuse", mark: "70", tag: "B" as const },
    { who: "Suspended", mark: "100", tag: "C" as const },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-10 sm:px-8">
      <h1 className="text-4xl font-bold sm:text-5xl">Component kit</h1>
      <p className="mb-10 mt-3 max-w-prose text-muted">
        Every component and state. The policy here is specimen text, not a real policy.
      </p>

      <Specimen name="HomeworkSheet, Grade">
        <ul>
          {rows.map((row) => (
            <li
              key={row.who}
              className="flex min-h-28 items-center gap-4 border-b border-line py-4 sm:gap-8"
            >
              <HomeworkSheet size="sm" mark={landed ? row.mark : undefined} />
              <span className="flex-1 text-lg font-semibold leading-tight sm:text-2xl">
                {row.who}
              </span>
              <Grade
                size="hero"
                value={landed ? row.mark : "?"}
                tone={landed ? "ink" : "muted"}
              />
            </li>
          ))}
        </ul>
        <div>
          <Button id="land" onClick={() => setLanded(!landed)}>
            {landed ? "Clear the marks" : "Land the marks"}
          </Button>
        </div>
        <div className="flex flex-wrap items-start gap-6">
          <HomeworkSheet size="lg" mark="70" tag="A" />
          <HomeworkSheet size="lg" mark="100" tag="B" />
          <HomeworkSheet size="md" mark="A-" />
          <HomeworkSheet size="md" />
          <HomeworkSheet size="sm" mark="82.5" />
        </div>
        <div className="flex flex-wrap items-baseline gap-6">
          <Grade value="A-" />
          <Grade value="B+" size="side" />
          <Grade value="82.5" size="hero" />
        </div>
      </Specimen>

      <Specimen name="Grade, words and letters">
        <ul id="words">
          {[
            { who: "Came to class", mark: "Not accepted", letter: "" },
            { who: "Skipped, no excuse", mark: "70", letter: "C" },
            { who: "Suspended", mark: "100", letter: "A" },
          ].map((row) => (
            <li
              key={row.who}
              className="flex min-h-28 items-center gap-3 border-b border-line py-4 sm:gap-8"
            >
              <HomeworkSheet size="sm" mark={landed ? row.mark : undefined} />
              <span className="flex-1 font-semibold leading-tight sm:text-2xl">{row.who}</span>
              <Grade
                size="hero"
                value={landed ? row.mark : "?"}
                letter={landed ? row.letter : ""}
                tone={landed ? "ink" : "muted"}
              />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-baseline gap-6">
          <Grade value="Not accepted" size="side" />
          <Grade value="70" letter="C" size="side" />
          <Grade value="Not accepted" />
          <Grade value="50" letter="F" />
          <Grade value="The rules do not say" size="side" />
        </div>
      </Specimen>

      <Specimen name="EffectDots">
        <div className="grid gap-10">
          <div id="mixed">
            <EffectDots
              dots={MIXED}
              picked={picked}
              onPick={setPicked}
              label="Pick a student to see their marks"
            />
            <p className="mt-4 min-h-6">
              {picked
                ? `Before: ${picked.before}. After: ${picked.after}.`
                : "Tap a dot to see that student."}
            </p>
          </div>
          <EffectDots dots={LOWER} label="Students affected by lowering" />
          <EffectDots dots={RAISE} label="Students affected by raising" />
        </div>
      </Specimen>

      <Specimen name="CauseMark, PolicyWords">
        <div key={redraw} className="grid max-w-prose gap-6">
          <p>
            <PolicyWords size="large">
              <CauseMark tag="A">
                Work missed during a suspension may be made up for full credit, and work missed
                while present is marked out of 50
              </CauseMark>{" "}
              once it is two days late.
            </PolicyWords>
          </p>
          <p>
            <PolicyWords>
              Work handed in late with no excuse is{" "}
              <CauseMark tag="B">marked out of 70</CauseMark>. No tag:{" "}
              <CauseMark>once it is two days late</CauseMark>.
            </PolicyWords>
          </p>
        </div>
        <div>
          <Button variant="secondary" onClick={() => setRedraw(redraw + 1)}>
            Draw again
          </Button>
        </div>
      </Specimen>

      <Specimen name="PolicyText">
        <div className="max-w-prose border border-line [--policy-height:22rem]">
          <PolicyText
            text={POLICY}
            scrollToFirst
            marks={[
              { ...spanOf("Work handed in late with no excuse is marked out of 70."), tag: "A" },
              { ...spanOf("no excuse is marked out of 70. Work missed during"), tag: "B" },
              { ...spanOf("receives a B+"), tag: "C" },
            ]}
          />
        </div>
      </Specimen>

      <Specimen name="CoverStrip">
        <div className="grid gap-6">
          <div>
            <p className="mb-2 font-semibold">Your rule says</p>
            <Grade value="A-" size="side" />
          </div>
          <div>
            <p className="mb-2 font-semibold">Your example says</p>
            <CoverStrip covered={covered} label="Your example's answer, covered">
              <Grade value="B+" size="side" />
            </CoverStrip>
          </div>
        </div>
        <div>
          <Button id="lift" onClick={() => setCovered(!covered)}>
            {covered ? "Lift the strip" : "Cover it again"}
          </Button>
        </div>
      </Specimen>

      <Specimen name="Buttons">
        <div className="flex flex-wrap items-center gap-4">
          <Button>Fix these rules</Button>
          <Button variant="secondary">Try again</Button>
          <Button variant="quiet">Run it live</Button>
          <LinkButton href="/kit" variant="secondary">
            A link
          </LinkButton>
          <Button disabled>Not yet</Button>
          <CopyButton text="Specimen" label="Copy corrected rules" />
        </div>
        <div className="grid max-w-sm gap-4">
          <Button full>Full width</Button>
          <ChoiceButtons
            choices={[
              { id: "no", label: "No" },
              { id: "yes", label: "Yes, that's intended" },
            ]}
            onChoose={() => {}}
          />
          <ChoiceButtons
            disabled
            choices={[
              { id: "a", label: "A-" },
              { id: "b", label: "B+" },
            ]}
            onChoose={() => {}}
          />
        </div>
      </Specimen>

      <Specimen name="Disclosure, Steps">
        <div className="max-w-md">
          <Disclosure summary="Add it up yourself">
            <p>Start at A-. One absence lowers it one step, to B+.</p>
          </Disclosure>
        </div>
        <Steps
          items={[
            { id: "1", label: "Read the policy", state: "done" },
            { id: "2", label: "Answering its example with the answer hidden", state: "active" },
            { id: "3", label: "Look for unfair students", state: "waiting" },
          ]}
        />
      </Specimen>

      <Specimen name="Notice, Provenance">
        <div className="grid max-w-prose gap-6">
          <Notice title="We can't check this sentence">
            It depends on the teacher&apos;s judgement.
          </Notice>
          <Notice tone="problem" title="This rewrite didn't pass our re-check">
            Nothing was changed. Try again.
          </Notice>
          <Provenance sample={recorded} onRunLive={() => {}} />
          <Provenance sample={handEncoded} />
        </div>
      </Specimen>
    </main>
  );
}
