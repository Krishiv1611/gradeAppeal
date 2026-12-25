import type { ReactNode } from "react";

export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="ga-disclosure">
      <summary>
        <span>{summary}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 5.5L8 10.5L13 5.5" />
        </svg>
      </summary>
      <div className="ga-disclosure-body">{children}</div>
    </details>
  );
}
