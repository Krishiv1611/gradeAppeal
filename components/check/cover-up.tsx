"use client";

import { useEffect, useRef, useState } from "react";
import { Button, CoverStrip, Grade, PolicyWords } from "@/components/ui";
import type { Finding } from "@/lib/contract";
import { splitExample } from "./model";
import { isMark } from "./result";
import { prefersStill } from "./use-check";

const LIFTS_AFTER_MS = 1200;

/**
 * "Can your rule pass its own example?" Mounted only once the real result is
 * here: the strip hides something that already exists, never a wait.
 */
export function CoverUp({
  example,
  held = false,
  onDone,
}: {
  example: NonNullable<Finding["example"]>;
  /** Keeps the strip down, for the page that shows every state. */
  held?: boolean;
  onDone: () => void;
}) {
  const [covered, setCovered] = useState(true);
  const liftButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const parts = splitExample(example);
  const hidden = "The answer your example gives, covered";
  // Words, or two possible answers, need the smaller size to fit.
  const big =
    example.ruleAnswers.length === 1 && isMark(example.ruleAnswers[0]) && isMark(example.expected)
      ? "[&_.ga-grade]:text-[4.5rem] sm:[&_.ga-grade]:text-[7rem]"
      : "";

  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => setCovered(false), prefersStill() ? 0 : LIFTS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [held]);

  function lift() {
    // The button is about to change: keep the keyboard where it was.
    const hadFocus = document.activeElement === liftButton.current;
    setCovered(false);
    if (hadFocus) requestAnimationFrame(() => nextButton.current?.focus());
  }

  return (
    <section aria-labelledby="cover-title">
      <h1
        id="cover-title"
        data-focus
        tabIndex={-1}
        className="text-[2.125rem] leading-[1.06] font-extrabold outline-none sm:text-[3.5rem] sm:leading-[1.02]"
      >
        Can your rule pass its own example?
      </h1>

      <h2 className="mt-8 font-semibold sm:mt-10">Your example</h2>
      <p className="mt-2 rounded-2xl border-2 border-line p-4 sm:p-6">
        <PolicyWords size="large">
          {parts ? (
            <>
              {parts.before}
              <span className={`inline-block motion-safe:transition-[margin] motion-safe:delay-500 ${covered ? "mx-3" : "mx-0"}`}>
                <CoverStrip covered={covered} label={hidden}>
                  {parts.answer}
                </CoverStrip>
              </span>
              {parts.after}
            </>
          ) : (
            <CoverStrip covered={covered} label={hidden}>
              {example.span.quote}
            </CoverStrip>
          )}
        </PolicyWords>
      </p>

      <div className={`mt-4 grid gap-4 sm:grid-cols-2 ${big}`}>
        <div className="rounded-2xl bg-sky p-4 sm:p-6">
          <h2 className="font-semibold">Your rule says</h2>
          <p className="mt-2">
            <Grade value={example.ruleAnswers.join(" or ")} size="side" />
          </p>
        </div>
        {/* Holds its place from the start, so nothing jumps when the strip lifts. */}
        <div className={`rounded-2xl bg-rose p-4 sm:p-6 ${covered ? "invisible" : ""}`} aria-hidden={covered}>
          <h2 className="font-semibold">Your example says</h2>
          <p className="mt-2">
            <Grade value={example.expected} size="side" />
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mt-8" aria-live="polite">
        <p className={`ga-pen-note text-4xl ${covered ? "invisible" : ""}`}>{covered ? "\u00a0" : "They disagree."}</p>
      </div>
      <div className="mt-5">
        {covered ? (
          <Button key="lift" ref={liftButton} variant="secondary" className="max-sm:w-full" onClick={lift}>
            Lift the strip
          </Button>
        ) : (
          <Button key="next" ref={nextButton} className="max-sm:w-full" onClick={onDone}>
            Show me why
          </Button>
        )}
      </div>
    </section>
  );
}
