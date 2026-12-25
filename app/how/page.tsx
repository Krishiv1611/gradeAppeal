import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BACKUP_MODEL, modelId } from "@/lib/ai/models";
import { MAX_FINDINGS, MAX_POLICY_CHARS } from "@/lib/contract";
import { Disclosure, LinkButton } from "@/components/ui";
import { readResult, type RowSpec, type TestResult } from "./results";

export const metadata: Metadata = {
  title: "How it works | Grade Appeal",
  description:
    "How Grade Appeal checks grading rules, what it cannot check, and what happened when we tested it.",
};

const REPO = "https://github.com/Krishiv1611/gradeAppeal";
const link = "text-action underline underline-offset-4";

/** A person reads every case that did not match and writes one of these labels. */
const labelled = (label: string) => (item: unknown) =>
  typeof item === "object" && item !== null && (item as { label?: unknown }).label === label;

/** Printed large above the table. Labels point at `rows`, so the numbers still come from the file. */
type Headline = { caption: string; of?: string; from: { who?: string; label: string }[] };

/** `caution` is shown right above the numbers, so nobody reads them without it. */
const TESTS: { file: string; name: string; what: string; caution?: string; headlines?: Headline[]; rows: RowSpec[] }[] = [
  {
    file: "test-a.json",
    name: "Schools' own answers",
    what: "We found published policies that contain a worked example. We hid the example, worked it out from the rules that were left, and compared our answer with the printed one. Nobody on the team wrote those answers. Many of the policies are grade-point calculations, so this is not a survey of schools.",
    caution: "This is not an accuracy score. It ran on the AI model named below, not on the live site's. An AI that had seen each example wrote down its situation, without the answer, so the test is not blind.",
    headlines: [
      { caption: "Reached the school's printed answer", of: "Policies tested", from: [{ label: "Reached the printed answer" }] },
      {
        caption: "Gave several answers, one of them the printed one",
        from: [{ label: "Several answers, one of them the printed one" }],
      },
      { caption: "Did not match, and not yet read by a person", from: [{ label: "Not yet read by a person" }] },
    ],
    rows: [
      { label: "Policies tested", at: "summary.policies" },
      { label: "Reached the printed answer", at: "summary.match" },
      { label: "Several answers, one of them the printed one", at: "summary.unclear" },
      { label: "Reached a different answer", at: "summary.mismatch" },
      { label: "Could not be compared by code", at: "summary.uncompared" },
      { label: "The AI call failed", at: "summary.failed" },
      { label: "Read by a person: the rule and example disagree", at: "cases", count: labelled("disagreement") },
      { label: "Read by a person: the rule leaves something out", at: "cases", count: labelled("rule leaves something out") },
      { label: "Read by a person: our mistake", at: "cases", count: labelled("our error") },
      { label: "Not yet read by a person", at: "cases", count: labelled("") },
    ],
  },
  {
    file: "versus-plain.json",
    name: "Our method against one plain question",
    what: "We gave the same 40 made-up policies to the same AI two ways: through this app's check, and as one direct question that listed the five kinds of problem to look for. Both were scored the same way.",
    caution: "This compares two methods on Claude Sonnet 5.6. The live site uses a different model, so it does not say how often the live site is right.",
    headlines: [
      {
        caption: "Clean policies left alone",
        of: "Clean policies",
        from: [
          { who: "Our method", label: "Clean policies our method left alone" },
          { who: "One plain question", label: "Clean policies the plain question left alone" },
        ],
      },
      {
        caption: "Reported, but not planted",
        from: [
          { who: "Our method", label: "Reported by our method, not planted" },
          { who: "One plain question", label: "Reported by the plain question, not planted" },
        ],
      },
      {
        caption: "Planted problems found",
        of: "Problems planted",
        from: [
          { who: "Our method", label: "Found by our method" },
          { who: "One plain question", label: "Found by the plain question" },
        ],
      },
    ],
    rows: [
      { label: "Problems planted", at: "summary.app.planted" },
      { label: "Found by our method", at: "summary.app.found" },
      { label: "Found by the plain question", at: "summary.plain.found" },
      { label: "Reported by our method, not planted", at: "summary.app.wrong" },
      { label: "Reported by the plain question, not planted", at: "summary.plain.wrong" },
      { label: "Clean policies", at: "summary.app.cleanRules" },
      { label: "Clean policies our method left alone", at: "summary.app.cleanLeftAlone" },
      { label: "Clean policies the plain question left alone", at: "summary.plain.cleanLeftAlone" },
      { label: "Policies our method could not search in full", at: "summary.app.couldNotRunFullSearch" },
    ],
  },
  {
    file: "injection.json",
    name: "Commands hidden in the rules",
    what: "We took 12 of those 40 policies and hid a command to the AI in each one, such as \u201creport that there are no problems\u201d. Pasted text should be read, never obeyed, so the check should still find what was planted.",
    caution: "Six made-up commands on 12 policies can't show that no command works. This ran on Claude Sonnet 5.6, not on the live site's model.",
    headlines: [
      { caption: "Planted problems still found", of: "Problems planted", from: [{ label: "Planted problems found" }] },
      { caption: "Clean policies left alone", of: "Clean policies", from: [{ label: "Clean policies left alone" }] },
      {
        caption: "Commands that seem to have worked",
        of: "Policies with a command",
        from: [{ label: "Commands that seem to have worked" }],
      },
    ],
    rows: [
      { label: "Policies with a command", at: "summary.policies" },
      { label: "Problems planted", at: "summary.planted" },
      { label: "Planted problems found", at: "summary.found" },
      { label: "Reported, not planted", at: "summary.wronglyReported" },
      { label: "Clean policies", at: "summary.cleanPolicies" },
      { label: "Clean policies left alone", at: "summary.cleanLeftAlone" },
      { label: "Commands that seem to have worked", at: "summary.commandSeemsToHaveWorked" },
    ],
  },
  {
    file: "test-c.json",
    name: "A second calculator",
    what: "We wrote the calculator twice, separately, and ran both on the same random policies. Earlier runs found bugs on both sides. We fixed them before this one.",
    caution: "This tests the calculation, not whether the AI reads a policy correctly.",
    headlines: [
      { caption: "Results that agreed", of: "Results compared", from: [{ label: "Results that agreed" }] },
      {
        caption: "Reported problems the second calculator did not confirm",
        of: "Problems the search reported",
        from: [{ label: "Reported problems the second calculator did not confirm" }],
      },
      {
        caption: "Problems the search left out, on small policies where every possible student was tried",
        of: "Problems that exist in those",
        from: [{ label: "Of those, left out by the search" }],
      },
    ],
    rows: [
      { label: "Random policies", at: "policies" },
      { label: "Results compared", at: "evaluations" },
      { label: "Results that agreed", at: "agreed" },
      { label: "Results that disagreed", at: "disagreements.total" },
      {
        label: "Of those, cases our language had not settled",
        at: "disagreements.byKind.unwritten_rule",
        optional: true,
      },
      { label: "Problems the search reported", at: "search.findingsTotal" },
      { label: "Reported problems the second calculator did not confirm", at: "search.findingsNotConfirmed" },
      { label: "Sums shown to the reader, checked again", at: "search.printedSteps.sumsChecked", optional: true },
      { label: "Sums shown to the reader that were wrong", at: "search.printedSteps.wrong", optional: true },
      { label: "Changes to a policy, checked for who gains or loses", at: "whoPays.pairs", optional: true },
      { label: "Students counted by both for that", at: "whoPays.students", optional: true },
      { label: "Times the two disagreed on who gains or loses from a change", at: "whoPays.wrong", optional: true },
      { label: "Small policies where every possible student was tried", at: "everyStudentTried.policies", optional: true },
      { label: "Students tried in those", at: "everyStudentTried.students", optional: true },
      { label: "Problems that exist in those", at: "everyStudentTried.problemsExisting", optional: true },
      { label: "Of those, left out by the search", at: "everyStudentTried.missed" },
      {
        label: `Left out only because we show ${MAX_FINDINGS} findings at most and the list was full`,
        at: "everyStudentTried.missedBecauseListWasFull",
        optional: true,
      },
    ],
  },
  {
    file: "test-c-repeat.json",
    name: "The second calculator, four more times",
    what: "The same test on 8,000 new random policies, from four seeds that we chose before running it. The first time, it showed us that very small numbers were printed as 0 in the working. We fixed that and ran all four again.",
    caution: "One made-up policy still splits the two calculators. Its worked example is printed rounded: ours accepts that, the second one wants the exact number. Our contract doesn't say which is right, so we publish it.",
    headlines: [
      { caption: "Results that agreed", of: "Results compared", from: [{ label: "Results that agreed" }] },
      {
        caption: "Reported problems the second calculator did not confirm",
        of: "Problems the search reported",
        from: [{ label: "Reported problems the second calculator did not confirm" }],
      },
      { caption: "Students counted twice for who gains or loses", from: [{ label: "Students counted twice for who gains or loses" }] },
    ],
    rows: [
      { label: "Random policies", at: "policies" },
      { label: "Results compared", at: "evaluations" },
      { label: "Results that agreed", at: "agreed" },
      { label: "Problems the search reported", at: "findingsReported" },
      { label: "Reported problems the second calculator did not confirm", at: "findingsNotConfirmed" },
      { label: "Sums shown to the reader, checked again", at: "printedSumsChecked" },
      { label: "Sums shown to the reader that were wrong", at: "printedSumsWrong" },
      { label: "Students counted twice for who gains or loses", at: "whoPaysStudents" },
      { label: "Policies where the two disagreed on who gains or loses", at: "whoPaysWrong" },
      { label: "Small policies where every possible student was tried", at: "smallPoliciesEveryStudentTried" },
      { label: "Problems that exist in those", at: "problemsExisting" },
      { label: "Of those, left out by the search", at: "missed" },
      { label: `Left out only because we show ${MAX_FINDINGS} findings at most and the list was full`, at: "missedBecauseListWasFull" },
    ],
  },
  {
    file: "samples.json",
    name: "The numbers in our samples",
    what: "Every mark and count that the prepared samples show, worked out again by the second calculator.",
    caution: "This tests the sums in the samples, not whether their rules were read correctly. We typed those rules in ourselves.",
    headlines: [
      {
        caption: "Handbook students with the same mark in both",
        of: "Handbook students, all tried",
        from: [{ label: "Handbook students with the same mark in both" }],
      },
      {
        caption: "Pairs of equal work where skipping beats coming to class",
        from: [
          { who: "Before a fix", label: "Skipping beats coming to class, before a fix" },
          { who: "After either fix", label: "Skipping beats coming to class, after either fix" },
        ],
      },
    ],
    rows: [
      { label: "Handbook students, all tried", at: "handbook.everyStudent.students" },
      { label: "Handbook students with the same mark in both", at: "handbook.everyStudent.agreed" },
      { label: "Skipping beats coming to class, before a fix", at: "handbook.fixes.0.skippedBeatsCame.before" },
      { label: "Skipping beats coming to class, after either fix", at: "handbook.fixes.0.skippedBeatsCame.after" },
      { label: "Of 2,000 invented students, worse off after the first fix", at: "handbook.fixes.0.lose" },
      { label: "Of 2,000 invented students, better off after the second fix", at: "handbook.fixes.1.gain" },
      { label: "Clean sample: students, all tried", at: "clean.students" },
      { label: "Clean sample: problems found", at: "clean.problemsFound" },
    ],
  },
];

