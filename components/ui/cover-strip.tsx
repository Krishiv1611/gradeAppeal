import type { ReactNode } from "react";

/**
 * An opaque strip of paper over a result. Set `covered` to false and it lifts
 * away. It never stands in for loading: only cover a result that exists.
 */
export function CoverStrip({
  covered,
  children,
  label,
}: {
  covered: boolean;
  children: ReactNode;
  label: string;
}) {
  return (
    <span className="ga-cover" data-covered={covered} aria-live="polite">
      <span className="ga-cover-result" aria-hidden={covered} inert={covered}>
        {children}
      </span>
      <span
        className="ga-cover-strip"
        role={covered ? "img" : undefined}
        aria-label={covered ? label : undefined}
        aria-hidden={covered ? undefined : true}
      />
    </span>
  );
}
