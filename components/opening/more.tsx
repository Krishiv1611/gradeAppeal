import type { ReactNode } from "react";
import Link from "next/link";
import { CauseMark, Grade, LinkButton, PolicyWords } from "@/components/ui";
import type { Invented, RealRule } from "./data";
import { InventedLine } from "./invented";
import styles from "./more.module.css";

/** One number from a results file, and what it means. */
export type Proof = { value: string; label: string };

const REASONS = [
  ["Your exact words, or nothing", "If the AI quotes words that aren’t in your text, code rejects them."],
  ["Two readings must agree", "If no two do, we show the result as a question, not as fact."],
  ["Code does the sums", "Code works out every invented student’s mark with exact fractions, and shows every step."],
  ["It can still miss things", "“Nothing found” doesn’t mean that a policy is fair. You decide what was meant."],
];

const STEPS = [
  ["Paste your rules", "Or open a photo, PDF or Word file. AI turns the sentences into steps that code can run."],
  ["Meet your students", "Code invents students and marks them by your rules. It looks for the one who does worse and gets more."],
  ["See who pays", "Two fixes, tried on the same 2,000 invented students. You see who gains and who loses. You choose."],
  ["Take the new words", "A fresh AI reads the corrected rules from the start. Code checks that the gap is closed."],
];

const TAKEAWAYS: [title: string, text: string, icon: string][] = [
  ["The words at fault", "Each problem comes with the exact words that cause it.", "M4 21h16M6 16.5V13L15.5 3.5l4 4L10 17H6.5"],
  ["The corrected rules", "Only the changed words are marked, so you can check them quickly.", "M4 5h16M4 10h16M4 15h7M14 17l3 3 5-6"],
  ["A change memo", "What changed, and who gains or loses by it.", "M6 3h8l5 5v13H6zM9.5 12h6M9.5 16h6"],
  ["A report to print", "Save it as a PDF for the next meeting.", "M7 8V3h10v5M7 17H4V8h16v9h-3M8 13h8v8H8z"],
  ["A note for students", "When the result is what you meant, tell them in advance.", "M4 5h16v11H10l-5 4v-4H4z"],
  ["A question for your teacher", "Short and polite, for the student who found the gap.", "M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.5v.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20"],
  ["A link to the result", "Send it to a colleague. The link holds everything, and we store nothing.", "M10 14a4 4 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"],
  ["The rules as code", "See how each sentence was read. If one was misread, it shows.", "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"],
];

/** Below the opening: more real rules, how it works, and why a result can be believed. */
export function More({
  rules,
  invented,
  proof,
  playground,
}: {
  rules: RealRule[] | null;
  invented: Invented[];
  proof: Proof[];
  /** The rules a visitor can change. Left out if its data is missing. */
  playground?: ReactNode;
}) {
  return (
    <>
      {invented.length > 0 ? (
        <section aria-labelledby="invented" className={styles.section}>
          <h2 id="invented" className={styles.title}>
            Meet the students <span className="ga-underline">who don&rsquo;t exist.</span>
          </h2>
          <p className={styles.lead}>
            We test rules on them, so real ones don&rsquo;t pay for the mistake. Here, code marks them by the same
            handbook, under the same assumptions.
          </p>
          <InventedLine students={invented} />
        </section>
      ) : null}

      {playground ? (
        <section aria-labelledby="play" className={styles.section}>
          <p className="ga-pen-note">Your turn.</p>
          <h2 id="play" className={styles.title}>
            Can you fix the rules?
          </h2>
          <p className={styles.lead}>
            Move the school&rsquo;s numbers until skipping class never beats coming to class. Then see who pays for
            your fix.
          </p>
          <div className="mt-7">{playground}</div>
        </section>
      ) : null}

      {rules ? (
        <section aria-labelledby="more-rules" className={styles.section}>
          <h2 id="more-rules" className={styles.title}>
            Two more real rules. <span className="ga-underline">Two results each.</span>
          </h2>
          <p className={styles.lead}>Published wording, worked out in advance. These are not live AI runs.</p>
          <div className={styles.rules}>
            {rules.map((rule) => (
              <article key={rule.id} className={`ga-card ${styles.rule}`}>
                <h3 className="text-xl leading-snug font-bold sm:text-2xl">{rule.title}</h3>
                <p className="mt-1">{rule.situation}</p>
                <ul className={styles.versus}>
                  {rule.sides.map((side) => (
                    <li key={side.label}>
                      <p>
                        <span className={styles.side}>{side.label}</span>{" "}
                        <span className={styles.big}>
                          <Grade value={side.result} size="hero" />
                        </span>
                      </p>
                      <p>
                        <PolicyWords>
                          <CauseMark>{side.quote}</CauseMark>
                        </PolicyWords>
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto text-sm text-muted">{rule.caveat}</p>
                <Link
                  href={`/check?sample=${rule.id}`}
                  prefetch
                  className="mt-2 inline-flex min-h-11 items-center self-start font-semibold text-action underline underline-offset-4"
                >
                  Open this rule
                </Link>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="steps" className={styles.section}>
        <h2 id="steps" className={styles.title}>
          How it works, in four steps.
        </h2>
        <ol className={styles.books}>
          {STEPS.map(([title, text], i) => (
            <li key={title} className={styles.book}>
              <div className={styles.bookLabel}>
                <span className={styles.number} aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{title}</h3>
              </div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="reasons" className={`ga-board ${styles.section} ${styles.board}`}>
        <div>
          <p className="ga-pen-note">Show your working.</p>
          <h2 id="reasons" className={styles.title}>
            We don&rsquo;t take the AI&rsquo;s <span className="ga-underline">word for it.</span>
          </h2>
        </div>
        <ul className={styles.reasons}>
          {REASONS.map(([lead, rest], i) => (
            <li key={lead}>
              <svg viewBox="0 0 28 28" aria-hidden="true">
                {/* The last one is a warning, not a tick. */}
                <path d={i < REASONS.length - 1 ? "M4 15l7 7L25 5" : "M14 4v13M14 23.5v.01"} />
              </svg>
              <div>
                <h3>{lead}</h3>
                <p className="mt-1">{rest}</p>
              </div>
            </li>
          ))}
        </ul>
        {proof.length > 0 ? (
          <>
            <dl className={styles.numbers}>
              {proof.map(({ value, label }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.numbersNote}>
              The AI tests ran on Claude Sonnet 5.6. The live site uses a different model.{" "}
              <Link href="/how#results" className="font-semibold underline underline-offset-4">
                See every test, misses included
              </Link>
            </p>
          </>
        ) : null}
      </section>

      <section aria-labelledby="takeaways" className={styles.section}>
        <p className="ga-pen-note">Yours to keep.</p>
        <h2 id="takeaways" className={styles.title}>
          What you walk away with.
        </h2>
        <ul className={styles.takeaways}>
          {TAKEAWAYS.map(([title, text, icon]) => (
            <li key={title}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              <div>
                <h3>{title}</h3>
                <p className="mt-1">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="last" className={`${styles.section} ${styles.last}`}>
        <h2 id="last" className={styles.title}>
          Test your rules before <span className="ga-underline">a student does.</span>
        </h2>
        <LinkButton href="/check?paste=1" variant="secondary">
          Check my own rules
        </LinkButton>
        <p>
          No account and no key needed.{" "}
          <Link href="/how" className="font-semibold underline underline-offset-4">
            See how we tested it
          </Link>{" "}
          or{" "}
          <a href="https://youtu.be/Mi28xLnIn9g" className="font-semibold underline underline-offset-4">
            watch the video
          </a>
        </p>
      </section>
    </>
  );
}
