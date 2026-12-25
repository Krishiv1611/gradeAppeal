import type { Tag } from "./cause-mark";
import { tick, write } from "./handwriting";

/*
  One sheet of perfect homework. The drawing never depends on props: only the
  mark in the corner box does. The name line is blank on purpose.
*/
const WORK = [
  write("3x + 4 = 19", 11, 43),
  write("3x = 15", 11, 58),
  write("x = 5", 11, 73),
  write("3^2 + 4^2 = 25", 11, 102),
  write("c = 5", 11, 117),
  // The right triangle the second question is about.
  "M86.6 119.2L86.2 142.4L106.8 142.1C100 134.4 93.4 126.8 86.6 119.2",
  "M86.3 138.2L90.4 138.1L90.5 142.2",
].join("");
const TICKS = [tick(56, 72, 1.15), tick(56, 116, 1.15)].join("");

export function HomeworkSheet({
  mark,
  tag,
  size = "md",
}: {
  mark?: string;
  tag?: Tag;
  size?: "sm" | "md" | "lg";
}) {
  const label =
    mark === undefined
      ? "The same perfect homework, not marked yet"
      : `The same perfect homework, marked ${mark}`;

  return (
    <span className="ga-sheet" data-size={size}>
      <svg viewBox="0 0 120 156" role="img" aria-label={label}>
        <path className="ga-sheet-paper" d="M1 1H119V155H1Z" />
        <path className="ga-sheet-rule" d="M11 92.5H109" />
        <text className="ga-sheet-label" x="10.5" y="13.5">
          Name
        </text>
        <path className="ga-sheet-name" d="M11 27.5H56" />
        <path className="ga-sheet-work" d={WORK} />
        <path className="ga-sheet-tick" d={TICKS} />
        <path className="ga-sheet-box" data-filled={mark !== undefined} d="M66 1H119V34H66Z" />
        {mark !== undefined ? (
          <text
            className="ga-sheet-mark"
            x="92.5"
            y={mark.length > 3 ? 24 : 26}
            fontSize={mark.length > 3 ? 80 / mark.length : 25}
            textAnchor="middle"
          >
            {mark}
          </text>
        ) : null}
      </svg>
      {tag ? <span className="ga-tag ga-sheet-tag" data-tag={tag} /> : null}
    </span>
  );
}
