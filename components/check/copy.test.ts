import { describe, expect, it } from "vitest";
import { ownKeyHelps, sharedKeyProblem } from "./copy";

describe("when a visitor's own key takes over", () => {
  it("is offered for the failures it gets past, and for no other", () => {
    expect((["RATE_LIMITED", "NO_KEY", "BAD_KEY"] as const).every(ownKeyHelps)).toBe(true);
    expect((["AI_DOWN", "NETWORK", "CUT_OFF", "TOO_LONG", "EMPTY", "BAD_AI_OUTPUT"] as const).some(ownKeyHelps)).toBe(false);
  });

  it("is offered from the start only when the site's own key can't be used", () => {
    expect(sharedKeyProblem({ ok: true, keyPresent: true, limitReached: false })).toBeNull();
    expect(sharedKeyProblem({ ok: false, keyPresent: true, limitReached: true })?.title).toMatch(/used up/);
    expect(sharedKeyProblem({ ok: false, keyPresent: false, limitReached: false })?.title).toMatch(/aren't switched on/);
    // The provider is down, or the answer isn't ours: a key wouldn't help, so say nothing.
    expect(sharedKeyProblem({ ok: false, keyPresent: true, limitReached: false })).toBeNull();
    expect([null, "down", {}].map(sharedKeyProblem)).toEqual([null, null, null]);
  });
});
