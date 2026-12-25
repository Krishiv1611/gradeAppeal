/** Small typed policies for the engine tests. Not a real school's rules. */
import type { Cond, Expr, Field, Policy, Reading, Span } from "../contract";

let position = 0;
export const span = (quote: string): Span => ({ quote, start: (position += 100), end: position + quote.length });
export const c = (value: number, quote?: string): Expr => (quote ? { op: "const", value, span: span(quote) } : { op: "const", value });
export const ref = (id: string): Expr => ({ op: "ref", id });
export const min = (...xs: Expr[]): Expr => ({ op: "min", xs });
export const max = (...xs: Expr[]): Expr => ({ op: "max", xs });
export const plus = (...xs: Expr[]): Expr => ({ op: "add", xs });
export const times = (...xs: Expr[]): Expr => ({ op: "mul", xs });
export const minus = (a: Expr, b: Expr): Expr => ({ op: "sub", a, b });
export const when = (test: Cond, then: Expr, other: Expr): Expr => ({ op: "if", when: test, then, else: other });
export const cmpc = (op: "lt" | "lte" | "gt" | "gte" | "eq", a: Expr, b: Expr): Cond => ({ op, a, b });
export const is = (value: string, field = "status"): Cond => ({ op: "is", field, value });

export const percent = (id: string, label: string, more: Partial<Extract<Field, { kind: "number" }>> = {}): Field => ({
  id, kind: "number", label, unit: "percent", min: 0, max: 100, step: 1, better: "up", ...more,
});
export const work: Field = { id: "work_mark", kind: "number", label: "Marks the work earned", unit: "points", min: 0, max: 100, step: 1, better: "up" };
export const late: Field = { id: "days_late", kind: "number", label: "Days late", unit: "days", min: 0, max: 10, step: 1, better: "down" };
export const attendance: Field = {
  id: "status", kind: "status", label: "Attendance",
  values: [
    { id: "present", label: "Present", conduct: 1, span: span("students in class") },
    { id: "excused_absence", label: "Excused absence", conduct: 2, span: span("excused absences") },
    { id: "unexcused_absence", label: "Unexcused absence", conduct: 3, span: span("unexcused absences") },
    { id: "suspended", label: "Suspended", conduct: 4, span: span("suspended students receive full credit") },
  ],
};

export const policy = (fields: Field[], result: Expr | Reading[], more: Partial<Policy> = {}): Policy => ({
  fields,
  readings: Array.isArray(result) ? result : [{ id: "r1", label: "As written", because: [], result }],
  examples: [], notModelled: [], ...more,
});

/** In class: at most 70 one day late, 50 two days late, then refused. Unexcused: at most 70. Suspended or excused: full credit. */
export const latePenalty = () =>
  when(cmpc("lte", ref("days_late"), c(0)), ref("work_mark"),
    when(cmpc("eq", ref("days_late"), c(1, "one day late")), min(ref("work_mark"), c(70, "a maximum of 70")),
      when(cmpc("eq", ref("days_late"), c(2, "two days late")), min(ref("work_mark"), c(50, "a maximum of 50")), { op: "not_accepted", span: span("not accepted after that") })));
export const handbook = (unexcused: Expr = min(ref("work_mark"), c(70, "no higher than 70")), present: Expr = latePenalty(), suspended: Expr = ref("work_mark")) =>
  policy([work, late, attendance], when(is("present"), present, when(is("unexcused_absence"), unexcused, when(is("suspended"), suspended, ref("work_mark")))));
