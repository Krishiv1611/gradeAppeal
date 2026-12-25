import { RepairRequestSchema, type RepairEvent } from "@/lib/contract";
import { compareRepair, evaluateReading } from "@/lib/engine";
import { textProblem } from "@/lib/ai/check";
import { SAY } from "@/lib/ai/client";
import { allowRepairPair, allowVisitor, errorResponse, readJson, streamEvents, TOO_MANY, visitorKey } from "@/lib/ai/http";
import { geminiAllowed } from "@/lib/ai/gemini";
import { makeTransport, readOwnAccount } from "@/lib/ai/provider";
import { modelId } from "@/lib/ai/models";
import { runRepair } from "@/lib/ai/repair";

export const maxDuration = 200;

export async function POST(request: Request): Promise<Response> {
  // Larger than a check: the typed policy comes along.
  const body = await readJson(request, 1_000_000);
  const parsed = body.ok ? RepairRequestSchema.safeParse(body.value) : null;
  if (!parsed?.success) return errorResponse("BAD_REQUEST", "That request couldn't be read. Run the check again.");
  const problem = textProblem(parsed.data.text);
  if (problem) return errorResponse(problem.code, problem.message);
  const own = readOwnAccount(request);
  if (own === "bad") return errorResponse("BAD_KEY", SAY.badKey);
  const transport = own ? makeTransport(modelId(), own) : makeTransport(modelId(), undefined, geminiAllowed(request));
  if (!transport) return errorResponse("NO_KEY", SAY.noKey);
  const { finding, choiceId, wishId } = parsed.data;
  const visitor = visitorKey(request);
  const allowed = own ? true : wishId ? allowRepairPair(visitor, `${finding.id}:${choiceId}`, wishId) : allowVisitor(visitor);
  if (!allowed) return errorResponse("RATE_LIMITED", TOO_MANY);

  return streamEvents<RepairEvent>(request, (emit, signal) =>
    runRepair(parsed.data, emit, { transport, engine: { compareRepair, evaluateReading }, signal }),
  );
}
