"use client";

import { useDeferredValue, useEffect, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { beyondMarks, count } from "@/components/check/words";
import { Button, Grade, LinkButton } from "@/components/ui";
import type { Policy } from "@/lib/contract";
import { DAYS, MARKS, NEVER, regrade, SCHOOL, type Rules } from "./rules";
import styles from "./playground.module.css";

const PAIRS = count(MARKS * DAYS);
const late = (day: number) => (day === 0 ? "on time" : day === 1 ? "1 day late" : `${day} days late`);
const isSchool = (rules: Rules) => (Object.keys(SCHOOL) as (keyof Rules)[]).every((key) => rules[key] === SCHOOL[key]);

/** Move the handbook's numbers and every invented student is marked again, here in the browser. */
export function Playground({ policy, heading: Heading = "h2" }: { policy: Policy; heading?: "h2" | "h3" }) {
  const [rules, setRules] = useState(SCHOOL);
  // The slider moves at once. The map follows as fast as it can.
  const settled = useDeferredValue(rules);
  const { unfair, runs, pays, pair } = useMemo(() => regrade(policy, settled), [policy, settled]);
  const [picked, setPicked] = useState({ mark: 100, day: 2 });

  const set = (change: Partial<Rules>) => setRules((now) => ({ ...now, ...change }));
  const { came, skipped, verdict } = pair(picked.mark, picked.day);
  const situation = `Both did work worth ${picked.mark} and handed it in ${late(picked.day)}.`;
  const price =
    pays.changed === 0
      ? isSchool(settled) ? "These are the school's own numbers. Move one to start." : "Nobody's marks change."
      : `Of 3,333 invented students, ${pays.lose === 0 ? "nobody loses" : `${count(pays.lose)} lose`} marks and ${pays.gain === 0 ? "nobody gains" : `${count(pays.gain)} gain`}.`;
  const result = `${unfair === 0 ? "Fixed. Nobody gains by skipping." : `${count(unfair)} of ${PAIRS} pairs: skipping gets more.`} ${price}`;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-7">
      <div
        className={`rounded-2xl px-4 py-3 max-lg:sticky max-lg:top-[4.25rem] max-lg:z-2 max-lg:shadow-lg sm:px-7 sm:py-5 lg:col-span-2 lg:flex lg:items-center lg:justify-between lg:gap-10 ${unfair === 0 ? "bg-mint" : "bg-rose"}`}
      >
        {unfair === 0 ? (
          <p className="text-[1.375rem] leading-tight font-extrabold sm:text-4xl">Fixed. Nobody gains by skipping.</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-3 leading-tight">
            <span className="text-4xl font-extrabold text-pen tabular-nums sm:text-6xl">{count(unfair)}</span>
            <span className="font-semibold sm:text-xl">of {PAIRS} pairs: skipping gets more</span>
          </p>
        )}
        <div className="mt-1 lg:mt-0 lg:max-w-[25rem]">
          <p className="sm:text-lg">
            {pays.changed > 0 ? <strong>Who pays? </strong> : null}
            {price}
          </p>
          {pays.changed > 0 ? <p className="text-sm leading-snug">{beyondMarks(pays).join(" ")}</p> : null}
        </div>
      </div>

      <div className="ga-card p-4 sm:p-7 lg:col-start-2 lg:row-start-2">
        <Heading className="text-xl font-bold">Change the rules</Heading>
        <div className="mt-4 space-y-5">
          <Slider label="Came to class, two or more days late: at most" value={rules.most} shown={String(rules.most)} max={100} step={5} onChange={(most) => set({ most })} />
          <Slider label="Skipped, no excuse: share of the mark kept" value={rules.kept} shown={`${rules.kept}%`} max={100} step={5} onChange={(kept) => set({ kept })} />
          <div>
            <Slider
              label="Came to class: late work is refused from"
              value={rules.refusedFrom}
              shown={rules.refusedFrom === NEVER ? "never" : `day ${rules.refusedFrom}`}
              min={3}
              max={NEVER}
              onChange={(refusedFrom) => set({ refusedFrom })}
            />
            <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                className="size-5 flex-none accent-action"
                checked={rules.refuseBoth}
                onChange={(event) => set({ refuseBoth: event.target.checked })}
              />
              Refuse it after skipping, too
            </label>
          </div>
        </div>
        <div className="mt-5">
          <Button variant="secondary" full disabled={isSchool(rules)} onClick={() => setRules(SCHOOL)}>
            Back to the school&rsquo;s rules
          </Button>
        </div>
        <div className="mt-2">
          <LinkButton href="/check?sample=handbook" variant="quiet" full>
            See two prepared fixes
          </LinkButton>
        </div>
        <p className="mt-3 text-sm text-muted">
          No AI here. Code tries every mark and every day again each time you move something.
        </p>
      </div>

      <div className="ga-card p-4 sm:p-7 lg:col-start-1 lg:row-start-2">
        <Heading className="text-xl font-bold">Every mark, on every day</Heading>
        <p className="mt-1 text-muted">
          Each point is two students with the same work on the same day. One came to class, one skipped. Pick a point to meet them.
        </p>
        <div className="mt-4">
          <PairMap runs={runs} picked={picked} onPick={setPicked} said={`${situation} Came to class: ${came}. Skipped: ${skipped}. ${verdict}`} />
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <p>{situation}</p>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            {[["Came to class", came], ["Skipped, no excuse", skipped]].map(([who, mark]) => (
              <div key={who}>
                <dt className="font-semibold">{who}</dt>
                <dd className="mt-1">
                  <Grade value={mark} size="side" />
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 font-bold">{verdict}</p>
        </div>
      </div>

      <p className="text-sm text-muted lg:col-span-2">
        The start is a real US public high school handbook, 2025-26. Assumes the teacher accepts the make-up work, the
        make-up window is open, and there was no prior arrangement. These are changes you make here. The school&rsquo;s
        rules stay as published. &ldquo;Who pays&rdquo; counts all {count(pays.students)} invented students,
        suspended ones included, against the school&rsquo;s own rules. Not a prediction about a class.
      </p>
      <Announcer text={result} quiet={isSchool(rules)} />
    </div>
  );
}

function Slider({
  label,
  value,
  shown,
  min = 0,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  shown: string;
  min?: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex items-end justify-between gap-4 leading-snug font-semibold">
        <span>{label}</span>
        <span className="flex-none text-2xl font-extrabold whitespace-nowrap text-action tabular-nums">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        className="mt-1 block h-11 w-full cursor-pointer accent-action"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

type Spot = { mark: number; day: number };

/** The whole map is one control: tap, hover or drag, or use the arrow keys. */
function PairMap({
  runs,
  picked,
  onPick,
  said,
}: {
  runs: { day: number; from: number; to: number }[];
  picked: Spot;
  onPick: (spot: Spot) => void;
  /** The picked pair in words, for screen readers. */
  said: string;
}) {
  const share = (n: number, of: number) => `${(n / of) * 100}%`;

  function pick(mark: number, day: number) {
    onPick({ mark: Math.min(MARKS - 1, Math.max(0, mark)), day: Math.min(DAYS - 1, Math.max(0, day)) });
  }

  function pickAt(event: { clientX: number; clientY: number; currentTarget: Element }) {
    const box = event.currentTarget.getBoundingClientRect();
    pick(
      Math.floor(((event.clientX - box.left) / box.width) * MARKS),
      Math.floor(((event.clientY - box.top) / box.height) * DAYS),
    );
  }

  function onKeyDown(event: KeyboardEvent) {
    const { mark, day } = picked;
    const by = event.shiftKey ? 10 : 1;
    const to: Record<string, [number, number]> = {
      ArrowLeft: [mark - by, day],
      ArrowRight: [mark + by, day],
      ArrowUp: [mark, day - 1],
      ArrowDown: [mark, day + 1],
      Home: [0, day],
      End: [MARKS - 1, day],
    };
    if (!to[event.key]) return;
    event.preventDefault();
    pick(...to[event.key]);
  }

  return (
    <>
      <div className={styles.map}>
        <div className={styles.days} aria-hidden="true">
          {Array.from({ length: DAYS }, (_, day) => (
            <span key={day}>{day === 0 ? "On time" : day === 1 ? "1 day" : `${day} days`}</span>
          ))}
        </div>
        <div
          className={styles.field}
          role="slider"
          tabIndex={0}
          aria-label="Pick two students. Left and right change the mark, up and down change the day."
          aria-valuemin={0}
          aria-valuemax={MARKS * DAYS - 1}
          aria-valuenow={picked.day * MARKS + picked.mark}
          aria-valuetext={said}
          onClick={pickAt}
          onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
            if (event.pointerType === "mouse" || event.buttons === 1) pickAt(event);
          }}
          onKeyDown={onKeyDown}
        >
          {runs.map(({ day, from, to }) => (
            <span
              key={`${day}-${from === 0 ? "all" : "part"}`}
              className={styles.run}
              style={{ top: share(day, DAYS), left: share(from, MARKS), width: share(to - from + 1, MARKS) }}
            />
          ))}
          <span
            className={styles.ring}
            style={{ left: share(picked.mark + 0.5, MARKS), top: share(picked.day + 0.5, DAYS) }}
          />
        </div>
        <div className={styles.scale} aria-hidden="true">
          <span>0</span>
          <span>What the work is worth</span>
          <span>100</span>
        </div>
      </div>
      <ul className={styles.key}>
        <li>
          <span className={styles.keyUnfair} aria-hidden="true" />
          Skipping gets more
        </li>
        <li>
          <span className={styles.keyFair} aria-hidden="true" />
          Coming gets at least as much
        </li>
      </ul>
    </>
  );
}

/** Says the count once someone has stopped moving, not on every step of a drag. */
function Announcer({ text, quiet }: { text: string; quiet: boolean }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSaid(quiet && said === "" ? "" : text), 700);
    return () => clearTimeout(timer);
  }, [text, quiet, said]);
  return (
    <p className="sr-only" role="status">
      {said}
    </p>
  );
}
