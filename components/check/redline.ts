/** Splits an edit into the words both versions share and the words that changed between them. */
export function redline(before: string, after: string): { head: string; old: string; new: string; tail: string } {
  const a = before.split(/(?<=\s)/);
  const b = after.split(/(?<=\s)/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return {
    head: a.slice(0, start).join(""),
    old: a.slice(start, a.length - end).join(""),
    new: b.slice(start, b.length - end).join(""),
    tail: a.slice(a.length - end).join(""),
  };
}
