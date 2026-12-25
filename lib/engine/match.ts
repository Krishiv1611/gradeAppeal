/** Two versions of a policy may name or order the same things differently after a blind re-translation. */
import type { Field, Policy, Student } from "../contract";
import type { Binding } from "./evaluate";
import type { Space } from "./space";

export type Match = { bindings: Map<string, Binding>; toAfter: (s: Student) => Student };
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** By id first, then by label. */
function pairUp<T extends { id: string; label: string }>(olds: T[], news: T[], fits: (a: T, b: T) => boolean = () => true): Map<T, T> {
  const out = new Map<T, T>();
  const taken = new Set<T>();
  for (const same of [(a: T, b: T) => a.id === b.id, (a: T, b: T) => plain(a.label) === plain(b.label)]) {
    for (const a of olds) {
      if (out.has(a)) continue;
      const found = news.filter((b) => !taken.has(b) && fits(a, b) && same(a, b));
      if (found.length !== 1) continue;
      out.set(a, found[0]);
      taken.add(found[0]);
    }
  }
  return out;
}

/** Returns a plain reason when the two versions cannot be compared. */
export function matchFields(space: Space, before: Policy, after: Policy, usedBefore: Set<string>, usedAfter: Set<string>): Match | string {
  const fields = pairUp<Field>(before.fields, after.fields, (a, b) => a.kind === b.kind);
  // A single situation field is recognised by its situations, whatever it is called.
  const loose = (p: Policy, taken: Field[]) => p.fields.filter((f) => f.kind === "status" && !taken.includes(f));
  const [a, ...moreA] = loose(before, [...fields.keys()]);
  const [b, ...moreB] = loose(after, [...fields.values()]);
  if (a?.kind === "status" && b?.kind === "status" && !moreA.length && !moreB.length && pairUp(a.values, b.values).size === a.values.length) fields.set(a, b);

  const bindings = new Map<string, Binding>();
  const renames: { from: Field; to: Field; values: Map<string, string> }[] = [];
  for (const [at, { field, grid }] of space.axes.entries()) {
    const to = fields.get(field);
    if (!to) {
      if (usedBefore.has(field.id)) return `The re-check of the new wording did not find "${field.label}", so the two versions can't be compared.`;
      continue;
    }
    const values = new Map<string, string>();
    if (field.kind === "number" && to.kind === "number") {
      const rescaled = field.unit !== "days" && field.unit !== "count" && (to.max * 10 <= field.max || field.max * 10 <= to.max);
      if (rescaled) return `The re-check of the new wording measured "${field.label}" on a different scale, so the two versions can't be compared.`;
      bindings.set(to.id, { at, kind: "number", grid });
    } else if (field.kind === "status" && to.kind === "status") {
      const pairs = pairUp(field.values, to.values);
      const missing = field.values.find((v) => !pairs.has(v));
      if (missing && (usedBefore.has(field.id) || usedAfter.has(to.id))) {
        return `The re-check of the new wording did not find the situation "${missing.label}", so the two versions can't be compared.`;
      }
      // A situation that is new in the rewrite had no students before: it matches nobody.
      const index = new Map(to.values.map((v) => [v.id, -1]));
      field.values.forEach((v, i) => {
        const w = pairs.get(v);
        if (!w) return;
        index.set(w.id, i);
        values.set(v.id, w.id);
      });
      bindings.set(to.id, { at, kind: "status", values: index });
    }
    renames.push({ from: field, to, values });
  }
  const extra = after.fields.find((f) => usedAfter.has(f.id) && !bindings.has(f.id));
  if (extra) return `The new wording depends on something the old rules did not: "${extra.label}".`;
  return {
    bindings,
    toAfter: (s) => Object.fromEntries(renames.map(({ from, to, values }) => [to.id, values.get(String(s[from.id])) ?? s[from.id]])),
  };
}
