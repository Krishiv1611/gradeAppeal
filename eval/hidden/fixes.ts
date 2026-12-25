/**
 * "Who pays": both real repairs for one real finding, and who changed under each.
 * The new rules are the app's own typed re-reading of its rewrite, so this shows
 * what the app would tell a teacher. It does not prove that the new words mean that.
 */
import type { CheckEvent, Finding, Policy, RepairEvent, RepairRequest, WhoPays, Wish } from "../../lib/contract";
import { whoPays } from "../../lib/engine";
import { COUNTS, recount } from "../second-engine/recount";
import { whoPaysStudents } from "../../lib/engine/who-pays";
import type { Row } from "./score";

export type Fix = {
  finding: { id: string; type: Finding["type"]; headline: string };
  /** False when the finding was not planted: a fix for a problem that is not there. */
  planted: boolean;
  wish: Wish["id"];
  outcome: "passed" | "not_fixed" | "error";
  reason?: string;
  edits?: { old: string; new: string }[];
  /** As the app counts it. The dots are left out. */
  whoPays?: Omit<WhoPays, "dots">;
  /** The same students, counted by the second engine. */
  secondEngineAgrees?: boolean;
  /** Only for "raise", which promises that nobody loses marks. Counted over the same students. */
  nobodyLoses?: boolean;
  aiCalls: number;
};

/** One finding of each kind, worst first, that offers the two ways to fix it. */
export function fixable(row: Row, events: CheckEvent[]): { policy: Policy; jobs: { finding: Finding; choiceId: string; wish: Wish }[] } | null {
  const policy = events.flatMap((e) => (e.type === "policy" ? [e.policy] : []))[0];
  if (!policy) return null;
  const seen = new Set<string>();
  const jobs = [...row.findings].filter((f) => f.agreed).sort((a, b) => b.harm - a.harm).flatMap((finding) => {
    const choice = finding.choices.find((c) => c.wishes);
    if (!choice?.wishes || seen.has(finding.type)) return [];
    seen.add(finding.type);
    return choice.wishes.map((wish) => ({ finding, choiceId: choice.id, wish }));
  });
  return { policy, jobs };
}

export async function runFixes(
  row: Row, events: CheckEvent[], text: string, repair: (r: RepairRequest) => Promise<RepairEvent[]>,
): Promise<Fix[]> {
  const work = fixable(row, events);
  if (!work) return [];
  return Promise.all(work.jobs.map(async ({ finding, choiceId, wish }): Promise<Fix> => {
    const base = {
      finding: { id: finding.id, type: finding.type, headline: finding.headline },
      planted: row.planted.includes(finding.type), wish: wish.id,
    };
    let done: RepairEvent[];
    try { done = await repair({ text, finding, choiceId, wishId: wish.id, policy: work.policy }); } catch (e) {
      return { ...base, outcome: "error", reason: `threw: ${(e as Error).message}`, aiCalls: 0 };
    }
    const aiCalls = done.flatMap((e) => (e.type === "done" ? [e.aiCalls] : []))[0] ?? 0;
    const error = done.find((e) => e.type === "error");
    if (error) return { ...base, outcome: "error", reason: `${error.code}: ${error.message}`, aiCalls };
    const fixed = done.find((e) => e.type === "fixed");
    if (!fixed) return { ...base, outcome: "not_fixed", reason: done.find((e) => e.type === "not_fixed")?.reason ?? "The repair ended without an answer.", aiCalls };
    if (!fixed.policyAfter) return { ...base, outcome: "passed", reason: "The app sent no new typed rules, so nobody could be counted.", edits: fixed.edits, aiCalls };
    const { dots: _dots, ...counts } = whoPays(work.policy, fixed.policyAfter);
    const second = recount(work.policy, fixed.policyAfter, whoPaysStudents(work.policy));
    return {
      ...base, outcome: "passed", edits: fixed.edits, whoPays: counts,
      secondEngineAgrees: COUNTS.every((k) => counts[k] === second[k]),
      ...(wish.id === "raise" ? { nobodyLoses: second.lose === 0 } : {}),
      aiCalls,
    };
  }));
}
