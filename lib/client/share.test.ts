import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SampleSchema, type Policy, type Sample } from "@/lib/contract";
import { searchPolicy } from "@/lib/engine";
import { openShared, pack, packShared, type Shared } from "./share";

const sample = (id: string): Sample =>
  SampleSchema.parse(JSON.parse(readFileSync(`evidence/samples/${id}.json`, "utf8")));
const search = async (policy: Policy, agreed: boolean) => searchPolicy(policy, { agreed });
const open = (data: string) => openShared(data, search);

const handbook = sample("handbook");
const fixed = Object.entries(handbook.repairs)
  .find(([key]) => key.endsWith(":raise"))![1]
  .find((event) => event.type === "fixed")!;

/** A fresh copy each time, so that a test can spoil it. */
const shared = (): Shared =>
  structuredClone({
    text: handbook.text,
    policy: handbook.policy!,
    findings: handbook.findings,
    fix: { choiceId: "no", wishId: "raise" as const, edits: fixed.edits, policyAfter: fixed.policyAfter! },
  });

describe("a result in a link", () => {
  it("comes back the same, with its fix", async () => {
    const packed = await packShared(shared(), search);
    if (!("data" in packed)) throw new Error(packed.problem);
    expect(packed).toMatchObject({ fix: true, findings: 1 });
    expect(packed.data).toMatch(/^[\w-]+$/);
    expect(packed.data.length).toBeLessThan(16_000);

    const opened = await open(packed.data);
    expect(opened?.text).toBe(handbook.text);
    expect(opened?.recomputed).toBe(true);
    expect(opened?.findings[0].sides).toEqual(handbook.findings[0].sides);
    expect(opened?.fix?.newText).toBe(fixed.newText);
    expect(opened?.fix?.sides).toEqual(fixed.sides);
    expect(opened?.fix?.pays).toMatchObject({ students: 2000, lose: 0 });
  });

  it("shows the engine's words, not the link's", async () => {
    const forged = shared();
    forged.findings[0].headline = "This school cheats.";
    const opened = await open(await pack(forged));
    expect(opened?.findings[0].headline).toContain("Skipping class beats coming to class.");
  });

  it("refuses a changed mark, quote, text, rule or fix", async () => {
    const spoil: ((s: Shared) => void)[] = [
      (s) => { s.findings[0].sides[1].result = "90"; },
      (s) => { s.findings[0].sides[1].spans[0].quote = "Skipping is fine."; },
      (s) => { s.text = s.text.replace("70 percent", "90 percent"); },
      (s) => { s.policy = JSON.parse(JSON.stringify(s.policy).replaceAll('"value":50', '"value":90')) as Policy; },
      (s) => { s.policy = null; },
      (s) => { s.fix!.policyAfter = structuredClone(s.policy!); },
      (s) => { s.fix!.edits[0].new = "Late work is never accepted."; },
      (s) => { s.fix!.choiceId = "intended"; },
    ];
    for (const change of spoil) {
      const forged = shared();
      change(forged);
      expect(await open(await pack(forged)), change.toString()).toBeNull();
    }
  });

  it("checks only the quotes and the printed answer of a worked example", async () => {
    const { text, findings } = sample("own-example");
    const link: Shared = { text, policy: null, findings };
    expect(await open(await pack(link))).toMatchObject({ recomputed: false, findings });
    const forged = structuredClone(link);
    forged.findings[0].example!.expected = "F";
    expect(await open(await pack(forged))).toBeNull();
  });

  it("refuses rubbish and oversized links without throwing", async () => {
    const cut = (await pack(shared())).slice(0, 200);
    const huge = shared();
    huge.text = "a".repeat(13_000);
    for (const data of ["", "content", "!!!", "AAAA", cut, await pack("words"), await pack({}), await pack(huge), "A".repeat(16_001)]) {
      expect(await open(data)).toBeNull();
    }
  });

  it("stops unpacking when there is too much", async () => {
    const stream = new Blob([" ".repeat(5_000_000)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const data = Buffer.from(await new Response(stream).arrayBuffer()).toString("base64url");
    expect(data.length).toBeLessThan(16_000);
    expect(await open(data)).toBeNull();
  });

  it("leaves the fix out when the link gets too long, and says so when nothing fits", async () => {
    // Letters that don't compress, in the fix only and then in the rules.
    let seed = 1;
    const noise = (n: number) => Array.from({ length: n }, () => String.fromCharCode(33 + ((seed = (seed * 48271) % 2147483647) % 90))).join("");
    const longFix = shared();
    longFix.fix!.edits.push({ old: "zz", new: noise(16_000) });
    expect(await packShared(longFix, search)).toMatchObject({ fix: false, findings: 1 });
    const longText = shared();
    longText.text += Array.from({ length: 9_000 }, () => String.fromCharCode(0x4e00 + ((seed = (seed * 48271) % 2147483647) % 20_000))).join("");
    expect(await packShared(longText, search)).toEqual({ problem: "too_long" });
  });
});
