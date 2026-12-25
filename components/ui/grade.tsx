"use client";

import { useState } from "react";
import { isWords, twoLines } from "./words";

/**
 * A result. Its space is reserved, so a value can land without moving anything.
 * "Not accepted" is set as words in the same space, never as digits.
 * `letter` sits beside a mark: "50 F". Pass "" to hold its place until it lands.
 */
export function Grade({
  value,
  letter,
  size = "row",
  tone = "ink",
}: {
  value: string;
  letter?: string;
  size?: "row" | "hero" | "side";
  tone?: "ink" | "muted";
}) {
  // Settle only when a value arrives, never on first paint.
  const [first] = useState(value);
  const words = isWords(value);
  const lines = words ? twoLines(value) : [];
  // "Not accepted" fits the space of three digits. "The rules do not say" needs a little more.
  const long = lines.some((line) => line.length > 8);
  const landing = value === first ? "" : " ga-grade-land";

  return (
    <span className="ga-grade" data-size={size} data-tone={tone}>
      <span className="ga-grade-value" data-long={long}>
        {words && size !== "row" ? (
          <span key={value} className={`ga-grade-words${landing}`}>
            <span>{lines[0]}</span> <span>{lines[1]}</span>
          </span>
        ) : (
          <span key={value} className={`${words ? "ga-grade-phrase" : "ga-grade-mark"}${landing}`}>
            {value}
          </span>
        )}
      </span>
      {letter !== undefined ? (
        <>
          {" "}
          <span className="ga-grade-letter">
            <span key={letter} className={`ga-grade-mark${landing}`}>
              {letter}
            </span>
          </span>
        </>
      ) : null}
    </span>
  );
}
