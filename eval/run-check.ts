/** Runs the app's real check and repair, and returns every event they stream. */
import { runCheck } from "../lib/ai/check";
import type { Transport } from "../lib/ai/client";
import { runRepair } from "../lib/ai/repair";
import type { CheckEvent, RepairEvent, RepairRequest } from "../lib/contract";
import { compareRepair, evaluateReading } from "../lib/engine";

export async function check(text: string, transport: Transport): Promise<CheckEvent[]> {
  const events: CheckEvent[] = [];
  await runCheck(text, (e) => events.push(e), { transport, engine: { evaluateReading } });
  return events;
}

export async function repair(request: RepairRequest, transport: Transport): Promise<RepairEvent[]> {
  const events: RepairEvent[] = [];
  await runRepair(request, (e) => events.push(e), { transport, engine: { compareRepair, evaluateReading } });
  return events;
}
