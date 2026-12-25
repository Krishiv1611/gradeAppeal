"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";

const never = () => () => {};

/**
 * One tap, and the browser's own print window opens, where anyone can save a
 * PDF. The report is only on the page while it prints, and nothing is sent.
 */
export function SaveReport({ memo, rules }: { memo: string; rules: string }) {
  // Counts taps. Some in-app browsers never say they have finished printing, and a second tap must still work.
  const [taps, setTaps] = useState(0);
  const ready = useSyncExternalStore(never, () => true, () => false);

  useEffect(() => {
    if (taps === 0) return;
    const done = () => setTaps(0);
    window.addEventListener("afterprint", done);
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [taps]);

  const [title, ...sections] = memo.split("\n\n");
  return (
    <>
      <Button variant="secondary" onClick={() => setTaps((n) => n + 1)}>
        Save a report (PDF)
      </Button>
      {ready && taps > 0
        ? createPortal(
            <article className="ga-report">
              <h1>{title}</h1>
              {sections.map((section, i) => {
                const [head, ...body] = section.split("\n");
                return body.length > 0 ? (
                  <section key={i}>
                    <h2>{head.replace(/:$/, "")}</h2>
                    <p>{body.join("\n")}</p>
                  </section>
                ) : (
                  <p key={i}>{section}</p>
                );
              })}
              <section>
                <h2>The corrected rules</h2>
                <p className="ga-policy-words">{rules}</p>
              </section>
              <footer>Made with Grade Appeal. The AI can misread a rule, so check the exact words above.</footer>
            </article>,
            document.body,
          )
        : null}
    </>
  );
}
