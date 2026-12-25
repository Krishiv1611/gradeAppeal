import type { Metadata } from "next";
import { loadPlayground } from "@/components/play/data";
import { Playground } from "@/components/play/playground";
import { LinkButton, Notice } from "@/components/ui";

export const metadata: Metadata = {
  title: "Can you fix the rules? | Grade Appeal",
  description:
    "Change the numbers in a real school's late-work rules and watch every invented student get marked again. No AI, and nothing to sign up for.",
};

export default function PlayPage() {
  const policy = loadPlayground();
  return (
    <main className="mx-auto w-full max-w-[72rem] px-4 pt-8 pb-20 sm:px-8 sm:pt-12">
      <h1 className="text-4xl leading-[1.05] font-extrabold sm:text-6xl">Can you fix the rules?</h1>
      <p className="mt-3 mb-7 max-w-[60ch] text-lg">
        Under a real school&rsquo;s late-work rules, skipping class can beat coming to class. Move the numbers until it
        never does. Then see who pays for your fix.
      </p>
      {policy ? (
        <Playground policy={policy} />
      ) : (
        <Notice title="The saved handbook example could not be opened.">You can still check your own rules.</Notice>
      )}
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <LinkButton href="/check?paste=1">Paste my own</LinkButton>
        <LinkButton href="/how" variant="secondary">
          How it works
        </LinkButton>
      </div>
    </main>
  );
}
