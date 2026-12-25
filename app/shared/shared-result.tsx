"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckScreen } from "@/components/check/check-screen";
import { emptyState, rank, repairKey, type CheckState } from "@/components/check/model";
import { LinkButton, Notice } from "@/components/ui";
import { openShared, type Opened } from "@/lib/client/share";

const REFUSED = {
  empty: { title: "There's no result in this link.", next: "Copy the whole link, with everything after the # sign." },
  old: { title: "This browser can't open the link.", next: "Try it in a newer browser." },
  wrong: {
    title: "This link doesn't add up, so we don't show it.",
    next: "Part of it is missing, or something in it was changed. Ask for the link again, or check the rules yourself.",
  },
};

type Shown = { data: string } & ({ state: CheckState; recomputed: boolean } | { refused: keyof typeof REFUSED });

/** The result is in the address, after the "#". It is opened here, in the browser, and nowhere else. */
export function SharedResult() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let latest: string | null = null;
    async function read() {
      const data = window.location.hash.slice(1);
      // "Skip to content" changes this part of the address too. That isn't a new result.
      if (latest !== null && data === "content") return;
      latest = data;
      const opened = await openShared(data);
      if (latest !== data) return;
      const why = data === "" ? "empty" : typeof DecompressionStream === "undefined" ? "old" : "wrong";
      setShown(opened ? { data, state: stateOf(opened), recomputed: opened.recomputed } : { data, refused: why });
    }
    void read();
    window.addEventListener("hashchange", read);
    return () => {
      latest = "closed";
      window.removeEventListener("hashchange", read);
    };
  }, []);

  if (!shown) {
    return (
      <Message>
        <p role="status">Working the marks out again&hellip;</p>
      </Message>
    );
  }
  if ("refused" in shown) {
    const { title, next } = REFUSED[shown.refused];
    return (
      <Message>
        <h1 className="text-[2rem] leading-[1.08] font-extrabold sm:text-[3rem]">{title}</h1>
        <p className="mt-4 mb-6 max-w-[62ch]">{next}</p>
        <LinkButton href="/check?paste=1">Paste my own</LinkButton>
      </Message>
    );
  }
  return (
    <>
      <div className="mx-auto w-full max-w-[66rem] px-[clamp(0.75rem,4vw,3rem)] pt-6">
        <Notice title="Someone sent you this result.">
          {shown.recomputed
            ? "We worked the marks out again from the rules in the link. We didn't read the rules again."
            : "We looked up every quote in the rules in the link. An AI worked this result out from the worked example, and we didn't ask it again."}
        </Notice>
      </div>
      <CheckScreen key={shown.data} sample={null} initial={shown.state} />
    </>
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <main className="w-full flex-1 px-[clamp(0.75rem,4vw,3rem)] pt-6 pb-20 sm:pt-10">
      <div className="ga-card mx-auto w-full max-w-[60rem] px-4 py-6 sm:p-8 lg:px-12">{children}</div>
    </main>
  );
}

function stateOf({ text, policy, findings, search, fix }: Opened): CheckState {
  const [first] = findings;
  const state: CheckState = {
    ...emptyState(text), view: "run", source: "saved", policy, search, findings: rank(findings), currentId: first.id,
  };
  if (!fix) return state;
  const { choiceId, pays, ...fixed } = fix;
  const key = repairKey(first.id, choiceId);
  return {
    ...state,
    // Only one fix is in the link, so there are no longer two to compare.
    findings: state.findings.map((finding) =>
      finding.id === first.id
        ? { ...finding, choices: finding.choices.map((c) => (c.id === choiceId ? { ...c, wishes: undefined } : c)) }
        : finding,
    ),
    answers: { [first.id]: { choiceId } },
    repairs: { [key]: { kind: "fixed", summary: "The problem is gone. Checked again by code.", ...fixed } },
    counts: pays ? { [key]: pays } : {},
  };
}
