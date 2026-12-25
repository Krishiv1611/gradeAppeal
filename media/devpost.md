# Devpost text

Paste each section into the matching field. Replace every `[PLACEHOLDER: ...]` first. Take numbers only from `evidence/results/`.

- **Tagline:** We test grading rules on students who don't exist, so real ones don't pay for the mistake.
- **Live link:** https://grade-appeal.vercel.app
- **Video:** [PLACEHOLDER: video link]
- **Built with:** Next.js, React, TypeScript, Tailwind CSS, Zod, OpenRouter, Vercel

---

## Project title and overview

**Grade Appeal**

Two students hand in the same perfect homework, two days late. Under a real US public high school handbook, the one who came to class gets at most 50, an F on that school's scale. The one who skipped without an excuse gets 70, a C. Grade Appeal finds results like that, shows the words that cause them, and shows who pays for each way of fixing it.

This assumes that the work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. The letters are for this homework, not for a course. The handbook lets teachers publish their own late-work policy, so a real class may differ.

One more day makes it sharper. From the third day, the work of the student who came to class is not accepted at all. The one who skipped still gets 70.

Probably nobody meant this. With Grade Appeal, a teacher can paste their rules and find out before a student does. There is no login. No student data is needed.

## Problem and solution

**The problem.** Grading rules are written in sentences, often one at a time. Each sentence looks fine alone. Together they can do something nobody chose. Usually the person who finds out is a student who has just been graded by them.

Reading more carefully does not help much. To see the problem, you have to imagine the right student and work out the mark under every rule at once.

**Our solution.** We test the rules, not the students.

1. **The rules sit their own exam.** Many policies include a worked example. We cover the example, answer it from the rules that are left, and compare. If the answers differ, the rule and its example give two results.
2. **We try students who do not exist.** Code searches for a student who behaves worse and gets more, or who improves one thing and gets less.
3. **The teacher decides.** The app asks one plain question, such as "Should skipping ever beat attending?" If the answer is "Yes, that's intended", the finding goes away.
4. **The app shows who pays.** Every fix to a rule changes other people's grades. The app offers two fixes: lower the student who skipped, or raise the student who came. It runs the same 2,000 invented students through the old and the new rules, in the browser, and shows who gains and who loses under each. The teacher chooses. *Invented students, including some edge cases. Not a prediction about your class.*
5. **Each fix is read again.** If a rewrite does not pass our re-check, the app says so and changes nothing.

A teacher leaves with corrected rules to copy, and a change memo that lists what changed and who pays. If the result was intended, they can copy a note that tells students so. A student can copy a short, polite question for their teacher.

Every finding shows the exact words and the sums, so anyone can add it up by hand.

## AI implementation

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them.

The app calls DeepSeek V4.1 Flash through OpenRouter, for reading and writing. GPT-6 Luna is the backup if that fails or is too slow. Code does the arithmetic and the comparing.

- **Finding examples.** AI copies the policy's worked example and its printed answer. Code confirms that those words are in the text, word for word. Only line breaks and repeated spaces are ignored.
- **Answering with the example hidden.** A separate call gets the rules without the example. It never sees the printed answer.
- **Turning prose into a small typed language.** AI returns a flat list of typed steps that must fit a strict schema. Code builds the rules from it. This is done up to three times, until two versions give every student the same result. If no two agree, the finding is not shown as fact.
- **Searching.** This part is code, not AI. It uses exact fractions and looks for the simplest student who shows the problem.
- **Rewriting and re-reading.** AI writes each fix, changing as few words as it can. A fresh call, which never sees the old text, reads the new rules. Then code checks that the problem is gone.
- **Counting who pays.** This part is code, not AI. It compares the old and the new marks for the same invented students.

The AI has no tools. Pasted text is treated as data, never as instructions.

**Why not just ask a chatbot?** You can ask a chatbot. In our earlier scripts, which are not in this repository, a plain AI that was asked the right question tied with our method at finding these problems. Grade Appeal adds what comes next. It runs the same invented students through the old and new rules and shows who gains and who loses. Code does the sums with exact fractions and shows every step. A quote that isn't word for word in the policy is rejected. We have not measured how well a chatbot does these three things.

**What we measured**

