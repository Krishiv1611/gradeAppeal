import type { Cond, Expr, Policy } from "@/lib/contract";

const INFIX = { add: " + ", mul: " × " } as const;
const COMPARE = { lt: "<", lte: "≤", gt: ">", gte: "≥", eq: "=" } as const;

/** Brackets only where leaving them out would change the sum. */
const inner = (x: Expr) => (x.op === "add" || x.op === "sub" || x.op === "mul" || x.op === "div" || x.op === "if" ? `(${flat(x)})` : flat(x));

function flat(x: Expr): string {
  switch (x.op) {
    case "const": return String(x.value);
    case "ref": return x.id;
    case "add": case "mul": return x.xs.map(inner).join(INFIX[x.op]);
    case "min": case "max": return `${x.op}(${x.xs.map(flat).join(", ")})`;
    case "sub": return `${inner(x.a)} − ${inner(x.b)}`;
    case "div": return `${inner(x.a)} ÷ ${x.by}`;
    case "if": return `if ${cond(x.when)} then ${flat(x.then)} else ${flat(x.else)}`;
    case "round": return `round_${x.mode}(${flat(x.x)}, ${x.places})`;
    case "not_accepted": return "not_accepted";
    case "undecided": return `undecided("${x.why}")`;
  }
}

function cond(c: Cond): string {
  switch (c.op) {
    case "is": return `${c.field} is ${c.value}`;
    case "and": case "or": return c.xs.map((x) => (x.op === "and" || x.op === "or" ? `(${cond(x)})` : cond(x))).join(` ${c.op} `);
    case "not": return `not (${cond(c.x)})`;
    default: return `${inner(c.a)} ${COMPARE[c.op]} ${inner(c.b)}`;
  }
}

/** One line for each outcome, with every "if" on its own line. */
function lines(x: Expr, pad: string, lead = pad): string[] {
  if (x.op !== "if") return [`${pad}${flat(x)}`];
  const rest = x.else.op === "if" ? lines(x.else, pad, `${pad}else `) : [`${pad}else`, ...lines(x.else, `${pad}  `)];
  return [`${lead}if ${cond(x.when)}`, ...lines(x.then, `${pad}  `), ...rest];
}

/** The typed rules that code really tests, printed for a person to read. */
export function policyCode({ fields, readings }: Policy): string {
  const declared = fields.map((f) =>
    f.kind === "number" ? `${f.id}: ${f.min} to ${f.max}, in steps of ${f.step}` : `${f.id}: ${f.values.map((v) => v.id).join(" | ")}`,
  );
  const results = readings.map((r, i) =>
    [
      readings.length > 1 ? `result, reading ${i + 1} =` : "result =",
      ...lines(r.result, "  "),
      ...(r.passed ? [`passes if ${cond(r.passed)}`] : []),
    ].join("\n"),
  );
  return [declared.join("\n"), ...results].join("\n\n");
}