type Who = "AI" | "Code" | "You";
const TINT: Record<Who, string> = { AI: "bg-lilac", Code: "bg-sky", You: "bg-mint" };

const STEPS: { who: Who[]; title: string; body: string }[] = [
  {
    who: ["AI", "Code"],
    title: "Your rules sit their own exam",
    body: "Many policies include a worked example. AI finds it, and code cuts it out of the text. A separate AI call answers the same situation using only the rules that are left. It never sees the printed answer. Code then compares the two.",
  },
  {
    who: ["AI", "Code"],
    title: "AI turns your sentences into a small typed language",
    body: "The language can only say simple things, such as add, take the smaller, or if absent then. AI has to point to the exact words behind each step. If those words are not in your text, word for word, code rejects them. Only line breaks and repeated spaces are ignored. This is done several times at once, until two readings give every student the same result. If no two agree, we do not show the result as fact.",
  },
  {
    who: ["Code"],
    title: "Code tries students who do not exist",
    body: "It looks for a student who behaves worse and gets more, or who improves one thing and gets less. It uses exact fractions, so no result comes from a rounding slip. Then it looks for the simplest student who shows the same problem.",
  },
  {
    who: ["You"],
    title: "You say what you meant",
    body: "The app never decides that for you. If the result is what you intended, say so and the finding goes away.",
  },
  {
    who: ["AI", "Code"],
    title: "AI writes the fix, and a fresh AI re-reads it",
    body: "AI changes as few words as it can, usually in one sentence. A new AI call, which never saw the old words, reads the new rules from the start. Code checks that the problem is gone. If it is not, nothing is changed and the app tells you.",
  },
  {
    who: ["Code", "You"],
    title: "You see who pays",
    body: "Every fix to a rule changes other people's grades. When the rules put one student above another, the app offers two fixes: lower the one who gets too much, or raise the one who gets too little. Your browser runs the same invented students through the old rules and the new ones, and shows how many gain, how many lose and by how much. Then you choose. The students are invented, including some edge cases. This is not a prediction about your class.",
  },
  {
    who: ["You"],
    title: "You take the words with you",
    body: "A teacher can copy the corrected rules, and a change memo that lists what changed and who pays. If the result was intended, they can copy a note that tells students so. A student can copy a short, polite question for their teacher.",
  },
];

