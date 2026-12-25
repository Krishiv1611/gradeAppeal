import type { EngineApi } from "../contract";
import { evaluateReading } from "./evaluate";
import { compareRepair } from "./repair";
import { searchPolicy } from "./search";
import { whoPays } from "./who-pays";

export { evaluateReading, searchPolicy, compareRepair, whoPays };

/** Fails to compile if the engine stops matching the contract. */
({ evaluateReading, searchPolicy, compareRepair, whoPays }) satisfies EngineApi;
