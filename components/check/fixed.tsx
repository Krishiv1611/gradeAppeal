"use client";

import { useMemo, useState } from "react";
import { Button, CopyButton, Disclosure, PolicyWords } from "@/components/ui";
import type { Finding, Policy, WhoPays } from "@/lib/contract";
import { everyDay, type Days } from "./days";
import type { FixedRepair } from "./model";
import { Result } from "./result";
import { AddItUp } from "./sides";
import { count, questionForTeacher } from "./words";

/** Old sentence, new sentence, what everyone gets now, and the text to take away. */
export function Fixed({
  finding,
  repair,
  before,
  pays,
  corrected,
  freshReader,
}: {
  finding: Finding;
  repair: FixedRepair;
  before: Policy | null;
  /** Set when the teacher picked one of two fixes. */
  pays: WhoPays | "failed" | undefined;
  corrected: { text: string; fixes: number };
  /** True only if an AI that never saw the old text really re-read the new one. */
  freshReader: boolean;
}) {
  const days = useMemo(() => {
    try {
      return before && repair.policyAfter ? everyDay(before, repair.policyAfter, finding) : null;
    } catch {
      return null;
    }
  }, [before, repair.policyAfter, finding]);

  // The summary ends by saying how it was checked. That is the proof, not the headline.
  const sentences = repair.summary.split(/(?<=\.)\s+/);
  const howChecked = sentences.filter((s) => /^(re-)?checked\b/i.test(s));
  const headline = sentences.filter((s) => !howChecked.includes(s)).join(" ") || repair.summary;
  const byCode = days?.closed ? "Checked by code on every day." : howChecked.join(" ");
  const proof = freshReader ? "Re-read by a fresh AI. Problem gone." : byCode;
  return (
    <div>
      <h1
        data-focus
        tabIndex={-1}
        className="text-[1.75rem] leading-[1.2] font-bold outline-none sm:text-[2.5rem]"
      >
        {headline}
      </h1>
      {proof ? <p className="mt-3 text-lg">{proof}</p> : null}

      <div className="mt-6 space-y-6">
        {repair.edits.map((edit) => (
          <div key={edit.old} className="space-y-4">
            <div>
              <h2 className="text-sm text-muted">Before</h2>
              <p className="mt-1 text-muted">
                <del className="decoration-[1.5px]">
                  <PolicyWords>{edit.old}</PolicyWords>
                </del>
              </p>
            </div>
            <div>
              <h2 className="text-sm text-muted">After</h2>
              <p className="mt-1">
                {edit.new.trim() === "" ? (
                  "This sentence is removed."
                ) : (
                  <ins className="no-underline">
                    <PolicyWords size="large">{edit.new}</PolicyWords>
                  </ins>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-7">
        <CopyButton text={corrected.text} label="Copy corrected rules" />
        {corrected.fixes > 1 ? (
          <p className="mt-3 text-sm text-muted">
            The copy has all {corrected.fixes} fixes in it. Each was checked on its own, not together.
          </p>
        ) : null}
      </div>

      <ul className="mt-8 border-t border-line">
        {repair.sides.map((side, i) => {
          const was = finding.sides[i]?.result;
          return (
            <li key={`${side.label}${i}`} className="flex items-center justify-between gap-4 border-b border-line py-3">
              <span>
                {side.label}
                {was && was !== side.result ? <span className="block text-sm text-muted">was {was}</span> : null}
              </span>
              <span className="text-right">
                <Result value={side.result} size="row" />
              </span>
            </li>
          );
        })}
      </ul>
      {repair.sides.some((s) => s.steps.length > 0) ? (
        <Disclosure summary="Add it up yourself">
          <AddItUp sides={repair.sides} />
        </Disclosure>
      ) : null}
      {pays && pays !== "failed" ? (
        <p className="mt-4 text-sm text-muted tabular-nums">
          The price: {pays.lose === 0 ? "nobody loses" : `${count(pays.lose)} of ${count(pays.students)} invented students lose marks`}
          {pays.lose > 0 && pays.largestLoss ? `, up to ${pays.largestLoss} points` : null}.
        </p>
      ) : null}

      {days ? <OneMoreDay days={days} /> : null}

      <div className="mt-8 border-t border-line pt-6">
        <h2 className="font-semibold">Are you the student?</h2>
        <p className="mt-1 mb-4 text-muted">
          Take a short, polite question instead. It quotes the exact words and accuses nobody.
        </p>
        <CopyButton text={questionForTeacher(finding)} label="Copy a question for my teacher" />
      </div>
    </div>
  );
}

/** Walks the same students along the calendar, one tap at a time. */
function OneMoreDay({ days: { start, days, closed } }: { days: Days }) {
  const first = days.findIndex((d) => d.from === start);
  const later = days.length - first;
  const [shown, setShown] = useState(1);
  const atEnd = shown >= days.length;
  // Forward from the finding's own day, then the days before it.
  const visible = days.filter((_, i) => (i >= first ? i - first < shown : shown > later));

  return (
    <section className="mt-8 border-t border-line pt-6" aria-labelledby="days">
      <h2 id="days" className="text-xl leading-snug font-bold sm:text-2xl">
        Does it hold on other days?
      </h2>
      <ol className="mt-3" aria-live="polite">
        {visible.map(({ from, to, sides }) => (
          <li key={from} className="border-b border-line py-3">
            <h3 className="font-semibold">{dayName(from, to)}</h3>
            <dl className="mt-1 space-y-1 tabular-nums">
              {sides.map((side) => (
                <div key={side.label} className="flex items-baseline justify-between gap-4">
                  <dt>{side.label}</dt>
                  <dd className="text-right">
                    {side.before === side.after ? null : <span className="mr-3 text-sm text-muted">was {side.before}</span>}
                    <span className="font-bold">{side.after}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
      {atEnd ? (
        <p className="mt-4 font-semibold">
          {closed ? "The gap is closed on every day." : "That was every day. The rules don't settle all of them."}
        </p>
      ) : (
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setShown(shown < later ? shown + 1 : days.length)}>
            {shown < later ? "One more day" : "And the days before"}
          </Button>
        </div>
      )}
    </section>
  );
}

function dayName(from: number, to: number): string {
  if (from !== to) return from === 0 ? `Up to ${count(to)} ${to === 1 ? "day" : "days"} late` : `${count(from)} to ${count(to)} days late`;
  return from === 0 ? "On time" : `${count(from)} ${from === 1 ? "day" : "days"} late`;
}
