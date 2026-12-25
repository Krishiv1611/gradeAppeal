import { CheckRequestSchema, type CheckEvent } from "@/lib/contract";
import { evaluateReading } from "@/lib/engine";
import { runCheck, textProblem } from "@/lib/ai/check";
import { SAY } from "@/lib/ai/client";
import { allowVisitor, errorResponse, readJson, streamEvents, TOO_MANY, visitorKey } from "@/lib/ai/http";
import { makeTransport } from "@/lib/ai/provider";

export const maxDuration = 200;

export async function POST(request: Request): Promise<Response> {
  const body = await readJson(request, 200_000);
  if (!body.ok) {
    return body.tooBig
      ? errorResponse("TOO_LONG", "That's far too long. Paste only the part about grades.")
      : errorResponse("BAD_REQUEST", "That request couldn't be read.");
  }
  const parsed = CheckRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    const empty = typeof body.value === "object" && body.value !== null && "text" in body.value && body.value.text === "";
    return empty
      ? errorResponse("EMPTY", "There's nothing here yet. Paste your grading rules first.")
      : errorResponse("BAD_REQUEST", "That request couldn't be read.");
  }
  // Answered before anything that costs money, or counts against the visitor.
  const problem = textProblem(parsed.data.text);
  if (problem) return errorResponse(problem.code, problem.message);
  const transport = makeTransport();
  if (!transport) return errorResponse("NO_KEY", SAY.noKey);
  if (!allowVisitor(visitorKey(request))) return errorResponse("RATE_LIMITED", TOO_MANY);

  return streamEvents<CheckEvent>(request, (emit, signal) =>
    runCheck(parsed.data.text, emit, { transport, engine: { evaluateReading }, signal }),
  );
}
