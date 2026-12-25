/** True for results that are words, such as "Not accepted", rather than a mark or a letter. */
export function isWords(value: string): boolean {
  return /\s/.test(value) && /[a-z]{4,}/i.test(value);
}

/** Break at the space nearest the middle: "Not accepted" gives "Not" and "accepted". */
export function twoLines(value: string): [string, string] {
  const spaces = [...value.matchAll(/\s/g)].map((m) => m.index);
  const middle = value.length / 2;
  const at = spaces.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
  return [value.slice(0, at), value.slice(at + 1)];
}
