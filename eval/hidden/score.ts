/** Turns what the app reported on a hidden rule into found, missed and wrong. */
import type { CheckEvent, Finding, FindingType } from "../../lib/contract";
import { searchPolicy } from "../../lib/engine";
import type { HiddenCase } from "./render";

export type Row = {
  id: string; planted: FindingType[];
  found: FindingType[]; missed: FindingType[];
  /** Reported, but the hidden rule does not have it. */
  wrong: FindingType[];
  /** Why the full search could not run, or the error, in the app's own words. */
  notChecked?: string; error?: string;
  /** Reported in full, so a person can disagree with this scoring. */
  findings: Finding[]; aiCalls: number; text: string;
};

/** Scored by kind of problem. A finding marked "readings disagreed" is not shown as fact, so it is not counted. */
export function score(c: HiddenCase, events: CheckEvent[]): Row {
  const findings: Finding[] = [];
  let notChecked: string | undefined;
  let error: string | undefined;
  let aiCalls = 0;
  for (const e of events) {
    if (e.type === "self_exam") findings.push(...e.findings);
    if (e.type === "policy") findings.push(...searchPolicy(e.policy, { agreed: e.agreed }).findings);
    if (e.type === "cannot_check") notChecked = e.why;
    if (e.type === "error") error = `${e.code}: ${e.message}`;
    if (e.type === "done") aiCalls = e.aiCalls;
  }
  const reported = [...new Set(findings.filter((f) => f.agreed).map((f) => f.type))];
  const { planted } = c.rule;
  return {
    id: c.rule.id, planted,
    found: planted.filter((t) => reported.includes(t)),
    missed: planted.filter((t) => !reported.includes(t)),
    wrong: reported.filter((t) => !planted.includes(t)),
    ...(notChecked ? { notChecked } : {}), ...(error ? { error } : {}),
    findings, aiCalls, text: c.text,
  };
}
