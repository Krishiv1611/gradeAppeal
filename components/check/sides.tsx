import { CauseMark, HomeworkSheet, PolicyWords } from "@/components/ui";
import type { Finding, Side } from "@/lib/contract";
import { isSoft, spanIsReal, tagsFor } from "./model";
import { isMark, Result, splitResult } from "./result";

/** One row per result: whose it is, what they get, and the exact words that cause it. */
export function Sides({ finding, text }: { finding: Finding; text: string }) {
  // The sheet means "same work, different mark", so it only appears where that is the point.
  const sameWork = finding.type === "CONDUCT";
  const tags = tagsFor(finding.sides);
  return (
    <ol className="border-t border-line">
      {finding.sides.map((side, i) => {
        const tag = tags[i];
        const { main } = splitResult(side.result);
        const words = side.spans.filter((span) => spanIsReal(text, span));
        const scale = onTheScale(side);
        return (
          <li key={`${side.label}${i}`} className="flex gap-4 border-b border-line py-5 sm:gap-6 sm:py-6">
            {sameWork ? (
              <div className="self-start">
                <HomeworkSheet mark={isMark(main) ? main : undefined} tag={tag} size="sm" />
              </div>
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
                  <Result value={side.result} tone={isSoft(finding) ? "muted" : "ink"} />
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

/** "Grade C, a pass", when the policy has its own scale. */
export function onTheScale(side: Side): string | null {
  const verdict = side.passes === undefined ? null : side.passes ? "a pass" : "a fail";
  if (side.letter) return verdict ? `Grade ${side.letter}, ${verdict}` : `Grade ${side.letter}`;
  return verdict ? verdict.charAt(0).toUpperCase() + verdict.slice(1) : null;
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
