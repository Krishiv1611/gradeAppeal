import fs from "node:fs";
import path from "node:path";

/**
 * Reads evidence/results/*.json while the page is being built.
 *
 * Every number on the page comes out of those files. If a file is missing, or
 * does not hold the number a row asks for, the page says so. Nothing here
 * supplies a default number.
 */

/**
 * `at` is the path to a number in the file, such as "disagreements.total".
 * `count` counts the items of the list `at` for which it is true.
 * `optional` rows are left out when the file has no such number. Any other
 * missing number is shown as "Not recorded".
 */
export type RowSpec = {
  label: string;
  at: string;
  count?: (item: unknown) => boolean;
  optional?: boolean;
};

export type TestResult =
  | { state: "not_run" }
  | { state: "unreadable" }
  | {
      state: "ready";
      ranAt?: string;
      model?: string;
      /** Set by the test itself when only part of it was run. */
      partial?: string;
      rows: { label: string; value: string }[];
    };

const RESULTS_DIR = path.join(process.cwd(), "evidence", "results");

function lookUp(data: unknown, at: string): unknown {
  return at.split(".").reduce<unknown>((value, key) => {
    if (typeof value !== "object" || value === null) return undefined;
    return (value as Record<string, unknown>)[key];
  }, data);
}

function printDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function readResult(file: string, specs: readonly RowSpec[]): TestResult {
  const full = path.join(RESULTS_DIR, file);
  if (!fs.existsSync(full)) return { state: "not_run" };

  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(full, "utf8"));
  } catch {
    return { state: "unreadable" };
  }

  const present = specs.filter((spec) => !spec.optional || typeof lookUp(data, spec.at) === "number");
  const found = present.map((spec) => {
    const value = lookUp(data, spec.at);
    if (!spec.count) return { label: spec.label, value };
    return {
      label: spec.label,
      value: Array.isArray(value) ? value.filter(spec.count).length : undefined,
    };
  });
  if (found.every((row) => typeof row.value !== "number")) return { state: "unreadable" };

  const model = lookUp(data, "model");
  const partial = lookUp(data, "partial");
  return {
    state: "ready",
    ranAt: printDate(lookUp(data, "at")),
    model: typeof model === "string" ? model : undefined,
    partial: typeof partial === "string" ? partial : undefined,
    rows: found.map((row) => ({
      label: row.label,
      value: typeof row.value === "number" ? row.value.toLocaleString("en-GB") : "Not recorded",
    })),
  };
}
