"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Disclosure, Notice } from "@/components/ui";
import { MAX_POLICY_CHARS } from "@/lib/contract";
import { isKeyShaped, ownKey } from "@/lib/client/own-key";
import { FILE_TYPES, readFile } from "@/lib/client/read-file";
import type { Failure } from "@/lib/client/stream";
import { LIMIT, problemFor } from "./copy";
import { LIVE_EXAMPLES } from "./live-examples";

/** One box, already focused. Whatever goes wrong, the text stays in it. */
export function PasteForm({
  text,
  failure,
  googleMayKeep,
  onType,
  onGo,
}: {
  text: string;
  failure: Failure | null;
  googleMayKeep: boolean;
  onType: (text: string) => void;
  onGo: (text: string) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  // Problems found here, before anything is sent. The server checks again.
  const [local, setLocal] = useState<Failure | null>(null);
  const [file, setFile] = useState<{ note: string; bad?: true } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const shown = local ?? failure;
  const problem = shown ? problemFor(shown) : null;
  const tooLong = text.length > MAX_POLICY_CHARS;

  useEffect(() => {
    box.current?.focus();
  }, []);

  function go() {
    const code = text.trim() === "" ? "EMPTY" : tooLong ? "TOO_LONG" : null;
    if (code) {
      setLocal({ code });
      box.current?.focus();
      return;
    }
    onGo(text);
  }

  async function open(chosen: File | undefined) {
    if (!chosen) return;
    setFile({ note: `Opening ${chosen.name}\u2026` });
    const read = await readFile(chosen);
    if (!read.ok) return setFile({ note: read.why, bad: true });
    setLocal(null);
    onType(read.text);
    setFile({
      note: read.from
        ? `${chosen.name} is long, so we kept the parts about marks, late work and absences. Read them before you check: something may be missing.`
        : `Opened ${chosen.name}. Read it through before you check.`,
    });
  }

  return (
    <form
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <h1 className="text-[1.875rem] leading-[1.15] font-bold sm:text-[2.5rem]">
        <label htmlFor="rules">Paste your grading rules</label>
      </h1>
      <p id="rules-help" className="mt-3 text-muted">
        If they contain a worked example, we cover its answer and see whether your own rules reach it.
      </p>

      {problem ? (
        <div className="mt-6">
          <Notice tone="problem" title={problem.title}>
            {problem.next}
            {!problem.aboutText && text !== "" ? " Your text is still here." : null}
          </Notice>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="secondary" onClick={() => picker.current?.click()}>
          Open a file
        </Button>
        <p className={file?.bad ? "font-semibold" : "text-muted"} role="status">
          {file?.note ?? "PDF, Word or text. It stays on your device until you check it."}
        </p>
        <input
          ref={picker}
          type="file"
          accept={FILE_TYPES}
          className="sr-only"
          tabIndex={-1}
          aria-label="Open a file with your grading rules"
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      <textarea
        ref={box}
        id="rules"
        value={text}
        onChange={(event) => {
          setLocal(null);
          onType(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            go();
          }
        }}
        aria-describedby="rules-help rules-count"
        aria-invalid={tooLong || undefined}
        autoComplete="off"
        spellCheck={false}
        className="mt-4 block h-[40vh] min-h-56 w-full resize-y rounded-[0.25rem] border-[1.5px] border-ink bg-paper p-4 font-policy text-[1.0625rem] leading-[1.7] sm:p-5"
      />

      <div className="mt-4 flex flex-col gap-4 sm:flex-row-reverse sm:items-center sm:justify-between">
        <Button type="submit" className="max-sm:w-full">
          Check my rules
        </Button>
        <p id="rules-count" className={`tabular-nums ${tooLong ? "font-semibold text-ink" : "text-muted"}`}>
          {text.length.toLocaleString("en-US")} of {LIMIT} characters
          {tooLong ? `. Remove ${(text.length - MAX_POLICY_CHARS).toLocaleString("en-US")}.` : null}
        </p>
      </div>

      <p className="mt-8 max-w-[62ch] text-sm text-muted">
        No account and no key needed. We don&rsquo;t save what you paste. It is sent to an AI service to be read, so leave out students&rsquo; names.
        {googleMayKeep ? " If our backup answers, Google may use the text to improve its products, and people there may read it." : null}
      </p>
      <OwnKey />
      {/* Never offered over someone's own words: one tap would replace them. */}
      {text.trim() === "" || LIVE_EXAMPLES.some((example) => example.text === text) ? (
        <div className="mt-8 border-t border-line pt-5">
          <h2 className="font-semibold">Made-up rules, checked live</h2>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
            {LIVE_EXAMPLES.map((example) => (
              <Button
                key={example.id}
                variant="secondary"
                onClick={() => {
                  setLocal(null);
                  onType(example.text);
                  onGo(example.text);
                }}
              >
                {example.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <SampleLinks />
    </form>
  );
}

/** Optional. Without it, the site's own key is used. */
function OwnKey() {
  const [value, setValue] = useState(ownKey.get);
  const set = (next: string) => {
    setValue(next);
    ownKey.set(next);
  };
  const odd = value.trim() !== "" && !isKeyShaped(value.trim());
  return (
    <div className="mt-5">
      <Disclosure summary={value.trim() === "" ? "Bring your own key (optional)" : "Using your own key"}>
        <label htmlFor="own-key" className="font-semibold">
          OpenRouter key
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="own-key"
            type="password"
            value={value}
            onChange={(event) => set(event.target.value)}
            placeholder="sk-or-..."
            autoComplete="off"
            spellCheck={false}
            aria-describedby="own-key-help"
            aria-invalid={odd || undefined}
            className="min-h-11 w-full min-w-0 rounded-[0.25rem] border-[1.5px] border-ink bg-paper px-3"
          />
          {value === "" ? null : (
            <Button variant="quiet" onClick={() => set("")}>
              Clear
            </Button>
          )}
        </div>
        <p id="own-key-help" className="mt-3 max-w-[62ch] text-sm text-muted">
          {odd ? "OpenRouter keys start with sk-or-. " : null}
          You don&rsquo;t need this: live checks are on us, up to a limit. With your own key, checks are paid from
          your account and we set no limit. The key is sent through our server to OpenRouter with each check. We
          never save it, and it is gone when you reload this page.
        </p>
      </Disclosure>
    </div>
  );
}

const SAMPLES = [
  { id: "handbook", label: "Skipping class beats coming" },
  { id: "own-example", label: "A rule that fails its own exam" },
  { id: "uk-policy", label: "One paper, two marks" },
  { id: "clean", label: "Rules where we find nothing" },
] as const;

export function SampleLinks() {
  return (
    <div className="mt-8 border-t border-line pt-5 text-[0.9375rem]">
      <h2 className="font-semibold">Or open a prepared example</h2>
      <ul className="mt-1 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
        {SAMPLES.map(({ id, label }) => (
          <li key={id}>
            <Link
              href={`/check?sample=${id}`}
              className="inline-flex min-h-11 items-center text-action underline underline-offset-4"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
