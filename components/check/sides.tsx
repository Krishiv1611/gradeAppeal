import { CauseMark, HomeworkSheet, PolicyWords } from "@/components/ui";
import type { Finding, Side } from "@/lib/contract";
import { isSoft, spanIsReal, tagsFor } from "./model";
import { isMark, Result, splitResult } from "./result";

/** One row per result: whose it is, what they get, and the exact words that cause it. */
export function Sides({
  finding,
  text,
  isSample,
}: {
  finding: Finding;
  text: string;
  /** Someone else's rules, so "your scale" would be wrong. */
  isSample: boolean;
}) {
  // The sheet means "same work, different mark", so it only appears where that is the point.
  const sameWork = finding.type === "CONDUCT";
  const tags = tagsFor(finding.sides);
  return (
    <ol className="border-t border-line">
      {finding.sides.map((side, i) => {
        const tag = tags[i];
        const { main } = splitResult(side.result);
        const words = side.spans.filter((span) => spanIsReal(text, span));
        const scale = onTheScale(side, isSample ? "this school's" : "your");
        const tone = isSoft(finding) ? "muted" : "ink";
        return (
          <li key={`${side.label}${i}`} className="flex gap-4 border-b border-line py-5 sm:gap-6 sm:py-6">
            {sameWork ? (
              <>
                <div className="self-start sm:hidden">
                  <HomeworkSheet mark={isMark(main) ? main : undefined} tag={tag} size="sm" />
                </div>
                <div className="self-start max-sm:hidden">
                  <HomeworkSheet mark={isMark(main) ? main : undefined} tag={tag} size="md" />
                </div>
              </>
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <h2 className="leading-snug font-semibold sm:text-lg">
                    {!sameWork && tag ? <span className="ga-tag" data-tag={tag} /> : null}
                    {side.label}
                  </h2>
                  {scale ? <p className="text-sm text-muted">{scale}</p> : null}
                </div>
                <p className="flex-none text-right">
                  <span className="sm:hidden">
                    <Result value={side.result} tone={tone} />
                  </span>
                  <span className="max-sm:hidden">
                    <Result value={side.result} size="hero" tone={tone} />
                  </span>
                </p>
              </div>
              {words.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {words.map((span) => (
                    <li key={span.start}>
                      <PolicyWords>
                        <CauseMark tag={tag}>{span.quote}</CauseMark>
                      </PolicyWords>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Where a mark sits on the policy's own scale. Pass lines are about report
 * grades, not one piece of work, so this never says that anyone fails.
 */
export function onTheScale(side: Side, whose: string): string | null {
  if (side.letter) return `${side.letter} on ${whose} scale`;
  if (side.passes === undefined) return null;
  return `${side.passes ? "At or above" : "Below"} the pass line on ${whose} scale`;
}

export function AddItUp({ sides }: { sides: Side[] }) {
  return (
    <dl className="space-y-4">
      {sides
        .filter((side) => side.steps.length > 0)
        .map((side, i) => (
          <div key={`${side.label}${i}`}>
            <dt className="font-semibold">{side.label}</dt>
            {side.steps.map((step, n) => (
              <dd key={n} className="mt-1 tabular-nums">
                {step}
              </dd>
            ))}
          </div>
        ))}
    </dl>
  );
}
