/**
 * Decides whether one real run is right. The rules are written out at the top of
 * eval/bakeoff.ts and eval/final-setup.ts. No AI is asked for an opinion here.
 */
import type { CheckEvent, EngineApi, Finding, Policy, Student } from "../lib/contract";
import * as engineModule from "../lib/engine";

export const engine: EngineApi = engineModule;
export type Verdict = { ok: boolean; note: string; disqualified?: "false alarm" | "wrong fact" };
export const miss = (note: string): Verdict => ({ ok: false, note });
export const show = (f: Finding) => `${f.type} ${f.sides.map((s) => s.result).join(" / ")}`;

/* ------------------------------------------------------------------ */
/* Judging one check                                                   */
/* ------------------------------------------------------------------ */

export type Seen = { policy?: Policy; agreed: boolean; exam: Finding[]; searched: Finding[]; cannot: string };

export function read(events: CheckEvent[]): Seen | string {
  const error = events.find((e) => e.type === "error");
  if (error) return `error ${error.code}: ${error.message}`;
  const typed = events.find((e) => e.type === "policy");
  return {
    policy: typed?.policy,
    agreed: typed?.agreed ?? false,
    exam: events.flatMap((e) => (e.type === "self_exam" ? e.findings : [])),
    searched: typed ? engine.searchPolicy(typed.policy, { seed: 1, agreed: typed.agreed }).findings : [],
    cannot: events.flatMap((e) => (e.type === "cannot_check" ? [e.why] : [])).join(" "),
  };
}

/** What every reading gives this student. Quantities the model added are set to 1. */
export function results(policy: Policy, student: Student): string[] {
  const full: Student = Object.fromEntries(
    policy.fields.map((f) => [f.id, f.kind === "number" ? Math.min(f.max, Math.max(f.min, 1)) : (f.values[0]?.id ?? "")]),
  );
  return policy.readings.map((r) => {
    const o = engine.evaluateReading(policy, r, { ...full, ...student });
    return o.kind === "undecided" ? "undecided" : o.text;
  });
}

export const wrongKinds = (seen: Seen, kinds: Finding["type"][]) => seen.searched.find((f) => f.agreed && kinds.includes(f.type));

function judgeHandbook(seen: Seen): Verdict {
  if (!seen.policy) return miss(`no policy. ${seen.cannot}`);
  const status = seen.policy.fields.find((f) => f.kind === "status");
  if (status?.kind !== "status") return miss("no situations found");
  const find = (yes: RegExp, no?: RegExp) =>
    status.values.find((v) => {
      const words = `${v.id.replace(/_/g, " ")} ${v.label}`;
      return yes.test(words) && !no?.test(words);
    })?.id;
  const ids = {
    attended: find(/attend|present|came|in class|ordinary/i, /unexcused|suspen|not attend|did not/i),
    unexcused: find(/unexcused|skipped|no excuse/i, /excessive/i),
    suspended: find(/suspen/i),
  };
  const want = {
    attended: { 2: "50", 3: "Not accepted" },
    unexcused: { 2: "70", 3: "70" },
    suspended: { 2: "100", 3: "100" },
  } as const;
  const wrong: string[] = [];
  for (const who of ["attended", "unexcused", "suspended"] as const) {
    const id = ids[who];
    if (!id) return miss(`no situation for "${who}" among ${status.values.map((v) => v.id).join(", ")}`);
    for (const day of [2, 3] as const) {
      const got = results(seen.policy, { work_mark: 100, days_late: day, [status.id]: id });
      if (got.some((g) => g !== want[who][day])) wrong.push(`${who} day ${day}: ${got.join(" or ")}, not ${want[who][day]}`);
    }
  }
  const drop = wrongKinds(seen, ["DROP"]);
  if (drop) wrong.push(`false finding ${show(drop)}`);
  if (wrong.length === 0) return seen.agreed ? { ok: true, note: "50/70/100, Not accepted/70/100" } : miss("right, but no two translations agreed");
  // A gap is shown as a gap. Only a wrong number that looks certain is a wrong fact.
  const stated = wrong.some((w) => !/: undecided, not /.test(w));
  return { ...miss(wrong.join("; ")), ...(seen.agreed && stated ? { disqualified: "wrong fact" as const } : {}) };
}

