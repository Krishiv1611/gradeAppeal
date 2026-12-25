/**
 * A result, packed into the part of a link after "#". Browsers never send that
 * part to a server, so the link is the only copy.
 *
 * Anyone can write such a link, so nothing in it is believed: every quote is
 * looked up in the text, and the engine works every mark out again.
 */
import { z } from "zod";
import {
  EditSchema, FindingSchema, MAX_FINDINGS, MAX_POLICY_CHARS, PolicySchema, SideSchema, WishSchema,
  type Edit, type Finding, type Policy, type SearchResult, type Side, type WhoPays,
} from "@/lib/contract";
import { compareRepair, whoPays } from "@/lib/engine";
import { runSearch } from "./search";

/** Mail and chat apps cut very long links. */
const MAX_DATA = 16_000;
/** A few kilobytes can unpack to gigabytes. A real result is far below this. */
const MAX_UNPACKED = 500_000;

const SharedSchema = z.object({
  text: z.string().min(1).max(MAX_POLICY_CHARS),
  policy: PolicySchema.nullable(),
  /** The one being read comes first. */
  findings: z.array(FindingSchema).min(1).max(MAX_FINDINGS),
  /** The fix chosen for the first finding. Its marks and its text are worked out again, so they aren't in here. */
  fix: z
    .object({
      choiceId: z.string(),
      wishId: WishSchema.shape.id.optional(),
      edits: z.array(EditSchema).min(1),
      policyAfter: PolicySchema,
    })
    .optional(),
});
export type Shared = z.infer<typeof SharedSchema>;

export type Packed =
  | { data: string; /** What had to be left out to keep the link short. */ fix: boolean; findings: number }
  | { problem: "unsupported" | "too_long" | "doubtful" };

export type Opened = {
  text: string;
  policy: Policy | null;
  findings: Finding[];
  search: SearchResult | null;
  /** False if a finding came from the policy's worked example. Only an AI could work that out again. */
  recomputed: boolean;
  fix?: { choiceId: string; edits: Edit[]; newText: string; sides: Side[]; policyAfter: Policy; pays?: WhoPays };
};

type Search = (policy: Policy, agreed: boolean) => Promise<SearchResult>;
const inWorker: Search = (policy, agreed) => runSearch(policy, { agreed });

/** Drops the fix, then the other findings, until it fits. A link that wouldn't open is never handed out. */
export async function packShared(shared: Shared, search: Search = inWorker): Promise<Packed> {
  const noFix = { ...shared, fix: undefined };
  let problem: "too_long" | "doubtful" = "too_long";
  try {
    for (const version of [shared, noFix, { ...noFix, findings: noFix.findings.slice(0, 1) }]) {
      const data = await pack(version);
      if (data.length > MAX_DATA) continue;
      if (await openShared(data, search)) return { data, fix: version.fix !== undefined, findings: version.findings.length };
      problem = "doubtful";
    }
    return { problem };
  } catch {
    return { problem: "unsupported" };
  }
}

/** Null when it can't be read, or when anything in it doesn't add up. */
export async function openShared(data: string, search: Search = inWorker): Promise<Opened | null> {
  try {
    if (data.length > MAX_DATA) return null;
    const { text, policy, findings, fix } = SharedSchema.parse(await unpack(data));
    if (!quotesAreReal({ policy, findings }, text)) return null;

    const typed = findings.find(isTyped);
    if (typed && !policy) return null;
    const found = typed && policy ? await search(policy, typed.agreed) : null;
    const again = findings.map((finding) => {
      if (!isTyped(finding)) return answerIsPrinted(finding) ? finding : null;
      // The engine's own finding is what gets shown, so the link can't put words in our mouth.
      const mine = found?.findings.find((f) => f.id === finding.id);
      return mine && same(mine.sides, finding.sides) ? mine : null;
    });
    if (!again.every((finding) => finding !== null)) return null;

    const opened: Opened = { text, policy, findings: again, search: found, recomputed: findings.every(isTyped) };
    if (!fix) return opened;
    const choice = again[0].choices.find((c) => c.id === fix.choiceId);
    const wish = choice?.wishes?.find((w) => w.id === fix.wishId);
    if (!policy || !choice || (choice.wishes && !wish)) return null;
    const newText = applyEdits(text, fix.edits);
    const checked = compareRepair(policy, fix.policyAfter, again[0], choice, wish);
    if (!checked.ok || !quotesAreReal(fix.policyAfter, newText)) return null;
    const pays = wish ? { pays: whoPays(policy, fix.policyAfter) } : {};
    return { ...opened, fix: { choiceId: choice.id, edits: fix.edits, newText, sides: checked.sides, policyAfter: fix.policyAfter, ...pays } };
  } catch {
    return null;
  }
}

/** The text after a fix. Only offered in a link if it matches the text the fix really gave. */
export const applyEdits = (text: string, edits: Edit[]): string =>
  edits.reduce((done, edit) => done.replace(edit.old, () => edit.new), text);

/** Found by code from the typed rules. The other two kinds come from the policy's own example. */
const isTyped = ({ type }: Finding) => type !== "CONTRADICTION" && type !== "OMISSION";

/** The answer we call "your example's" has to be the one the example prints. */
const answerIsPrinted = ({ example, sides }: Finding) =>
  example !== undefined &&
  example.expected === example.expectedSpan.quote &&
  example.expectedSpan.start >= example.span.start &&
  example.expectedSpan.end <= example.span.end &&
  sides.some((side) => side.result === example.expected);

/** Every quote anywhere inside has to be in the text, at its place. */
function quotesAreReal(value: unknown, text: string): boolean {
  if (typeof value !== "object" || value === null) return true;
  if ("quote" in value && "start" in value && "end" in value) {
    return text.slice(Number(value.start), Number(value.end)) === value.quote;
  }
  return Object.values(value).every((inner) => quotesAreReal(inner, text));
}

const same = (a: Side[], b: Side[]) =>
  JSON.stringify(SideSchema.array().parse(a)) === JSON.stringify(SideSchema.array().parse(b));

/* ------------------------------ packing ------------------------------ */

export async function pack(value: unknown): Promise<string> {
  const bytes = await collect(JSON.stringify(value), new CompressionStream("deflate-raw"));
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(letters).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function unpack(data: string): Promise<unknown> {
  const letters = atob(data.replaceAll("-", "+").replaceAll("_", "/"));
  const packed = Uint8Array.from(letters, (letter) => letter.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await collect(packed, new DecompressionStream("deflate-raw"))));
}

/** Stops as soon as it has too much, so a small link can't fill the memory. */
async function collect(input: string | Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) {
  const reader = new Blob([input]).stream().pipeThrough(through).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Uint8Array(await new Blob(parts).arrayBuffer());
    size += value.length;
    if (size > MAX_UNPACKED) {
      await reader.cancel();
      throw new Error("too much");
    }
    parts.push(value);
  }
}
