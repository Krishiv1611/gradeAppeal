import { Grade } from "@/components/ui";

/** "at most 50" prints as a small "at most" and a large 50. */
export function splitResult(result: string): { before: string; main: string } {
  const [, before = "", main = result] = /^(at most|at least|up to)\s+(.+)$/i.exec(result) ?? [];
  return { before, main };
}

/** A number or a letter grade. Anything else, like "Not accepted", is words and is set as words. */
export const isMark = (result: string) => /^(-?\d[\d.,]*%?|[A-F][+\-\u2212\u2013]?)$/.test(result.trim());

export function Result({ value, size = "side", tone = "ink" }: { value: string; size?: "side" | "row" | "hero"; tone?: "ink" | "muted" }) {
  const { before, main } = splitResult(value);
  if (!isMark(main)) {
    // Outlined like a stamp, so nobody reads it as a mark.
    return (
      <span
        className={`inline-block rounded-[0.2rem] border-2 border-current px-2 py-1 text-center leading-tight font-bold ${
          size === "hero" ? "text-2xl" : size === "side" ? "text-lg" : "text-base"
        } ${tone === "muted" ? "text-muted" : ""}`}
      >
        {value}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-baseline gap-2 ${before ? "[&_.ga-grade]:min-w-0 [&_.ga-grade-value]:min-w-0" : ""}`}>
      {before ? <span className="text-sm font-semibold whitespace-nowrap">{before}</span> : null}
      <Grade value={main} size={size} tone={tone} />
    </span>
  );
}
