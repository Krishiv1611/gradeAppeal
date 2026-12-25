"use client";

import { Fragment, useEffect, useMemo, useRef } from "react";
import type { Tag } from "./cause-mark";

export type PolicyMark = { start: number; end: number; tag?: Tag };

type Piece = { text: string; depth: number; tags: Tag[] };
type Run = { marked: boolean; start: number; pieces: Piece[] };

/** Split the text at every mark edge, then join touching marked pieces that overlap. */
function toRuns(text: string, marks: PolicyMark[]): Run[] {
  const valid = marks
    .map((m) => ({ ...m, start: Math.max(0, m.start), end: Math.min(text.length, m.end) }))
    .filter((m) => m.end > m.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const runs: Run[] = [];
  let cursor = 0;

  for (let i = 0; i < valid.length; ) {
    // Grow a cluster of marks that genuinely overlap (touching is not overlapping).
    const cluster = [valid[i]];
    let end = valid[i].end;
    for (i += 1; i < valid.length && valid[i].start < end; i += 1) {
      cluster.push(valid[i]);
      end = Math.max(end, valid[i].end);
    }
    const start = cluster[0].start;
    if (start > cursor) {
      runs.push({
        marked: false,
        start: cursor,
        pieces: [{ text: text.slice(cursor, start), depth: 0, tags: [] }],
      });
    }

    const edges = [...new Set(cluster.flatMap((m) => [m.start, m.end]))].sort((a, b) => a - b);
    const pieces = edges.slice(0, -1).map((from, k): Piece => {
      const to = edges[k + 1];
      const covering = cluster.filter((m) => m.start <= from && m.end >= to);
      const starting = cluster.filter((m) => m.start === from).flatMap((m) => m.tag ?? []);
      return {
        text: text.slice(from, to),
        depth: new Set(covering.map((m) => `${m.start}:${m.end}:${m.tag}`)).size,
        tags: [...new Set(starting)].sort(),
      };
    });
    runs.push({ marked: true, start, pieces });
    cursor = end;
  }

  if (cursor < text.length) {
    runs.push({
      marked: false,
      start: cursor,
      pieces: [{ text: text.slice(cursor), depth: 0, tags: [] }],
    });
  }
  return runs;
}

/**
 * The whole policy, line breaks kept, with its causes highlighted.
 * Scrolls inside its own box; set `--policy-height` on an ancestor to size it.
 */
export function PolicyText({
  text,
  marks,
  scrollToFirst = false,
}: {
  text: string;
  marks: PolicyMark[];
  scrollToFirst?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const runs = useMemo(() => toRuns(text, marks), [text, marks]);
  const firstMark = runs.find((run) => run.marked)?.start ?? -1;

  useEffect(() => {
    const container = box.current;
    const mark = container?.querySelector("mark");
    if (!scrollToFirst || firstMark < 0 || !container || !mark) return;
    // Move only this box. scrollIntoView would drag the whole page along.
    const offset = mark.getBoundingClientRect().top - container.getBoundingClientRect().top;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({
      top: container.scrollTop + offset - container.clientHeight * 0.25,
      behavior: still ? "auto" : "smooth",
    });
  }, [scrollToFirst, firstMark, text]);

  return (
    <div ref={box} className="ga-policy-text" role="region" aria-label="Policy text" tabIndex={0}>
      {runs.map((run) =>
        run.marked ? (
          <mark key={run.start} className="ga-mark">
            {run.pieces.map((piece, i) => (
              <Fragment key={i}>
                {piece.tags.map((tag) => (
                  <span key={tag} className="ga-tag" data-tag={tag} />
                ))}
                {piece.depth > 1 ? (
                  <span className="ga-mark-overlap">{piece.text}</span>
                ) : (
                  piece.text
                )}
              </Fragment>
            ))}
          </mark>
        ) : (
          <span key={run.start}>{run.pieces[0].text}</span>
        ),
      )}
    </div>
  );
}
