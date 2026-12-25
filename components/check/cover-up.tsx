"use client";

import { useEffect, useRef, useState } from "react";
import { Button, CoverStrip, Grade, PolicyWords } from "@/components/ui";
import type { Finding } from "@/lib/contract";
import { splitExample } from "./model";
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
        className="text-[1.875rem] leading-[1.15] font-bold outline-none sm:text-[3rem]"
      >
        Can your rule pass its own example?
      </h1>

      <h2 className="mt-8 text-muted sm:mt-10">Your example</h2>
      <p className="mt-2">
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

      <div className="mt-8 grid gap-x-10 gap-y-6 border-t border-line pt-6 sm:mt-10 sm:grid-cols-2 sm:pt-8">
        <div>
          <h2 className="text-muted">Your rule says</h2>
          <p className="mt-2">
            <Grade value={example.ruleAnswers.join(" or ")} size="side" />
          </p>
        </div>
        {/* Holds its place from the start, so nothing jumps when the strip lifts. */}
        <div className={covered ? "invisible" : undefined} aria-hidden={covered}>
          <h2 className="text-muted">Your example says</h2>
          <p className="mt-2">
            <Grade value={example.expected} size="side" />
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mt-8" aria-live="polite">
        <p className={`text-xl font-bold ${covered ? "invisible" : ""}`}>{covered ? "\u00a0" : "They disagree."}</p>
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
