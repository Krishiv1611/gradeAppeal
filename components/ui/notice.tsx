import type { ReactNode } from "react";

/** "plain" says what couldn't be checked. "problem" says what went wrong and what to do. */
export function Notice({
  tone = "plain",
  title,
  children,
}: {
  tone?: "plain" | "problem";
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="ga-notice" data-tone={tone} role={tone === "problem" ? "alert" : undefined}>
      {title ? <p className="ga-notice-title">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
