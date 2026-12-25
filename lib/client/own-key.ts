/**
 * A visitor's own OpenRouter key. Kept in this tab's memory only: never in
 * storage, a cookie or the address, so it is gone when the page is reloaded.
 */
export const OWN_KEY_HEADER = "x-openrouter-key";

let key = "";

export const ownKey = {
  get: () => key,
  set: (value: string) => {
    key = value.trim();
  },
};

/** Looks like an OpenRouter key. Only OpenRouter can say whether it works. */
export const isKeyShaped = (value: string): boolean => /^sk-or-[\w-]{10,200}$/.test(value);
