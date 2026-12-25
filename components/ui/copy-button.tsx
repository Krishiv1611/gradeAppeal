"use client";

import { useEffect, useState } from "react";

type State = "ready" | "copied" | "failed";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard access can be refused (http, embedded views). Try the old way.
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}

export function CopyButton({
  text,
  label,
  variant = "primary",
}: {
  text: string;
  label: string;
  variant?: "primary" | "secondary" | "quiet";
}) {
  const [state, setState] = useState<State>("ready");

  useEffect(() => {
    if (state === "ready") return;
    const timer = setTimeout(() => setState("ready"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  const message =
    state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy. Select the text instead." : "";

  return (
    <>
      <button
        type="button"
        className="ga-button ga-copy"
        data-variant={variant}
        onClick={async (event) => {
          const button = event.currentTarget;
          setState((await copy(text)) ? "copied" : "failed");
          button.focus();
        }}
      >
        {/* Both labels share one cell, so the button never changes width. */}
        <span data-shown={state === "ready"} aria-hidden={state !== "ready"}>
          {label}
        </span>
        <span data-shown={state !== "ready"} aria-hidden={state === "ready"}>
          {state === "failed" ? "Couldn't copy" : "Copied"}
        </span>
      </button>
      <span className={state === "failed" ? "ga-copy-help" : "sr-only"} role="status">
        {message}
      </span>
    </>
  );
}
