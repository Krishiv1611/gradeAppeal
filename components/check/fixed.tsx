"use client";

import { useMemo } from "react";
import { CopyButton, Disclosure, PolicyWords } from "@/components/ui";
import type { Finding, Policy, WhoPays } from "@/lib/contract";
import { everyDay, type Days } from "./days";
import type { FixedRepair } from "./model";
import { redline } from "./redline";
import { SaveReport } from "./report";
import { Result } from "./result";
import styles from "./check.module.css";
import { AddItUp } from "./sides";
import { atMost, changeMemo, count, mailTo, questionForTeacher } from "./words";

/** Old sentence, new sentence, what everyone gets now, and the text to take away. */
export function Fixed({
  finding,
  repair,
  before,
  pays,
  corrected,
  freshReader,
  unchecked,
}: {
  finding: Finding;
  repair: FixedRepair;
  before: Policy | null;
  /** Set when the teacher picked one of two fixes. */
  pays: WhoPays | "failed" | undefined;
  corrected: { text: string; fixes: number };
  /** True only if an AI that never saw the old text really re-read the new one. */
  freshReader: boolean;
  unchecked: { quote?: string; why: string }[];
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
  const proof = freshReader
    ? `Re-read by a fresh AI, then checked by code${days?.closed ? " on every day" : ""}.`
    : byCode;
  const memo = changeMemo({ finding, edits: repair.edits, pays, checked: proof || null, unchecked });
  const question = questionForTeacher(finding);
  const mail = mailTo("A question about the grading rules", question);
  return (
    <div>
      <div className="rounded-2xl bg-mint p-5 sm:p-8">
        <h1
          data-focus
          tabIndex={-1}
          className="text-[2rem] leading-[1.08] font-extrabold outline-none sm:text-[3rem]"
        >
          {headline}
        </h1>
        <p className="mt-4 flex items-center gap-4 text-lg font-semibold">
          <svg className={styles.tick} viewBox="0 0 48 40" aria-hidden="true">
            <path pathLength="100" d="M4 23C9 26 13 31 16 36C22 21 31 10 44 4" />
          </svg>
          {proof}
        </p>
      </div>

      <div className="mt-6 space-y-6">
        {repair.edits.map((edit) => (
          <Redline key={edit.old} edit={edit} />
        ))}
      </div>

      <div className="mt-7">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap">
          <div>
            <CopyButton text={corrected.text} label="Copy corrected rules" />
          </div>
          <div>
            <CopyButton
              text={memo}
              label="Copy a change memo"
              variant="secondary"
            />
          </div>
          <div>
            <SaveReport memo={memo} rules={corrected.text} />
          </div>
        </div>
        {corrected.fixes > 1 ? (
          <p className="mt-3 text-sm text-muted">
            The copy has all {corrected.fixes} fixes in it. Each was checked on its own, not together.
          </p>
        ) : null}
      </div>

      <ul className="mt-8 mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
        {repair.sides.map((side, i) => {
          const was = finding.sides[i]?.result;
          return (
            <li key={`${side.label}${i}`} className="flex items-center justify-between gap-4 rounded-2xl border-2 border-line p-4">
              <span className="font-semibold">
                {side.label}
                {was && was !== side.result ? <span className="block text-sm font-normal text-muted">was {was}</span> : null}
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
          {pays.lose > 0 && pays.largestLoss ? `, ${atMost(pays.largestLoss)}` : null}.
        </p>
      ) : null}

      {days ? <EveryDay days={days} /> : null}

      <div className="mt-8 rounded-2xl bg-lilac p-4 sm:p-6">
        <h2 className="text-lg font-bold">Are you the student?</h2>
        <p className="mt-1 mb-4 text-muted">
          Take a short, polite question instead. It quotes the exact words and accuses nobody.
        </p>
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div>
            <CopyButton text={question} label="Copy a question for my teacher" variant="secondary" />
          </div>
          {mail ? (
            <a href={mail} className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4">
              Open it in my email
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Old and new side by side, with only the changed words marked. */
function Redline({ edit }: { edit: { old: string; new: string } }) {
  const parts = redline(edit.old, edit.new);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border-2 border-line p-4 sm:p-5">
        <h2 className="text-sm font-semibold">Before</h2>
        <p className="mt-1 text-muted">
          <PolicyWords size="large">
            {parts.head}
            {parts.old ? <del className="decoration-[1.5px]">{parts.old}</del> : null}
            {parts.tail}
          </PolicyWords>
        </p>
      </div>
      <div className="rounded-2xl border-2 border-board p-4 sm:p-5">
        <h2 className="text-sm font-semibold">After</h2>
        <p className="mt-1">
          {edit.new.trim() === "" ? (
            "This sentence is removed."
          ) : (
            <PolicyWords size="large">
              {parts.head}
              {parts.new ? <ins className="font-semibold decoration-[1.5px] underline-offset-4">{parts.new}</ins> : null}
              {parts.tail}
            </PolicyWords>
          )}
        </p>
      </div>
    </div>
  );
}

/** The same students on every day the rules cover, before and after. */
function EveryDay({ days: { days, closed } }: { days: Days }) {
  return (
    <section className="mt-8 border-t border-line pt-6" aria-labelledby="days">
      <h2 id="days" className="text-2xl leading-[1.15] font-extrabold sm:text-[2rem]">
        {closed ? "The gap is closed on every day." : "The gap isn't closed on every day."}
      </h2>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2">
        {days.map(({ from, to, sides }) => (
          <li key={from} className="rounded-2xl border-2 border-line p-4">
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
    </section>
  );
}

function dayName(from: number, to: number): string {
  if (from !== to) return from === 0 ? `Up to ${count(to)} ${to === 1 ? "day" : "days"} late` : `${count(from)} to ${count(to)} days late`;
  return from === 0 ? "On time" : `${count(from)} ${from === 1 ? "day" : "days"} late`;
}
