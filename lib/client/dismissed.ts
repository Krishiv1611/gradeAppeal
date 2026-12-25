/**
 * Remembers which findings the teacher called intended. Only finding ids are
 * kept, never any pasted text. If storage is blocked it lasts until reload.
 */
const KEY = "grade-appeal:intended";
const NONE: readonly string[] = [];

let ids: readonly string[] | null = null;
const listeners = new Set<() => void>();

function read(): readonly string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x) => typeof x === "string") : NONE;
  } catch {
    return NONE;
  }
}

function write(next: readonly string[]) {
  ids = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: kept in memory only.
  }
  listeners.forEach((listener) => listener());
}

export const dismissed = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get(): readonly string[] {
    ids ??= read();
    return ids;
  },
  getServer: () => NONE,
  add: (id: string) => write([...dismissed.get().filter((x) => x !== id), id]),
  remove: (id: string) => write(dismissed.get().filter((x) => x !== id)),
};