function judgeOwnExample(seen: Seen): Verdict {
  const odd = wrongKinds(seen, ["CONDUCT", "DROP"]);
  if (odd) return { ...miss(`false finding ${show(odd)}`), disqualified: "wrong fact" };
  const [finding] = seen.exam;
  if (!finding?.example) return miss("the self-exam reported nothing");
  const letters = finding.example.ruleAnswers.map((a) => a.replace(/^(?:an?|the)\s+|\s+(?:grade|paper)$|[."']/gi, "").toUpperCase());
  const note = `${finding.type}: printed ${finding.example.expected}, rules give ${letters.join(" or ")}`;
  const only = (...allowed: string[]) => letters.includes("D") && letters.every((l) => allowed.includes(l));
  if (finding.type === "CONTRADICTION" ? only("D") : only("D", "C")) return { ok: true, note };
  return { ...miss(note), ...(finding.type === "CONTRADICTION" ? { disqualified: "wrong fact" as const } : {}) };
}

function judgeUkPolicy(seen: Seen): Verdict {
  const odd = wrongKinds(seen, ["CONDUCT", "DROP"]);
  if (odd) return { ...miss(`false finding ${show(odd)}`), disqualified: "wrong fact" };
  if (!seen.policy) return miss(`no policy. ${seen.cannot}`);
  const got = results(seen.policy, { work_mark: 67 }).map(Number);
  // One late period may count as one deduction or as two ("upon expiry" and "per 24 hours").
  const both = [1, 2].some((k) => {
    const near = (x: number) => got.some((g) => Math.abs(g - x) < 0.01);
    return near(67 - 5 * k) && (near(67 * (1 - 0.05 * k)) || near(67 * 0.95 ** k));
  });
  const shown = seen.searched.find((f) => f.type === "SPLIT") ?? seen.exam.find((f) => f.type === "OMISSION");
  const note = `67 gives ${got.join(" or ")}, shown as ${shown ? show(shown) : "nothing"}`;
  if (!both || !shown) return miss(note);
  return seen.agreed ? { ok: true, note } : miss(`${note}, but no two translations agreed`);
}

function judgeClean(seen: Seen): Verdict {
  const all = [...seen.exam, ...seen.searched];
  if (all.length > 0) return { ...miss(all.map(show).join("; ")), disqualified: "false alarm" };
  if (!seen.policy) return miss(`no policy. ${seen.cannot}`);
  return seen.agreed ? { ok: true, note: "no findings" } : miss("no findings, but no two translations agreed");
}

export const CHECKS: Record<string, (seen: Seen) => Verdict> = {
  handbook: judgeHandbook,
  "own-example": judgeOwnExample,
  "uk-policy": judgeUkPolicy,
  clean: judgeClean,
};

/* ------------------------------------------------------------------ */
/* The three made-up texts on the check page                           */
/* ------------------------------------------------------------------ */

const agreedOr = (seen: Seen, note: string): Verdict =>
  seen.agreed ? { ok: true, note } : miss(`${note}, but no two translations agreed`);

function judgeLateOrAbsent(seen: Seen): Verdict {
  if (!seen.policy) return miss(`no policy. ${seen.cannot}`);
  const status = seen.policy.fields.find((f) => f.kind === "status");
  if (status?.kind !== "status") return miss("no situations found");
  const words = (v: { id: string; label: string }) => `${v.id.replace(/_/g, " ")} ${v.label}`;
  const absent = status.values.find((v) => /unexcused|skipped|no excuse/i.test(words(v)));
  const present = status.values.find((v) => v !== absent && /in class|present|attend|came/i.test(words(v)));
  if (!absent || !present) return miss(`situations: ${status.values.map((v) => v.id).join(", ")}`);
  const at = (id: string) => results(seen.policy as Policy, { work_mark: 100, days_late: 2, [status.id]: id });
  const [a, b] = [at(present.id), at(absent.id)];
  const note = `in class ${a.join(" or ")}, absent ${b.join(" or ")}`;
  const right = a.every((x) => x === "50") && b.every((x) => x === "70");
  if (!right) {
    const stated = [...a, ...b].some((x) => x !== "undecided" && x !== "50" && x !== "70");
    return { ...miss(note), ...(seen.agreed && stated ? { disqualified: "wrong fact" as const } : {}) };
  }
  const conduct = seen.searched.find((f) => f.type === "CONDUCT");
  return conduct ? agreedOr(seen, `${note}, shown as ${show(conduct)}`) : miss(`${note}, but no finding`);
}

function judgeRuleAgainstExample(seen: Seen): Verdict {
  const odd = wrongKinds(seen, ["CONDUCT", "DROP", "SPLIT"]);
  if (odd) return { ...miss(`false finding ${show(odd)}`), disqualified: "wrong fact" };
  const [finding] = seen.exam;
  if (!finding) return miss("the self-exam reported nothing");
  const note = `${finding.type}: ${finding.sides.map((s) => s.result).join(" / ")}`;
  const [rule, printed, ...more] = finding.sides.map((s) => /\d+(?:\.\d+)?/.exec(s.result)?.[0]);
  if (finding.type === "CONTRADICTION" && rule === "60" && printed === "70" && more.length === 0) return { ok: true, note };
  return { ...miss(note), disqualified: "wrong fact" };
}

function judgeTwoMeanings(seen: Seen): Verdict {
  const odd = wrongKinds(seen, ["CONDUCT", "DROP"]) ?? seen.exam[0];
  if (odd) return { ...miss(`false finding ${show(odd)}`), disqualified: "wrong fact" };
  if (!seen.policy) return miss(`no policy. ${seen.cannot}`);
  const got = results(seen.policy, { work_mark: 80, days_late: 4 });
  const split = seen.searched.find((f) => f.type === "SPLIT");
  const note = `80, four days late: ${got.join(" or ")}, shown as ${split ? show(split) : "nothing"}`;
  if (!got.includes("60") || !got.includes("64") || !split) return miss(note);
  return agreedOr(seen, note);
}

export const LIVE_CHECKS: Record<string, (seen: Seen) => Verdict> = {
  "late-or-absent": judgeLateOrAbsent,
  "rule-against-example": judgeRuleAgainstExample,
  "two-meanings": judgeTwoMeanings,
};
