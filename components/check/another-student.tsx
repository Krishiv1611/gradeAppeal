"use client";

import { useId, useMemo, useState } from "react";
import { CauseMark, PolicyWords } from "@/components/ui";
import type { Field, Finding, Policy, Student } from "@/lib/contract";
import { spanIsReal } from "./model";
import { Result } from "./result";
import { tryStudent, usedFields } from "./try-student";

/**
 * "Change the student, and watch the mark." The visitor drives the same exact
 * calculation the search uses, so every mark here can be added up by hand.
 */
export function AnotherStudent({ finding, policy, text }: { finding: Finding; policy: Policy; text: string }) {
  const start = finding.sides[0]?.student;
  const fields = useMemo(() => usedFields(policy), [policy]);
  const [student, setStudent] = useState<Student>(start ?? {});
  const result = useMemo(() => {
    try {
      return start ? tryStudent(policy, { ...start, ...student }) : null;
    } catch {
      return null;
    }
  }, [policy, start, student]);
  if (!start || !result || fields.length === 0) return null;
  const spans = result.spans.filter((span) => spanIsReal(text, span));

  return (
    <section className="mt-8 rounded-2xl bg-lilac p-4 sm:p-8" aria-labelledby="another">
      <h2 id="another" className="text-2xl leading-[1.15] font-extrabold sm:text-[2rem]">
        Change the student. Watch the mark.
      </h2>
      <div className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-[1fr_auto]">
        <div className="space-y-5">
          {fields.map((field) => (
            <Control
              key={field.id}
              field={field}
              value={student[field.id] ?? start[field.id]}
              onChange={(value) => setStudent((s) => ({ ...s, [field.id]: value }))}
            />
          ))}
        </div>
        <div className="max-sm:[&_.ga-grade]:text-left! sm:min-w-44 sm:text-right" role="status" aria-live="polite">
          <p className="text-muted">{result.results.length > 1 ? "The rules can give" : "The rules give"}</p>
          {result.results.map(({ text: value, letter }, i) => (
            <p key={value} className="mt-1 flex items-baseline gap-3 sm:justify-end">
              {i > 0 ? <span className="text-muted">or</span> : null}
              <Result value={value} size="hero" />
              {letter ? <span className="text-2xl font-bold">{letter}</span> : null}
            </p>
          ))}
        </div>
      </div>
      {spans.length > 0 ? (
        <ul className="mt-5 space-y-2">
          {spans.map((span) => (
            // A new key per mark, so the highlighter draws again when the words change.
            <li key={`${span.start}-${span.end}`}>
              <PolicyWords>
                <CauseMark>{span.quote}</CauseMark>
              </PolicyWords>
            </li>
          ))}
        </ul>
      ) : null}
      {result.steps.length > 0 ? (
        <ul className="mt-3 text-sm text-muted tabular-nums">
          {result.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-sm text-muted">Worked out by code in your browser. No AI is asked.</p>
    </section>
  );
}

function Control({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: number | string | undefined;
  onChange: (value: number | string) => void;
}) {
  const id = useId();
  if (field.kind === "status") {
    return (
      <fieldset>
        <legend className="font-semibold">{field.label}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {field.values.map((v) => (
            <label
              key={v.id}
              className="flex min-h-11 cursor-pointer items-center rounded-xl border-[1.5px] border-muted bg-paper px-4 has-checked:border-ink has-checked:bg-ink has-checked:font-semibold has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action"
            >
              <input
                type="radio"
                name={id}
                className="sr-only"
                checked={value === v.id}
                onChange={() => onChange(v.id)}
              />
              {v.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  const shown = `${value ?? field.min}${field.unit === "percent" ? "%" : ""}`;
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between gap-4 font-semibold">
        <span>{field.label}</span>
        <span className="text-xl tabular-nums">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        className="mt-1 block h-11 w-full accent-action"
        min={field.min}
        max={field.max}
        step={field.step}
        value={typeof value === "number" ? value : field.min}
        aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
