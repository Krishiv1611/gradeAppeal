import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MAX_POLICY_CHARS } from "@/lib/contract";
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

const TESTS: { file: string; name: string; what: string; rows: RowSpec[] }[] = [
  {
    file: "test-a.json",
    name: "Schools' own answers",
    what: "We found published policies that contain a worked example. We hid the example, worked it out from the rules that were left, and compared our answer with the printed one. Nobody on the team wrote those answers. Many of the policies are grade-point calculations, so this is not a survey of schools.",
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
    file: "test-b.json",
    name: "Hidden formulas",
    what: "We made grading formulas, planted a problem in some of them, and turned them into sentences with templates. The app saw only the sentences. The wording is tidier than a real syllabus, so expect real rules to be harder.",
    rows: [
      { label: "Policies tested", at: "summary.rules" },
      { label: "Problems planted", at: "summary.planted" },
      { label: "Planted problems found", at: "summary.found" },
      { label: "Planted problems missed", at: "summary.missed" },
      { label: "Problems reported that were not planted", at: "summary.wrong" },
      { label: "Clean policies", at: "summary.cleanRules" },
      { label: "Clean policies left alone", at: "summary.cleanLeftAlone" },
      { label: "Checks that failed", at: "summary.errors" },
      { label: "Full search could not run", at: "summary.couldNotRunFullSearch" },
    ],
  },
  {
    file: "test-c.json",
    name: "A second calculator",
    what: "We wrote the calculator twice, separately, and ran both on the same random policies. No AI is involved. If the two disagree, at least one has a bug, or the rules of the language are unclear.",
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
      { label: "Problems the search missed in small policies, where every student was tried", at: "everyStudentTried.missed" },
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
    body: "The language can only say simple things, such as add, take the smaller, or if absent then. AI has to point to the exact words behind each step. If those words are not in your text, code rejects them. This is done twice. If the two readings disagree, we do not show the result as fact.",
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
    body: "A teacher can copy the corrected rules. A student can copy a short, polite question for their teacher.",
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
  if (result.state === "not_run") return <p className="mt-3 font-bold">Not run yet</p>;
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
            Anything it misread. AI makes mistakes. Read the marked words and add up the sums before
            you change a rule.
          </li>
          <li>
            PDFs, photos, other languages, or text longer than{" "}
            {MAX_POLICY_CHARS.toLocaleString("en-GB")} characters.
          </li>
        </ul>
        <p>
          If it finds nothing, that does not mean your rules are fair. It means these checks found
          nothing.
        </p>
      </Section>

      <Section id="results" title="How we tested it">
        <p>
          These numbers are read from the result files in our public repository when this page is
          built. Nobody types them in.
        </p>
        {TESTS.map((test) => (
          <div key={test.file} className="pt-4">
            <h3 className="font-bold">{test.name}</h3>
            <p className="mt-1">{test.what}</p>
            <Result result={readResult(test.file, test.rows)} />
          </div>
        ))}
        <div className="pt-4">
          <Disclosure summary="Why not just ask ChatGPT?">
            <p>
              You can. A plain AI that is asked the right question can find and fix these problems
              too. In our earlier tests it tied with our method at finding them. Those test scripts
              are not in the repository, so take that as our word.
            </p>
            <p className="mt-3">
              What a chat answer doesn&apos;t show by itself is the bill: whose grade also changed, and
              by how much. We have not tested how well a chatbot could estimate it.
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
          There is no account and no database. We do not store or log your text. If you mark a result as intended, only your own browser remembers that. To check it, our
          server sends it to Anthropic, the company that makes the AI model, and{" "}
          <a className={link} href="https://privacy.claude.com/">
            its privacy rules
          </a>{" "}
          apply there. The search for invented students runs in your own browser. If you mark a
          result as intended, only that browser remembers it.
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
