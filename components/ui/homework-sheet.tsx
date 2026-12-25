import type { Tag } from "./cause-mark";
import { TICKS, WORK } from "./homework-drawing";
import { isWords } from "./words";

export function HomeworkSheet({
  mark,
  tag,
  size = "md",
}: {
  mark?: string;
  tag?: Tag;
  size?: "sm" | "md" | "lg";
}) {
  // Words don't fit the corner box. "Not accepted" is no mark at all, so it shows a dash.
  const refused = mark !== undefined && /^not accepted$/i.test(mark);
  const words = mark !== undefined && isWords(mark);
  const shown = refused ? "\u2014" : words ? "?" : mark;
  const label =
    mark === undefined
      ? "The same perfect homework, not marked yet"
      : words
        ? `The same perfect homework. ${mark}`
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
        {shown !== undefined ? (
          <text
            className="ga-sheet-mark"
            x="92.5"
            y={shown.length > 3 ? 24 : 26}
            fontSize={shown.length > 3 ? 80 / shown.length : 25}
            textAnchor="middle"
          >
            {shown}
          </text>
        ) : null}
      </svg>
      {tag ? <span className="ga-tag ga-sheet-tag" data-tag={tag} /> : null}
    </span>
  );
}
