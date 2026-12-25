/** Every sentence the Check screen says when something goes wrong, in one place. */
import { MAX_POLICY_CHARS, type CheckStage } from "@/lib/contract";
import type { Failure } from "@/lib/client/stream";

export const LIMIT = MAX_POLICY_CHARS.toLocaleString("en-US");

export const STAGES: { id: CheckStage; label: string }[] = [
  { id: "find_examples", label: "Looking for your own worked examples" },
  { id: "self_exam", label: "Covering the answers and asking your rules" },
  { id: "vocabulary", label: "Listing what your rules depend on" },
  { id: "translate", label: "Reading your rules more than once" },
  { id: "search", label: "Trying invented students" },
];

export type Problem = { title: string; next: string; /** The text needs changing, so trying again as it is won't help. */ aboutText?: true };

const PROBLEMS: Record<Failure["code"], Problem> = {
  TOO_LONG: {
    title: `That's more than ${LIMIT} characters.`,
    next: "Keep only the part about how marks are worked out, then check it again.",
    aboutText: true,
  },
  EMPTY: { title: "There's nothing to check yet.", next: "Paste your grading rules below.", aboutText: true },
  NOT_A_POLICY: {
    title: "This doesn't read like grading rules.",
    next: "Paste the part that says how marks are worked out: weights, late work, missed classes, resits.",
    aboutText: true,
  },
  OTHER_LANGUAGE: {
    title: "We can only check rules written in English.",
    next: "Paste an English version of the same rules.",
    aboutText: true,
  },
  AI_DOWN: { title: "The AI isn't answering right now.", next: "Try again in a minute, or open an example." },
  NO_KEY: {
    title: "Live checks aren't switched on here.",
    next: "The server has no AI key, so new rules can't be read. Use your own key below, or open an example.",
  },
  BAD_KEY: { title: "Your OpenRouter key didn't work.", next: "Check that it is complete and has credit left, or clear it to use ours." },
  RATE_LIMITED: {
    title: "Live checks have hit a limit for now.",
    next: "Add your own OpenRouter key to keep going, try again later, or open a prepared example. Those need no AI to open.",
  },
  BAD_AI_OUTPUT: { title: "The AI's answer didn't hold together, so we threw it away.", next: "Try again. It usually differs from run to run." },
  BAD_REQUEST: { title: "The server couldn't read that text.", next: "Paste it again as plain text.", aboutText: true },
  NETWORK: { title: "We couldn't reach the server.", next: "Check your connection, then try again." },
  CUT_OFF: { title: "The check stopped half way.", next: "Try again." },
};

export const problemFor = (failure: Failure): Problem => PROBLEMS[failure.code];

/** Failures that a visitor's own key gets past. */
export const ownKeyHelps = (code: Failure["code"]): boolean =>
  code === "RATE_LIMITED" || code === "NO_KEY" || code === "BAD_KEY";

/** What /api/health already knows before anyone presses a button. Null while our own key works. */
export function sharedKeyProblem(health: unknown): Problem | null {
  if (typeof health !== "object" || health === null) return null;
  const { keyPresent, limitReached } = health as { keyPresent?: unknown; limitReached?: unknown };
  if (limitReached === true) {
    return {
      title: "Our free live checks are used up for now.",
      next: "Add your own OpenRouter key to keep going, or open a prepared example. Those need no AI to open.",
    };
  }
  return keyPresent === false ? PROBLEMS.NO_KEY : null;
}
