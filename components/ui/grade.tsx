"use client";

import { useState } from "react";

/** A result. Its space is reserved, so a value can land without moving anything. */
export function Grade({
  value,
  size = "row",
  tone = "ink",
}: {
  value: string;
  size?: "row" | "hero" | "side";
  tone?: "ink" | "muted";
}) {
  // Settle only when a value arrives, never on first paint.
  const [first] = useState(value);
  return (
    <span className="ga-grade" data-size={size} data-tone={tone}>
      <span key={value} className={value === first ? undefined : "ga-grade-land"}>
        {value}
      </span>
    </span>
  );
}
