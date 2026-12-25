"use client";

import { useRef, useState } from "react";
import { Button, Disclosure } from "@/components/ui";
import { isKeyShaped, ownKey } from "@/lib/client/own-key";

/**
 * A visitor's own OpenRouter key. Optional and folded away while the site's own
 * key works. With `onUse`, it takes over: open, with a button that carries on.
 */
export function OwnKey({ onUse, action = "Check with my key" }: { onUse?: () => void; action?: string }) {
  const [value, setValue] = useState(ownKey.get);
  const input = useRef<HTMLInputElement>(null);
  const set = (next: string) => {
    setValue(next);
    ownKey.set(next);
  };
  const ready = isKeyShaped(value.trim());
  const odd = value.trim() !== "" && !ready;

  function carryOn() {
    if (ready) onUse?.();
    else input.current?.focus();
  }

  const field = (
    <>
      <label htmlFor="own-key" className="font-semibold">
        OpenRouter key
      </label>
      <div className="mt-2 flex flex-wrap gap-3">
        <input
          ref={input}
          id="own-key"
          type="password"
          value={value}
          onChange={(event) => set(event.target.value)}
          onKeyDown={(event) => {
            // Inside the paste form, Enter would send it. Here it does what the button does.
            if (event.key !== "Enter" || !onUse) return;
            event.preventDefault();
            carryOn();
          }}
          placeholder="sk-or-..."
          autoComplete="off"
          spellCheck={false}
          aria-describedby="own-key-help"
          aria-invalid={odd || undefined}
          className="min-h-13 min-w-0 flex-[1_1_14rem] rounded-xl border-[1.5px] border-ink bg-paper px-3"
        />
        {onUse ? (
          <Button className="max-sm:w-full" onClick={carryOn}>
            {action}
          </Button>
        ) : null}
        {value === "" ? null : (
          <Button variant="quiet" onClick={() => set("")}>
            Clear
          </Button>
        )}
      </div>
      <p id="own-key-help" className="mt-3 max-w-[62ch] text-sm text-muted">
        {odd ? "OpenRouter keys start with sk-or-. " : null}
        {onUse ? null : "You don’t need this: live checks are on us, up to a limit. "}
        With your own key, checks are paid from your account and we set no limit. The key is sent through our server
        to OpenRouter with each check. We never save it, and it is gone when you reload this page.
        {onUse ? (
          <>
            {" "}
            No key yet?{" "}
            {/* A new tab, because the pasted text lives only in this one. */}
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-action underline underline-offset-4"
            >
              Make one at OpenRouter (new tab)
            </a>
            .
          </>
        ) : null}
      </p>
    </>
  );

  if (onUse) {
    return (
      <section aria-label="Use your own key" className="mt-4 rounded-2xl border-2 border-action bg-paper p-4 sm:p-6">
        {field}
      </section>
    );
  }
  return (
    <div className="mt-5">
      <Disclosure summary={value.trim() === "" ? "Bring your own key (optional)" : "Using your own key"}>{field}</Disclosure>
    </div>
  );
}