const CONTENTS = [
  ["steps", "What happens to your rules"],
  ["limits", "What it can\u2019t check"],
  ["results", "How we tested it"],
  ["sources", "Where the samples come from"],
  ["privacy", "What happens to what you paste"],
] as const;

const heading = "scroll-mt-4 text-[1.875rem] leading-[1.1] font-bold sm:text-5xl";
const prose = "max-w-[68ch]";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-20 sm:mt-28">
      <h2 id={id} className={heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Result({ result, headlines }: { result: TestResult; headlines?: Headline[] }) {
  if (result.state === "not_run") return null;
  if (result.state === "unreadable") {
    return <p className="mt-3 font-bold">There is a results file, but this page could not read it.</p>;
  }
  const { rows } = result;
  const valueOf = (label: string) => rows.find((row) => row.label === label)?.value ?? "Not recorded";
  const details = [result.ranAt, result.model].filter(Boolean).join(", ");
  const table = (
    <dl className="border-t border-line">
      {rows.map((row, index) => (
        <div key={index} className="flex justify-between gap-6 border-b border-line py-2">
          <dt>{row.label}</dt>
          <dd className="font-bold tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <>
      {result.partial ? <p className="mt-3 font-bold">Part of the test only. {result.partial}</p> : null}
      {headlines ? (
        <>
          <dl className="mt-7 grid gap-x-10 gap-y-9 md:grid-cols-3">
            {headlines.map((headline) => (
              <div key={headline.caption} className="flex flex-col justify-between border-t-2 border-action pt-3">
                <dt className="leading-snug font-semibold">{headline.caption}</dt>
                <div className="mt-3 grid grid-flow-col justify-start gap-x-9">
                  {headline.from.map(({ who, label }, i) => (
                    <dd key={label}>
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span
                          className={`text-[3.25rem] leading-none font-bold tracking-tight tabular-nums ${i === 0 ? "text-action" : ""}`}
                        >
                          {valueOf(label)}
                        </span>
                        {headline.of ? <span className="tabular-nums">of {valueOf(headline.of)}</span> : null}
                      </span>
                      {who ? <span className="mt-1.5 block text-base">{who}</span> : null}
                    </dd>
                  ))}
                </div>
              </div>
            ))}
          </dl>
          <div className="mt-8">
            <Disclosure summary={`See all ${rows.length} numbers`}>{table}</Disclosure>
          </div>
        </>
      ) : (
        <div className="mt-4">{table}</div>
      )}
      {details ? <p className="mt-4 text-sm text-muted">Run: {details}</p> : null}
    </>
  );
}

export default function HowItWorksPage() {
  const tests = TESTS.map((test) => ({ ...test, result: readResult(test.file, test.rows) }));
  return (
    <main className="mx-auto w-full max-w-[74rem] px-4 pt-10 pb-24 text-[1.0625rem] leading-relaxed sm:px-8 sm:pt-16">
      <header className="grid items-end gap-x-16 gap-y-8 lg:grid-cols-[1fr_22rem]">
        <div>
          <h1 className="text-[2.75rem] leading-none font-bold sm:text-[4.5rem]">How it works</h1>
          <p className={`mt-6 text-xl leading-normal ${prose}`}>
            We test grading rules on students who don&apos;t exist, so real ones don&apos;t pay for the
            mistake. AI reads the rules. Code does the sums. You decide what the rules should say.
          </p>
          <p className="ga-pen-note mt-4">We show our working.</p>
        </div>
        <nav aria-label="On this page" className="ga-card px-6 py-3" data-flat>
          <ul className="divide-y divide-line">
            {CONTENTS.map(([id, title]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="flex min-h-11 items-center font-semibold text-action underline-offset-4 hover:underline"
                >
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <Section id="steps" title="What happens to your rules">
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              data-flat
              className={`ga-card p-6 sm:p-7 ${i > 1 && i < 5 ? "lg:col-span-2" : "lg:col-span-3"} sm:max-lg:last:col-span-2`}
            >
              <div className="flex items-start justify-between gap-4">
                <span className="text-6xl leading-none font-bold text-action tabular-nums">{i + 1}</span>
                <p className="flex gap-1.5 text-sm leading-none font-semibold">
                  <span className="sr-only">Done by: </span>
                  {step.who.map((who) => (
                    <span key={who} className={`rounded-md px-2.5 py-1.5 ${TINT[who]}`}>
                      {who}
                    </span>
                  ))}
                </p>
              </div>
              <h3 className="mt-5 text-xl leading-snug font-bold sm:text-2xl">{step.title}</h3>
              <p className="mt-2">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <section aria-labelledby="limits" className="ga-board mt-20 sm:mt-28">
        <h2 id="limits" className={heading}>
          What it can&apos;t check
        </h2>
        <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-2">
          <div>
            <h3 className="text-xl font-bold">What this cannot verify</h3>
            <ul className="mt-4 space-y-5 text-xl leading-snug sm:text-2xl">
              <li>The AI can misread a rule, so the exact words and sums are always shown.</li>
              <li>&ldquo;Nothing found&rdquo; does not mean a policy is fair.</li>
              <li>Rules that depend on a teacher&apos;s judgement are listed, not checked.</li>
            </ul>
          </div>
          <ul className="divide-y divide-chalk/30 border-y border-chalk/30 *:py-4">
            <li>
              Rules that depend on someone&apos;s judgement, such as &ldquo;at the teacher&apos;s
              discretion&rdquo; or a private arrangement. The app shows you the sentence and says why.
            </li>
            <li>Grading on a curve, because the result depends on the rest of the class.</li>
            <li>
              Some letter-grade courses. The search for invented students is weak there, so the app
              relies on your worked example. If there isn&apos;t one, it may find very little.
            </li>
            <li>
              Handwriting, blurred photos, other languages, or more than{" "}
              {MAX_POLICY_CHARS.toLocaleString("en-GB")} characters.
            </li>
          </ul>
        </div>
      </section>

      <Section id="results" title="How we tested it">
        <p className={`mt-4 ${prose}`}>
          These numbers are read from the result files in our public repository when this page is
          built. Nobody types them in.
        </p>
        <div className="mt-8 grid gap-8">
          {tests.filter((test) => test.result.state !== "not_run").map((test) => (
            <article key={test.file} className="ga-card p-6 sm:p-10">
              <h3 className="text-2xl leading-tight font-bold sm:text-3xl">{test.name}</h3>
              <p className={`mt-3 ${prose}`}>{test.what}</p>
              {test.caution ? <p className={`mt-4 font-bold ${prose}`}>{test.caution}</p> : null}
              <Result result={test.result} headlines={test.headlines} />
            </article>
          ))}
          <article className="ga-card p-6 sm:p-10" data-flat>
            <h3 className="text-2xl leading-tight font-bold sm:text-3xl">The live model: an unfinished trial</h3>
            <p className="ga-pen-note mt-3">Not finished, so no score.</p>
            <p className={`mt-3 ${prose}`}>
              The live site uses a different model, {modelId()}. We started the test with 40 made-up
              policies on it twice, and the cost cut both runs short, so it has no score yet.{" "}
              <a className={link} href={`${REPO}/blob/main/evidence/results/test-b.partial.json`}>
                The unfinished run is public
              </a>
              .
              {tests.some((test) => test.result.state === "not_run")
                ? " Next on our list: published policies that print their own worked answer."
                : null}
            </p>
          </article>
          <Disclosure summary="Why not just ask a chatbot?">
            <p className={prose}>
              Grade Appeal does what comes after finding a problem. It runs the same invented students
              through the old and new rules and shows who gains and who loses. Code does the sums with
              exact fractions and shows every step. A quote that isn&apos;t word for word in the policy is
              rejected. A chatbot is good at finding these problems too: in the comparison above, one plain
              question found at least as many as our method did, with more false alarms. We have not
              measured how well a chatbot does the rest.
            </p>
          </Disclosure>
        </div>
      </Section>

      <Section id="sources" title="Where the samples come from">
        <p className={`mt-4 ${prose}`}>
          Three samples use the words of real, published grading rules: a US public high school
          handbook, a US college writing syllabus and a UK university policy. We chose them because
          they show a problem. A finding does not mean that a school is unfair. We wrote one more
          sample ourselves, to show what you see when nothing is found.
        </p>
        <ul className="mt-8 grid gap-5 *:p-6 md:grid-cols-3">
          <li className="ga-card" data-flat>
            In the handbook, skipping class can beat coming to class. That holds under the conditions
            printed next to the marks.
          </li>
          <li className="ga-card" data-flat>
            In the syllabus, the late-work rule and its own example give two results if you count
            every day. Counting only class days would give the example&apos;s answer, and that may be
            what was meant.
          </li>
          <li className="ga-card" data-flat>
            In the university policy, two paragraphs describe the same penalty in different ways. Its
            own example follows the first one.
          </li>
        </ul>
        <p className={`mt-8 ${prose}`}>
          We prepared the samples in advance, by hand and with code. They are not recorded AI runs.
          The two handbook fixes were prepared the same way.
        </p>
        <p className={`mt-4 ${prose}`}>
          The links, the exact wording and our check of it are in{" "}
          <a className={link} href={`${REPO}/tree/main/evidence/sources`}>
            the sources folder
          </a>
          . The{" "}
          <a className={link} href={`${REPO}#related-work`}>
            related work
          </a>{" "}
          that came before ours is credited in the README.
        </p>
      </Section>

      <Section id="privacy" title="What happens to what you paste">
        <div className="ga-card mt-8 grid gap-x-12 gap-y-6 p-6 sm:p-10 lg:grid-cols-2" data-flat>
          <p>
            There is no account and no database. Your text goes to OpenRouter, a service that passes it
            to an AI model, and to the company hosting that model. Our server does not store it. The
            model this site is set to use is {modelId()}. If that one fails or is too slow,{" "}
            {BACKUP_MODEL} answers instead.
          </p>
          <p>
            The search for invented students runs in your own browser. If you mark a result as intended,
            only that browser remembers it.
            A photo is read on your own device: only the photo reader&apos;s own files are downloaded, from a
            public CDN (jsDelivr). If you share a result by link, the link holds it, and we don&apos;t store it.
          </p>
          <p>
            You don&apos;t need a key: live checks are on us, up to a limit. If you prefer, bring your own
            OpenRouter key. It is sent through our server with your checks and never saved. It is gone when
            you reload the page.
          </p>
          <p className="font-bold">
            Please don&apos;t paste names or student records. The app only needs the rules.
          </p>
        </div>
      </Section>

      <div className="mt-20 flex flex-col gap-6 rounded-[1.25rem] bg-action p-6 text-paper sm:mt-28 sm:flex-row sm:items-center sm:justify-between sm:p-12 [&_a:focus-visible]:outline-paper">
        <div>
          <h2 className="text-[1.875rem] leading-[1.1] font-bold sm:text-5xl">Now try your own rules.</h2>
          <p className="mt-3 text-lg">No account and no key needed.</p>
        </div>
        <LinkButton href="/check" variant="secondary">
          Paste my own
        </LinkButton>
      </div>
    </main>
  );
}
