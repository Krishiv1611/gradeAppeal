"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, CauseMark, Grade, HomeworkSheet, LinkButton, PolicyWords } from "@/components/ui";
import type { OpeningResult, OpeningRow } from "./data";
import styles from "./opening.module.css";

const MARK_LANDS_AT = [150, 550, 950];
/** The highlighter stroke is drawn by CauseMark; its delay is set in the stylesheet (1400 ms). */
const CONCLUSION_AT = 1800;
const DONE = MARK_LANDS_AT.length + 1;

const CHALLENGE = "Would you choose this order?";
const BLANK = "\u00a0";

export function Opening({ rows, children }: { rows: OpeningRow[]; /** Whatever comes below. */ children?: ReactNode }) {
  const [picked, setPicked] = useState<number | null>(null);
  /** 0 before the tap, 1 to 3 as each mark lands, then DONE. */
  const [step, setStep] = useState(0);
  const [day, setDay] = useState<"two" | "three">("two");
  const [switched, setSwitched] = useState(false);
  const timers = useRef<number[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const conclusion = useRef<HTMLDivElement>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const revealed = picked !== null;
  const done = step === DONE;
  const later = day === "three";
  const hasLater = rows.every((r) => r.tomorrow);
  const hasLetters = rows.every((r) => r.letter);

  const todayWords = concludeToday(rows);
  const laterWords = hasLater ? concludeLater(rows) : todayWords;
  const words = later ? laterWords : todayWords;

  function pick(index: number) {
    if (revealed) return;
    setPicked(index);
    if (prefersReducedMotion()) {
      setStep(DONE);
      return;
    }
    const scrolledTo = window.scrollY;
    timers.current = [
      ...MARK_LANDS_AT.map((ms, i) => window.setTimeout(() => setStep(i + 1), ms)),
      window.setTimeout(() => {
        setStep(DONE);
        // On a short phone the conclusion is just below the fold. Bring it in,
        // unless the visitor is already scrolling.
        if (window.scrollY === scrolledTo) bringIn(conclusion.current);
      }, CONCLUSION_AT),
    ];
  }

  function switchDay() {
    setDay(later ? "two" : "three");
    setSwitched(true);
    // The change happens in the rows, which may have scrolled off the top of a phone.
    bringIn(list.current?.querySelector("li"));
  }

  return (
    <main className={styles.page}>
      <p className="ga-pen-note">Real rules. Published by a real school.</p>
      <h1 id="question" className={styles.question}>
        <span>Same perfect homework.</span>{" "}
        <span>
          <Either second={later} a="Two days late." b="Three days late." />
        </span>{" "}
        <span className={styles.asked}>Who gets the highest mark?</span>
      </h1>
      <p className={styles.prompt}>Pick a student. A real school&rsquo;s rules decide.</p>

      <ul
        ref={list}
        className={styles.rows}
        aria-labelledby="question"
        data-letters={hasLetters}
        data-switched={switched}
      >
        {rows.map((row, i) => {
          const landed = step > i;
          return (
            <li key={row.label}>
              <button
                type="button"
                className={styles.row}
                onClick={() => pick(i)}
                aria-disabled={revealed || undefined}
              >
                <span className={styles.sheet} aria-hidden="true">
                  <HomeworkSheet size="sm" />
                </span>
                <span className={styles.who}>
                  <span className={styles.label}>{row.label}</span>{" "}
                  <span className={styles.pick} data-shown={picked === i}>
                    Your pick
                  </span>
                </span>{" "}
                <Result
                  result={landed ? (later && row.tomorrow) || row : null}
                  hasLetters={hasLetters}
                />{" "}
                <RuleWords row={row} later={later} landed={landed} revealed={revealed} />
              </button>
            </li>
          );
        })}
      </ul>

      <div className={styles.next}>
        <p className={styles.about} data-shown={!revealed}>
          Grade Appeal tries grading rules on invented students, to find the unintended grade before a
          real student gets it.
        </p>
        <div ref={conclusion} className={styles.conclusion}>
          {/* Both days are laid out, so the longer one always fits. */}
          <Conclusion words={todayWords} shown={done && !later} />
          {hasLater ? <Conclusion words={laterWords} shown={done && later} /> : null}
        </div>
        <div className={styles.actions}>
          {hasLater ? (
            <div data-shown={done}>
              <Button variant="secondary" full onClick={switchDay}>
                <Either second={later} a="One more day" b="Back to two days" />
              </Button>
            </div>
          ) : null}
          <div data-shown={done}>
            <LinkButton href="/check?sample=handbook" full>
              Fix these rules
            </LinkButton>
          </div>
          <div>
            <LinkButton href="/check?paste=1" variant="secondary" full>
              Paste my own
            </LinkButton>
          </div>
        </div>
      </div>

      <p className={styles.small}>
        Real rules from a US public high school handbook, 2025-26
        {hasLetters ? ", on its own grading scale" : ""}. Assumes the work earns 100, the teacher
        accepts the make-up work, the make-up window is open, and there was no prior arrangement.
        These are marks on this homework, not on the course.
      </p>

      {children}

      <p className={styles.announce} role="status">
        {done
          ? [
              switched ? (later ? "Three days late." : "Two days late.") : "",
              ...rows.map((r) => `${r.label}: ${spoken((later && r.tomorrow) || r)}.`),
              ...words,
              CHALLENGE,
            ]
              .filter(Boolean)
              .join(" ")
          : null}
      </p>
    </main>
  );
}

/** Two texts in one place. The space always fits the longer one. */
function Either({ second, a, b }: { second: boolean; a: string; b: string }) {
  return (
    <span className={styles.either}>
      <span data-shown={!second}>{a}</span>
      <span data-shown={second}>{b}</span>
    </span>
  );
}

function Result({ result, hasLetters }: { result: OpeningResult | null; hasLetters: boolean }) {
  const mark = result?.mark ?? null;
  return (
    <span className={styles.result}>
      {result?.qualifier && mark ? (
        <span
          className={styles.qualifier}
          style={{ "--digits": mark.length } as React.CSSProperties}
        >
          {result.qualifier}
        </span>
      ) : null}{" "}
      <span aria-hidden={mark === null}>
        <Grade size="hero" value={mark ?? BLANK} />
      </span>{" "}
      {hasLetters ? (
        <span className={styles.letter} aria-hidden={mark === null}>
          <Grade size="hero" value={(mark !== null && result?.letter) || BLANK} />
        </span>
      ) : null}
      {mark !== null ? <RedCircle digits={mark.length} /> : null}
      {result === null ? (
        <span className={styles.over} aria-hidden="true">
          <Grade size="hero" value="?" tone="muted" />
        </span>
      ) : null}
      {result?.refused ? (
        <span className={`${styles.over} ${styles.refused}`}>
          <span>
            {result.refused.split(" ").map((word) => (
              <span key={word}>
                {/* Grade has fixed sizes, so one is for phones and one for wider screens. */}
                <span className={styles.phone}>
                  <Grade size="row" value={word} />
                </span>
                <span className={styles.wide}>
                  <Grade size="side" value={word} />
                </span>{" "}
              </span>
            ))}
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** The teacher's pen goes round the mark. */
function RedCircle({ digits }: { digits: number }) {
  return (
    <span className={styles.circle} style={{ "--digits": digits } as React.CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 200 100" preserveAspectRatio="none">
        <path pathLength="100" d="M150 9C108-3 38 3 14 32C-8 62 34 92 98 94C160 96 203 72 192 42C182 16 122 2 60 12" />
      </svg>
    </span>
  );
}

/** Both days' words are laid out from the start, so the row never changes size. */
function RuleWords({
  row,
  later,
  landed,
  revealed,
}: {
  row: OpeningRow;
  later: boolean;
  landed: boolean;
  revealed: boolean;
}) {
  const same = !row.tomorrow || row.tomorrow.quotes.join() === row.quotes.join();
  const layers = same ? [row.quotes] : [row.quotes, row.tomorrow!.quotes];
  const current = same || !later ? 0 : 1;
  return (
    <span className={styles.words} data-ruled={!revealed}>
      {layers.map((quotes, layer) => (
        <span key={layer} data-shown={landed && layer === current}>
          <PolicyWords>
            {quotes.map((quote, q) => (
              <span key={quote}>
                {q > 0 ? " \u2026 " : null}
                {revealed && layer === current ? <CauseMark>{quote}</CauseMark> : quote}
              </span>
            ))}
          </PolicyWords>
        </span>
      ))}
    </span>
  );
}

function Conclusion({ words, shown }: { words: string[]; shown: boolean }) {
  return (
    <p data-shown={shown}>
      {words.map((line) => (
        <span key={line}>{line} </span>
      ))}
      <span className={styles.challenge}>{CHALLENGE}</span>
    </p>
  );
}

/*
  Each sentence is only used when the computed results say exactly that. They are
  about the mark on this homework: the passing line is for report grades, so never
  say that a student fails or passes. They cover these two days only: one day late,
  the first two students tie.
*/

function concludeToday([came, skipped]: OpeningRow[]): string[] {
  return came.passes === false && skipped.passes === true
    ? [
        "On this homework, coming to class gets a failing mark.",
        "Skipping gets a passing one.",
      ]
    : ["Skipping beat coming to class."];
}

function concludeLater([came, skipped]: OpeningRow[]): string[] {
  if (came.tomorrow?.refused && skipped.tomorrow?.passes) {
    return [
      "This homework is refused if you came to class.",
      "Skipping still gets a passing mark.",
    ];
  }
  const beats =
    skipped.tomorrow?.mark && Number(skipped.tomorrow.mark) > Number(came.tomorrow?.mark ?? -1);
  return beats ? ["Three days late, skipping beats coming to class."] : ["One more day changes the marks."];
}

function spoken(r: OpeningResult): string {
  if (r.mark === null) return r.refused ?? "";
  return `${r.qualifier ? `${r.qualifier} ` : ""}${r.mark}${r.letter ? `, ${r.letter}` : ""}`;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function bringIn(element: Element | null | undefined) {
  element?.scrollIntoView({
    block: "nearest",
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}
