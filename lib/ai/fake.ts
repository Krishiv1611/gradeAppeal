/** Tests only: a scripted stand-in for the model. Never imported by the app. */
import type { AiNode, Field } from "@/lib/contract";
import type { AiReply, AiRequest, Transport } from "./client";

type Step = unknown | AiReply | Error;
type Script = Record<string, Step[] | ((request: AiRequest, nth: number) => Step)>;

export const stop = (stopReason: string, text = ""): AiReply => ({ stopReason, text });

export function fakeModel(script: Script): { transport: Transport; seen: AiRequest[]; prompts: (name: string) => string[] } {
  const seen: AiRequest[] = [];
  return {
    seen,
    prompts: (name) => seen.filter((r) => r.name === name).map((r) => r.prompt),
    transport: async (request) => {
      const nth = seen.filter((r) => r.name === request.name).length;
      seen.push(request);
      const plan = script[request.name];
      if (!plan) throw new Error(`the test did not expect a "${request.name}" call`);
      const step = typeof plan === "function" ? plan(request, nth) : plan[Math.min(nth, plan.length - 1)];
      if (step instanceof Error) throw step;
      if (step && typeof step === "object" && "stopReason" in step) return step as AiReply;
      return stop("end_turn", JSON.stringify(step));
    },
  };
}

/** Invented for these tests. */
export const LETTERS =
  "Each unexcused absence lowers the final grade by one third of a letter. " +
  "(For example, an A- student who misses one class receives a B.) Attendance is taken daily.";
export const EXAMPLE = "(For example, an A- student who misses one class receives a B.)";

export const TEXT = "Late work loses 10 points per day. Students who skip class get at most 50 points. A pass is 60 points.";
export const node = (id: string, op: AiNode["op"], rest: Partial<AiNode> = {}): AiNode => ({
  id, op, value: null, ref: null, args: [], quote: null, ...rest,
});
export const FIELDS: Field[] = [
  { id: "work_mark", kind: "number", label: "Marks", unit: "points", min: 0, max: 100, step: 1, better: "up" },
  { id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: 10, step: 1, better: "down" },
  { id: "status", kind: "status", label: "Situation", values: [{ id: "present", label: "Came", conduct: 1 }, { id: "skipped", label: "Skipped", conduct: 2 }] },
];
export const NODES = [
  node("work", "ref", { ref: "work_mark" }),
  node("days", "ref", { ref: "days_late" }),
  node("ten", "const", { value: 10, quote: "10 points per day" }),
  node("loss", "mul", { args: ["ten", "days"] }),
  node("late", "sub", { args: ["work", "loss"], quote: "Late work loses 10 points per day" }),
  node("cap", "const", { value: 50, quote: "at most 50 points" }),
  node("skip", "min", { args: ["late", "cap"] }),
  node("sixty", "const", { value: 60, quote: "A pass is 60 points" }),
  node("ok", "gte", { args: ["late", "sixty"] }),
];
export const reply = (nodes = NODES, extra: object = {}) => ({
  nodes,
  readings: [{ label: "Only reading", because: [], passed: "ok", roots: [{ status: "present", node: "late" }, { status: "skipped", node: "skip" }] }],
  examples: [],
  not_modelled: [],
  ...extra,
});
export const vocabulary = (extra: object = {}) => ({
  text_kind: "grading_rules", scope: "work",
  fields: [{ id: "work_mark", label: "nonsense", min: 5, max: 7, step: 1, better: "down", quote: null }, { id: "days_late", label: "x", min: 0, max: 99, step: 1, better: "up", quote: null }],
  status: { values: [{ id: "present", label: "Came to class", conduct: 1, quote: null }, { id: "skipped", label: "Skipped", conduct: 2, quote: "skip class" }] },
  scale: null,
  ...extra,
});
