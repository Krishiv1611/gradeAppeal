import type { ReactNode } from "react";

export type Tag = "A" | "B" | "C";

/**
 * "These exact words cause this result."
 *
 * The tag is drawn with CSS, so copying the words or reading textContent gives
 * the policy's exact text. The highlighter stroke draws in on mount; delay it
 * with the CSS variable `--mark-delay` on any ancestor (e.g. "1400ms").
 */
export function CauseMark({ tag, children }: { tag?: Tag; children: ReactNode }) {
  return (
    <mark className="ga-mark">
      {tag ? <span className="ga-tag" data-tag={tag} /> : null}
      {children}
    </mark>
  );
}