- **The calculation.** Two calculators, written separately, gave the same answer for all 160,620 results on 2,000 random policies. This tests the calculation, not whether the AI reads a policy correctly. It is the final run: earlier runs found bugs on both sides, and we fixed them first. In the small policies, where the second calculator tried every student, the search left 3 problems out. In all 3 the list was already full, because we show three findings at most.
- **Schools' own answers.** We collected 20 published policies that contain a worked example, hid the example, and worked it out from the rules. We reached the school's printed answer in [PLACEHOLDER: test A, X] of [PLACEHOLDER: test A, Y]. Of the mismatches, [PLACEHOLDER: test A, count] were a real disagreement in the text, [PLACEHOLDER: test A, count] were a rule that leaves something out, and [PLACEHOLDER: test A, count] were our error. We wrote down how to choose the policies before looking for any. 8 of the 20 are grade-point calculations, so this is not a survey of schools. Their word-for-word texts are not in the public repository, but the links are.
- **Hidden formulas.** We made grading formulas, planted problems in some, and turned them into sentences with templates. The app saw only the sentences. It found [PLACEHOLDER: test B, found] of [PLACEHOLDER: test B, planted], and reported [PLACEHOLDER: test B, count] that were not planted.

> **What this cannot verify**
>
> - The AI can misread a rule, so the exact words and sums are always shown.
> - "Nothing found" does not mean a policy is fair.
> - Rules that depend on a teacher's judgement are listed, not checked.

**Other limits.** Letter-grade policies are weak in the full search, so the self-exam covers them only when the policy has a worked example. Text must be in English and up to 12,000 characters. The app is not for deciding a real student's grade.

**Privacy.** Pasted text goes to OpenRouter and to the company hosting the model. Our server does not store it. There are no accounts and no database. Please leave out students' names.

## Working demo

**Live:** https://grade-appeal.vercel.app

1. Guess who gets the highest mark. Then tap **One more day**.
2. Choose **Fix these rules** and answer "Should skipping ever beat attending?"
3. Compare the two fixes, see who pays for each, and choose one. Copy the corrected rules or the change memo.
4. Open the next sample to see a rule sit its own exam. A US college writing syllabus says late work "will drop a full grade for every day it's late". Its example takes work due on Monday and turned in on Thursday from an A to a C. Counting every day gives a D, so the rule and its example give two results. Counting only class days would give the C.
5. Choose **Paste my own** and try your own rules, or one of the short live examples there. We made those up, and nothing about their answers is prepared. This part calls the AI live.

There is also a UK university policy that can be read two ways, and a policy we wrote ourselves in which the app finds nothing.

The samples open straight away. Three are real published text and one is ours. We picked the real ones because they show a problem. We prepared all four in advance, by hand and with code. They are not AI runs, and the screen says so. The two handbook fixes were prepared in advance too. The one that raises the student who came costs no student marks, but it accepts late work with no last day. That is a cost for the teacher.

**Video:** [PLACEHOLDER: video link]

## Screenshots

Take all five signed out, at phone width, with no school name in view.

1. **The opening, after a tap.** Three identical homework sheets with 50 F, 70 C and 100 A, and the rule words in yellow.
2. **One more day.** Came to class: not accepted. Skipped: still 70.
3. **A finding.** The question, both results and the exact words that cause them.
4. **Who pays.** The two fixes, with the counts and the line "Invented students, including some edge cases. Not a prediction about your class."
5. **The covered example.** The strip over the example's answer, with the rule's own answer beside it.

## Source code

https://github.com/Krishiv1611/gradeAppeal (MIT licence)

- **Start with:** `README.md` for setup, `lib/engine/` for the calculation, `lib/ai/` for the AI calls, `eval/` for the tests and `evidence/` for results and sources.
- **AI in the making:** the code and much of the text were written with AI assistance (Claude Code). The team chose the problem, set the plan and checked the work. [PLACEHOLDER: team to confirm or correct this line]
- **Reused code:** [PLACEHOLDER: list any code reused from earlier projects, with links, or write "none"]
- **Open-source packages:** listed in `package.json`.
- **Related work:** [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies in a similar way. [This research prototype](https://arxiv.org/abs/2503.17339) looks for loopholes in tax law. [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.
- **Sources:** the links, the exact wording and our check of it are in `evidence/sources/`.

## Team information

[PLACEHOLDER: names of all team members and what each did, each added to the Devpost entry]

[PLACEHOLDER: one sentence on what a real teacher said, with permission, or delete this]
