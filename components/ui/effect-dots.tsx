"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Affected } from "@/lib/contract";

type Effect = Affected["effect"];

const ROWS = 5;
const CELL = 20;
const MEANING: Record<Effect, string> = {
  lose: "Worse off",
  gain: "Better off",
  same: "No change",
  unknown: "Can't compare",
};
const ORDER: Effect[] = ["lose", "gain", "same", "unknown"];

/** Four shapes, so the crowd still reads without colour. Drawn around (0, 0). */
function Shape({ effect }: { effect: Effect }) {
  switch (effect) {
    case "lose":
      return <circle className="ga-dot-lose" r="7.6" />;
    case "gain":
      return <circle className="ga-dot-gain" r="5.8" />;
    case "same":
      return <circle className="ga-dot-same" r="1.9" />;
    case "unknown":
      return <path className="ga-dot-unknown" d="M-4.5 0H4.5" />;
  }
}

/**
 * Who pays for a fix: one dot per 20 students, filled column by column so each
 * group's width is its share. The whole crowd is one control. Tap or drag to
 * reach the nearest dot; arrow keys step through it.
 */
export function EffectDots({
  dots,
  onPick,
  picked,
  label,
}: {
  dots: Affected[];
  onPick?: (dot: Affected) => void;
  picked?: Affected;
  label: string;
}) {
  const summaryId = useId();
  // Remembered so that arrow keys keep moving even if two dots are the same student.
  const [last, setLast] = useState(-1);
  const current = picked ? (dots[last] === picked ? last : dots.indexOf(picked)) : -1;

  const columns = Math.max(1, Math.ceil(dots.length / ROWS));
  const present = ORDER.map((effect) => ({
    effect,
    count: dots.filter((dot) => dot.effect === effect).length,
  })).filter((group) => group.count > 0);
  const summary = `${dots.length} dots: ${present
    .map((group) => `${group.count} ${MEANING[group.effect].toLowerCase()}`)
    .join(", ")}.`;

  if (dots.length === 0) return null;

  function pick(index: number) {
    const next = Math.min(dots.length - 1, Math.max(0, index));
    if (next === current) return;
    setLast(next);
    onPick?.(dots[next]);
  }

  function pickNearest(event: { clientX: number; clientY: number; currentTarget: Element }) {
    const box = event.currentTarget.getBoundingClientRect();
    const cell = (at: number, size: number, count: number) =>
      Math.min(count - 1, Math.max(0, Math.floor((at / size) * count)));
    const column = cell(event.clientX - box.left, box.width, columns);
    const row = cell(event.clientY - box.top, box.height, ROWS);
    pick(column * ROWS + row);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step: Record<string, number> = {
      ArrowDown: 1,
      ArrowUp: -1,
      ArrowRight: ROWS,
      ArrowLeft: -ROWS,
    };
    let next: number;
    if (event.key in step) next = current < 0 ? 0 : current + step[event.key];
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = dots.length - 1;
    else return;
    event.preventDefault();
    pick(next);
  }

  const control = onPick
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": label,
        "aria-describedby": summaryId,
        "aria-valuemin": 0,
        "aria-valuemax": dots.length,
        "aria-valuenow": current + 1,
        "aria-valuetext":
          current < 0
            ? "No student picked"
            : `Dot ${current + 1}, ${MEANING[dots[current].effect].toLowerCase()}. Before: ${dots[current].before}. After: ${dots[current].after}.`,
        onClick: pickNearest,
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
          if (event.buttons === 1) pickNearest(event);
        },
        onKeyDown,
      }
    : { role: "img", "aria-label": label, "aria-describedby": summaryId };

  return (
    <div className="ga-dots">
      <div className="ga-dots-field" data-pickable={Boolean(onPick)} {...control}>
        <svg viewBox={`0 0 ${columns * CELL} ${ROWS * CELL}`} aria-hidden="true">
          {dots.map((dot, i) => {
            const column = Math.floor(i / ROWS);
            return (
              <g
                key={i}
                transform={`translate(${(column + 0.5) * CELL} ${((i % ROWS) + 0.5) * CELL})`}
              >
                <g className="ga-dot" style={{ "--i": column } as CSSProperties}>
                  <Shape effect={dot.effect} />
                </g>
              </g>
            );
          })}
          {current >= 0 ? (
            <g
              transform={`translate(${(Math.floor(current / ROWS) + 0.5) * CELL} ${((current % ROWS) + 0.5) * CELL})`}
            >
              <circle className="ga-dot-halo" r="13.5" />
              <circle className="ga-dot-picked" r="12" />
              <Shape effect={dots[current].effect} />
            </g>
          ) : null}
        </svg>
      </div>
      <p id={summaryId} className="sr-only">
        {summary}
      </p>
      <ul className="ga-dots-key" aria-hidden="true">
        {present.map(({ effect }) => (
          <li key={effect}>
            <svg viewBox="-10 -10 20 20">
              <Shape effect={effect} />
            </svg>
            {MEANING[effect]}
          </li>
        ))}
      </ul>
    </div>
  );
}
