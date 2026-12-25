import Link from "next/link";
import { CauseMark, Grade, LinkButton, PolicyWords } from "@/components/ui";
import type { RealRule } from "./data";

/** Below the opening: the same thing in two more real rules, then why a result can be believed. */
export function More({
  rules,
  matched,
}: {
  rules: RealRule[] | null;
  /** "160,620 of 160,620", from the results file. Null if there is no finished run. */
  matched: string | null;
}) {
  const reasons = [
    ["Your exact words, or nothing", "If the AI quotes words that aren’t in your text, code rejects them."],
    ["Two readings must agree", "If no two do, we show the result as a question, not as fact."],
    [
      "Code does the sums",
      matched
        ? `We wrote the calculator twice, separately. The two gave the same answer for ${matched} results. That tests our sums, not the AI’s reading.`
        : "The AI never adds up a mark. Code does, with exact fractions.",
    ],
    ["It can still miss things", "“Nothing found” doesn’t mean that a policy is fair. You decide what was meant."],
  ];
  return (
    <>
      {rules ? (
        <section aria-labelledby="more-rules" className="mt-16 sm:mt-24">
          <h2 id="more-rules" className="text-2xl leading-tight font-bold sm:text-4xl">
            Two more real rules. Two results each.
          </h2>
          <p className="mt-2 max-w-[62ch]">
            Published wording, worked out in advance. These are not live AI runs.
          </p>
          <div className="mt-6 border-b-[1.5px] border-ink">
            {rules.map((rule) => (
              <article key={rule.id} className="border-t-[1.5px] border-ink py-6">
                <h3 className="text-lg leading-snug font-semibold sm:text-2xl">{rule.title}</h3>
                <p className="mt-1">{rule.situation}</p>
                <ul className="mt-5 grid gap-6 sm:grid-cols-2 sm:gap-10">
                  {rule.sides.map((side) => (
                    <li key={side.label}>
                      <p>
                        <span className="block font-semibold">{side.label}</span>{" "}
                        <Grade value={side.result} size="side" />
                      </p>
                      <p className="mt-1">
                        <PolicyWords>
                          <CauseMark>{side.quote}</CauseMark>
                        </PolicyWords>
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 max-w-[70ch] text-sm text-muted">{rule.caveat}</p>
                <Link
                  href={`/check?sample=${rule.id}`}
                  className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
                >
                  Open this rule
                </Link>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="reasons" className="mt-16 sm:mt-24">
        <h2 id="reasons" className="text-2xl leading-tight font-bold sm:text-4xl">
          We don&rsquo;t take the AI&rsquo;s word for it.
        </h2>
        <ul className="mt-6 grid gap-x-10 sm:grid-cols-2">
          {reasons.map(([lead, rest]) => (
            <li key={lead} className="border-t-[1.5px] border-ink pt-3 pb-7">
              <h3 className="text-lg font-semibold">{lead}</h3>
              <p className="mt-1 max-w-[50ch]">{rest}</p>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <LinkButton href="/check?paste=1">Check my own rules</LinkButton>
          <p>
            No account and no key needed.{" "}
            <Link href="/how" className="text-action underline underline-offset-4">
              See how we tested it
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
