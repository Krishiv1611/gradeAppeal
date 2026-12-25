"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Notice } from "@/components/ui";
import { MAX_POLICY_CHARS } from "@/lib/contract";
import { FILE_TYPES, readFile } from "@/lib/client/read-file";
import type { Failure } from "@/lib/client/stream";
import styles from "./check.module.css";
import { LIMIT, ownKeyHelps, problemFor, sharedKeyProblem } from "./copy";
import { LIVE_EXAMPLES } from "./live-examples";
import { OwnKey } from "./own-key-field";

/** One box, already focused. Whatever goes wrong, the text stays in it. */
export function PasteForm({
  text,
  failure,
  onType,
  onGo,
}: {
  text: string;
  failure: Failure | null;
  onType: (text: string) => void;
  onGo: (text: string) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  // Problems found here, before anything is sent. The server checks again.
  const [local, setLocal] = useState<Failure | null>(null);
  const [file, setFile] = useState<{ note: string; bad?: true } | null>(null);
  // Set when our own key can't be used, so nobody presses the button to find out.
  const [shared, setShared] = useState<ReturnType<typeof sharedKeyProblem>>(null);
  const picker = useRef<HTMLInputElement>(null);
  const shown = local ?? failure;
  const problem = shown ? problemFor(shown) : shared;
  const keyHelps = shown ? ownKeyHelps(shown.code) : shared !== null;
  const tooLong = text.length > MAX_POLICY_CHARS;

  useEffect(() => {
    box.current?.focus();
  }, []);

  useEffect(() => {
    const leaving = new AbortController();
    fetch("/api/health", { signal: leaving.signal })
      .then((response) => response.json())
      .then((health) => setShared(sharedKeyProblem(health)))
      // Not knowing is no reason to worry anyone.
      .catch(() => {});
    return () => leaving.abort();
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
    setFile({
      note: chosen.type.startsWith("image/")
        ? `Reading ${chosen.name} on your device. This can take half a minute.`
        : `Opening ${chosen.name}\u2026`,
    });
    const read = await readFile(chosen);
    if (!read.ok) return setFile({ note: read.why, bad: true });
    setLocal(null);
    onType(read.text);
    const { from, pictures } = read;
    setFile({
      note: [
        from
          ? `${chosen.name} is long, so we kept the parts about marks, late work and absences. Read them before you check: something may be missing.`
          : `Opened ${chosen.name}. Read it through before you check.`,
        pictures && pictures.read < pictures.of ? `Only the first ${pictures.read} of ${pictures.of} pages were read.` : "",
        pictures
          ? "We read this from a picture, so some words or numbers may be wrong. Compare it with the paper before you check."
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
  }

  return (
    <form
      className="grid w-full gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-10"
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <div className="ga-card px-4 py-6 sm:p-8 lg:p-10">
        <h1 className="text-[2.125rem] leading-[1.06] font-extrabold sm:text-[3.25rem]">
          <label htmlFor="rules">Paste your grading rules</label>
        </h1>
        <p id="rules-help" className="mt-3 max-w-[60ch] text-lg text-muted">
          If they contain a worked example, we cover its answer and see whether your own rules reach it.
        </p>

        {problem ? (
          <div className="mt-6">
            <Notice tone="problem" title={problem.title}>
              {problem.next}
              {!problem.aboutText && text !== "" ? " Your text is still here." : null}
            </Notice>
            {keyHelps ? <OwnKey onUse={go} /> : null}
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="secondary" onClick={() => picker.current?.click()}>
            Open a file
          </Button>
          <p className={file?.bad ? "font-semibold" : "text-muted"} role="status">
            {file?.note ?? "Photo, PDF, Word or text. It stays on your device until you check it."}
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
          className={`${styles.ruled} mt-4 block h-[42vh] min-h-64 w-full resize-y rounded-xl border-[1.5px] border-ink font-policy text-[1.0625rem]`}
        />

        <div className="mt-5 flex flex-col gap-4 sm:flex-row-reverse sm:items-center sm:justify-between">
          <Button type="submit" variant={keyHelps ? "secondary" : "primary"} className="max-sm:w-full">
            Check my rules
          </Button>
          <p id="rules-count" className={`tabular-nums ${tooLong ? "font-semibold text-ink" : "text-muted"}`}>
            {text.length.toLocaleString("en-US")} of {LIMIT} characters
            {tooLong ? `. Remove ${(text.length - MAX_POLICY_CHARS).toLocaleString("en-US")}.` : null}
          </p>
        </div>

        <p className="mt-4 max-w-[62ch] text-sm text-muted">
          {keyHelps ? "No account needed." : "No account and no key needed."} We don&rsquo;t save what you paste. It is sent to an AI service to be read, so leave out students&rsquo; names.
        </p>
        {keyHelps ? null : <OwnKey />}
      </div>

      <div className="space-y-8">
        <SampleLinks />
        {/* Never offered over someone's own words: one tap would replace them. */}
        {text.trim() === "" || LIVE_EXAMPLES.some((example) => example.text === text) ? (
          <div>
            <h2 className="text-lg font-bold">Made-up rules, checked live</h2>
            <ul className="mt-3 grid gap-3">
              {LIVE_EXAMPLES.map((example) => (
                <li key={example.id}>
                  <button
                    type="button"
                    className="ga-tile block w-full text-left"
                    aria-labelledby={`live-${example.id}`}
                    aria-describedby={`live-${example.id}-line`}
                    onClick={() => {
                      setLocal(null);
                      onType(example.text);
                      onGo(example.text);
                    }}
                  >
                    <TileText id={`live-${example.id}`} label={example.label} line={example.line} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </form>
  );
}

const SAMPLES = [
  { id: "handbook", label: "Skipping class beats coming", line: "US public high school handbook" },
  { id: "own-example", label: "A rule that fails its own exam", line: "US college writing syllabus" },
  { id: "uk-policy", label: "One paper, two marks", line: "UK university late work policy" },
  { id: "clean", label: "Rules where we find nothing", line: "A policy we wrote ourselves" },
] as const;

export function SampleLinks({ wide = false }: { /** Room for two in a row. */ wide?: boolean }) {
  return (
    <div>
      <h2 className="text-lg font-bold">Or open a prepared example</h2>
      <ul className={`mt-3 grid gap-3 ${wide ? "sm:grid-cols-2" : ""}`}>
        {SAMPLES.map(({ id, label, line }) => (
          <li key={id}>
            <Link
              href={`/check?sample=${id}`}
              prefetch
              className="ga-tile block"
              aria-labelledby={`sample-${id}`}
              aria-describedby={`sample-${id}-line`}
            >
              <TileText id={`sample-${id}`} label={label} line={line} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The label alone names the card. The line only describes it. */
function TileText({ id, label, line }: { id: string; label: string; line: string }) {
  return (
    <>
      <span id={id} className="block leading-snug font-bold">
        {label}
      </span>
      <span id={`${id}-line`} className="mt-1 block text-sm text-muted">
        {line}
      </span>
    </>
  );
}
