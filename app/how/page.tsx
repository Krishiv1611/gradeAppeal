import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BACKUP_MODEL, modelId } from "@/lib/ai/models";
import { MAX_FINDINGS, MAX_POLICY_CHARS } from "@/lib/contract";
import { Disclosure, LinkButton, Notice } from "@/components/ui";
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

/** `caution` is shown right above the numbers, so nobody reads them without it. */
const TESTS: { file: string; name: string; what: string; caution?: string; rows: RowSpec[] }[] = [
  {
    file: "test-a.json",
    name: "Schools' own answers",
    what: "We found published policies that contain a worked example. We hid the example, worked it out from the rules that were left, and compared our answer with the printed one. Nobody on the team wrote those answers. Many of the policies are grade-point calculations, so this is not a survey of schools.",
    caution: "The AI model used is named under the numbers. The live site may use a different one.",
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
    file: "test-c.json",
    name: "A second calculator",
    what: "We wrote the calculator twice, separately, and ran both on the same random policies. Earlier runs found bugs on both sides. We fixed them before this one.",
    caution: "This tests the calculation, not whether the AI reads a policy correctly.",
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
];

const STEPS: { title: string; body: string }[] = [
  {
    title: "Your rules sit their own exam",
    body: "Many policies include a worked example. AI finds it, and code cuts it out of the text. A separate AI call answers the same situation using only the rules that are left. It never sees the printed answer. Code then compares the two.",
  },
  {
    title: "AI turns your sentences into a small typed language",
    body: "The language can only say simple things, such as add, take the smaller, or if absent then. AI has to point to the exact words behind each step. If those words are not in your text, word for word, code rejects them. Only line breaks and repeated spaces are ignored. This is done several times at once, until two readings give every student the same result. If no two agree, we do not show the result as fact.",
  },
  {
    title: "Code tries students who do not exist",
    body: "It looks for a student who behaves worse and gets more, or who improves one thing and gets less. It uses exact fractions, so no result comes from a rounding slip. Then it looks for the simplest student who shows the same problem.",
  },
  {
    title: "You say what you meant",
    body: "The app never decides that for you. If the result is what you intended, say so and the finding goes away.",
  },
  {
    title: "AI writes the fix, and a fresh AI re-reads it",
    body: "AI changes as few words as it can, usually in one sentence. A new AI call, which never saw the old words, reads the new rules from the start. Code checks that the problem is gone. If it is not, nothing is changed and the app tells you.",
  },
  {
    title: "You see who pays",
    body: "Every fix to a rule changes other people's grades. When the rules put one student above another, the app offers two fixes: lower the one who gets too much, or raise the one who gets too little. Your browser runs the same invented students through the old rules and the new ones, and shows how many gain, how many lose and by how much. Then you choose. The students are invented, including some edge cases. This is not a prediction about your class.",
  },
  {
    title: "You take the words with you",
    body: "A teacher can copy the corrected rules, and a change memo that lists what changed and who pays. If the result was intended, they can copy a note that tells students so. A student can copy a short, polite question for their teacher.",
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="text-2xl font-bold">
        {title}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Result({ result }: { result: TestResult }) {
  if (result.state === "not_run") return null;
  if (result.state === "unreadable") {
    return <p className="mt-3 font-bold">There is a results file, but this page could not read it.</p>;
  }
  const details = [result.ranAt, result.model].filter(Boolean).join(", ");
  return (
    <>
      <dl className="mt-3 border-t border-line">
        {result.rows.map((row, index) => (
          <div key={index} className="flex justify-between gap-6 border-b border-line py-2">
            <dt>{row.label}</dt>
            <dd className="font-bold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
      {result.partial ? <p className="mt-3 font-bold">Part of the test only. {result.partial}</p> : null}
      {details ? <p className="mt-2 text-sm text-muted">Run: {details}</p> : null}
    </>
  );
}

export default function HowItWorksPage() {
  const tests = TESTS.map((test) => ({ ...test, result: readResult(test.file, test.rows) }));
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-24 pt-10 text-lg leading-relaxed">
      <h1 className="text-3xl font-bold leading-tight sm:text-4xl">How it works</h1>
      <p className="mt-4">
        We test grading rules on students who don&apos;t exist, so real ones don&apos;t pay for the
        mistake. AI reads the rules. Code does the sums. You decide what the rules should say.
      </p>

      <Section id="steps" title="What happens to your rules">
        <ol className="list-decimal space-y-5 pl-6">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3 className="font-bold">{step.title}</h3>
              <p className="mt-1">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="limits" title="What it can't check">
        <Notice title="What this cannot verify">
          <ul className="list-disc space-y-2 pl-6">
            <li>The AI can misread a rule, so the exact words and sums are always shown.</li>
            <li>&ldquo;Nothing found&rdquo; does not mean a policy is fair.</li>
            <li>Rules that depend on a teacher&apos;s judgement are listed, not checked.</li>
          </ul>
        </Notice>
        <ul className="list-disc space-y-3 pl-6">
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
            Photos and scans, other languages, or more than{" "}
            {MAX_POLICY_CHARS.toLocaleString("en-GB")} characters.
          </li>
        </ul>
      </Section>

      <Section id="results" title="How we tested it">
        <p>
          These numbers are read from the result files in our public repository when this page is
          built. Nobody types them in.
        </p>
        {tests.filter((test) => test.result.state !== "not_run").map((test) => (
          <div key={test.file} className="pt-4">
            <h3 className="font-bold">{test.name}</h3>
            <p className="mt-1">{test.what}</p>
            {test.caution ? <p className="mt-3 font-bold">{test.caution}</p> : null}
            <Result result={test.result} />
          </div>
        ))}
        <div className="pt-4">
          <h3 className="font-bold">The live model: an unfinished trial</h3>
          <p className="mt-1">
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
        </div>
        <div className="pt-4">
          <Disclosure summary="Why not just ask a chatbot?">
            <p>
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
        <p>
          Three samples use the words of real, published grading rules: a US public high school
          handbook, a US college writing syllabus and a UK university policy. We chose them because
          they show a problem. A finding does not mean that a school is unfair. We wrote one more
          sample ourselves, to show what you see when nothing is found.
        </p>
        <p>
          We prepared the samples in advance, by hand and with code. They are not recorded AI runs.
          The two handbook fixes were prepared the same way.
        </p>
        <ul className="list-disc space-y-3 pl-6">
          <li>
            In the handbook, skipping class can beat coming to class. That holds under the conditions
            printed next to the marks.
          </li>
          <li>
            In the syllabus, the late-work rule and its own example give two results if you count
            every day. Counting only class days would give the example&apos;s answer, and that may be
            what was meant.
          </li>
          <li>
            In the university policy, two paragraphs describe the same penalty in different ways. Its
            own example follows the first one.
          </li>
        </ul>
        <p>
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
        <p>
          There is no account and no database. Your text goes to OpenRouter, a service that passes it
          to an AI model, and to the company hosting that model. Our server does not store it. The
          model this site is set to use is {modelId()}. If that one fails or is too slow,{" "}
          {BACKUP_MODEL} answers instead.
        </p>
        <p>
          The search for invented students runs in your own browser. If you mark a result as intended,
          only that browser remembers it.
        </p>
        <p>
          You don&apos;t need a key: live checks are on us, up to a limit. If you prefer, bring your own
          OpenRouter key. It is sent through our server with your checks and never saved. It is gone when
          you reload the page.
        </p>
        <p>
          Please don&apos;t paste names or student records. The app only needs the rules.
        </p>
      </Section>

      <div className="mt-14">
        <LinkButton href="/check" full>
          Paste my own
        </LinkButton>
      </div>
    </main>
  );
}
