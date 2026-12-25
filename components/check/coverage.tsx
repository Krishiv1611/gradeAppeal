import { Disclosure, PolicyWords } from "@/components/ui";
import { notChecked, studentsTried, type CheckState } from "./model";

const FIRST_FEW = 3;

/** What was tried, in numbers that came from the search itself. */
export function WhatWeTried({ state }: { state: CheckState }) {
  const { search, policy, selfExam } = state;
  const agreed = selfExam ? selfExam.checked - state.findings.filter((f) => f.example).length : 0;
  return (
    <ul className="space-y-3">
      {selfExam && selfExam.examplesFound > 0 ? (
        <li>
          {selfExam.checked === 0
            ? "We found a worked example, but couldn't answer it from the rules alone."
            : agreed > 0
              ? `We covered the answer to ${agreed === 1 ? "a worked example" : `${agreed} worked examples`} and your rules gave the same one.`
              : "We covered your worked example's answer and asked your rules for it."}
        </li>
      ) : null}
      {selfExam?.examplesFound === 0 && search ? (
        <li>No worked example here, so we tried invented students instead.</li>
      ) : null}
      {search ? (
        <li>
          {search.exhaustive
            ? `We tried every student your rules allow for: ${search.tried.toLocaleString("en-US")}.`
            : `We tried ${search.tried.toLocaleString("en-US")} invented students. That isn't every possible one.`}
          {policy && policy.fields.length > 0 ? (
            <ul className="mt-2 space-y-1 border-l border-line pl-4 text-muted">
              {studentsTried(policy).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
        </li>
      ) : null}
    </ul>
  );
}

/** The exact sentence, and why. */
export function NotChecked({ state }: { state: CheckState }) {
  const items = notChecked(state);
  if (items.length === 0) return null;
  const rest = items.slice(FIRST_FEW);
  return (
    <div className="space-y-5">
      <Reasons items={items.slice(0, FIRST_FEW)} />
      {rest.length > 0 ? (
        <Disclosure summary={`Show ${rest.length} more`}>
          <Reasons items={rest} />
        </Disclosure>
      ) : null}
    </div>
  );
}

function Reasons({ items }: { items: { quote?: string; why: string }[] }) {
  return (
    <ul className="space-y-5">
      {items.map((item) => (
        <li key={`${item.quote}${item.why}`}>
          {item.quote ? (
            <p>
              <PolicyWords>&ldquo;{item.quote.trim()}&rdquo;</PolicyWords>
            </p>
          ) : null}
          <p className={item.quote ? "mt-1 text-muted" : undefined}>{item.why}</p>
        </li>
      ))}
    </ul>
  );
}
