import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SampleSchema, type Policy } from "@/lib/contract";
import { evaluateReading } from "@/lib/engine";
import { DAYS, MARKS, NEVER, regrade, SCHOOL } from "./rules";

/** The handbook's typed rules, or null if the playground could show anything that isn't theirs. */
export function loadPlayground(): Policy | null {
  try {
    const file = join(process.cwd(), "evidence", "samples", "handbook.json");
    const sample = SampleSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    const { policy, findings } = sample;
    if (!policy || policy.readings.length !== 1) return null;

    const [mark, day, status] = policy.fields;
    const asExpected =
      mark?.id === "work_mark" && mark.kind === "number" && mark.min === 0 && mark.max === MARKS - 1 && mark.step === 1 &&
      day?.id === "days_late" && day.kind === "number" && day.min === 0 && day.max === DAYS - 1 && day.step === 1 &&
      status?.kind === "status" && status.values[0]?.id === "came_to_class" && status.values[1]?.id === "unexcused";
    if (!asExpected) return null;

    // The typed rules still give the marks that the sample shows.
    const sides = findings.find((f) => f.type === "CONDUCT")?.sides ?? [];
    const same = sides.every((side) => {
      const outcome = side.student && evaluateReading(policy, policy.readings[0], side.student);
      return outcome?.kind === "value" && outcome.text === side.result;
    });
    if (sides.length === 0 || !same) return null;

    // Unchanged numbers change nobody, and the numbers that move are really found in the rules.
    const start = regrade(policy, SCHOOL);
    const fixed = regrade(policy, { ...SCHOOL, most: 70, refusedFrom: NEVER });
    return start.pays.changed === 0 && start.unfair > 0 && fixed.unfair === 0 ? policy : null;
  } catch {
    return null;
  }
}
