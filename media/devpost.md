# Devpost text

Paste each section into the matching field. Replace every `[PLACEHOLDER: ...]` first. Take numbers only from `evidence/results/`.

- **Project name:** Grade Appeal
- **Tagline:** We test grading rules on students who don't exist, so real ones don't pay for the mistake.
- **Live link:** [PLACEHOLDER: live Vercel link]
- **Code:** https://github.com/Krishiv1611/gradeAppeal
- **Video:** [PLACEHOLDER: video link]
- **Team:** [PLACEHOLDER: names of all team members, each added to the Devpost entry]
- **Built with:** Next.js, React, TypeScript, Tailwind CSS, Zod, Claude API, Vercel

---

## Overview

Two students hand in the same perfect homework, two days late. Under a real US public high school handbook, the one who came to class gets at most 50, an F on that school's scale. The one who skipped without an excuse gets 70, a C. Grade Appeal finds results like that, shows the words that cause them, and shows who pays for each way of fixing it.

This assumes that the work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. The letters are for this homework, not for a course. The handbook lets teachers publish their own late-work policy, so a real class may differ.

One more day makes it sharper. From the third day, the work of the student who came to class is not accepted at all. The one who skipped still gets 70.

Probably nobody meant this. With Grade Appeal, a teacher can paste their rules and find out before a student does.

There is no login. No student data is needed.

## The problem

Grading rules are written in sentences, often one at a time. Each sentence looks fine alone. Together they can do something nobody chose. Usually the person who finds out is a student who has just been graded by them.

Reading more carefully does not help much. To see the problem, you have to imagine the right student and work out the mark under every rule at once.

## Our solution

We test the rules, not the students.

1. **The rules sit their own exam.** Many policies include a worked example. We cover the example, answer it from the rules that are left, and compare. If the answers differ, the rule and its example give two results.
2. **We try students who do not exist.** Code searches for a student who behaves worse and gets more, or who improves one thing and gets less.
3. **The teacher decides.** The app asks one plain question, such as "Should skipping ever beat attending?" If the answer is "Yes, that's intended", the finding goes away.
4. **The app shows who pays.** Every fix to a rule changes other people's grades. The app offers two fixes: lower the student who skipped, or raise the student who came. It runs the same 2,000 invented students through the old and the new rules, in the browser, and shows who gains and who loses under each. The teacher chooses. *Invented students, including some edge cases. Not a prediction about your class.*
5. **Each fix is read again.** If a rewrite does not pass our re-check, the app says so and changes nothing.

A teacher leaves with corrected rules to copy. A student can copy a short, polite question for their teacher.

Every finding shows the exact words and the sums, so anyone can add it up by hand.

## How we use AI

The app uses Claude Sonnet 5.6 through the Anthropic API, for reading and writing. Code does the arithmetic and the comparing.

- **Finding examples.** AI copies the policy's worked example and its printed answer. Code confirms those words really are in the text.
- **Answering with the example hidden.** A separate call gets the rules without the example. It never sees the printed answer.
- **Turning prose into a small typed language.** AI returns a flat list of typed steps that must fit a strict schema. Code builds the rules from it. This is done twice, and if the two disagree the finding is not shown as fact.
- **Searching.** This part is code, not AI. It uses exact fractions and looks for the simplest student who shows the problem.
- **Rewriting and re-reading.** AI writes each fix, changing as few words as it can. A fresh call, which never sees the old text, reads the new rules. Then code checks that the problem is gone.
- **Counting who pays.** This part is code, not AI. It compares the old and the new marks for the same invented students, with exact fractions.

The AI has no tools. Pasted text is treated as data, never as instructions.

## Demo

1. Open [PLACEHOLDER: live Vercel link] and guess who gets the highest mark. Then tap **One more day**.
2. Choose **Fix these rules** and answer "Should skipping ever beat attending?"
3. Compare the two fixes, see who pays for each, and choose one. Copy the corrected rules.
4. Open the next sample to see a rule sit its own exam. A US college writing syllabus says late work "will drop a full grade for every day it's late". Its example takes work due on Monday and turned in on Thursday from an A to a C. Counting every day gives a D, so the rule and its example give two results. Counting only class days would give the C.
   There is also a UK university policy that can be read two ways, and a policy we wrote ourselves in which the app finds nothing.
5. Choose **Paste my own** and try your own rules. This part calls the AI live.

The samples open straight away. Three are real published text and one is ours. We prepared them in advance, by hand and with code. They are not AI runs, and the screen says so. The two handbook fixes were prepared in advance too. The one that raises the student who came costs no student marks, but it accepts late work with no last day. That is a cost for the teacher.

Video: [PLACEHOLDER: video link]

## What we measured

- **Schools' own answers.** We collected 20 published policies that contain a worked example, hid the example, and worked it out from the rules. We reached the school's printed answer in [PLACEHOLDER: X] of [PLACEHOLDER: Y]. Of the mismatches, [PLACEHOLDER: count] were a real disagreement in the text, [PLACEHOLDER: count] were a rule that leaves something out, and [PLACEHOLDER: count] were our error.
- **Hidden formulas.** We made grading formulas, planted problems in some, and turned them into sentences with templates. The app saw only the sentences. It found [PLACEHOLDER: found] of [PLACEHOLDER: planted], and reported [PLACEHOLDER: count] that were not planted.
- **A second engine.** A separately written calculator agreed with ours on [PLACEHOLDER: count] of [PLACEHOLDER: count] results, across [PLACEHOLDER: count] random policies.

We wrote down how the school policies would be chosen before looking for any. The real rules used as samples in the app are different: we picked them because they show a problem. 8 of the 20 school policies are grade-point calculations, so this is not a survey of schools. Their word-for-word texts are not in the public repository, but the links are.

**Why not just ask ChatGPT?** You can. A plain AI that is asked the right question can find and fix these problems too. In our earlier test scripts, which are not in the repository, it tied with our method at finding them. What a chat answer does not show by itself is the bill: whose grade also changed, and by how much. We have not tested how well a chatbot could estimate it.

## Limits

- It cannot check rules that depend on judgement, such as "at the teacher's discretion", or grading on a curve. It shows the sentence and says so.
- Letter-grade policies are weak in the full search. The self-exam covers them only when the policy has a worked example.
- The AI can misread a rule. That is why the words and the sums are always shown.
- "Nothing found" does not mean a policy is fair.
- English text only, up to 12,000 characters.
- The students in "who pays" are invented: most are spread evenly across the rules, and some are deliberate edge cases. The counts say which way a fix pushes, not what will happen in a real class.
- It is not for deciding a real student's grade.

## Privacy

There are no accounts and no database. The app does not store or log what you paste. If you mark a result as intended, only your own browser remembers that. To run a check, the text is sent to the Claude API.

## Disclosures

- **AI in the product:** Claude Sonnet 5.6 (`claude-sonnet-5-6`), through the Anthropic API.
- **AI in the making:** the code and much of the text were written with AI assistance (Claude Code). The team chose the problem, set the plan and checked the work. [PLACEHOLDER: team to confirm or correct this line]
- **Reused code:** [PLACEHOLDER: list any code reused from earlier projects, with links, or write "none"]
- **Open-source packages:** listed in `package.json`.
- **Related work:** [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies in a similar way. [This research prototype](https://arxiv.org/abs/2503.17339) looks for loopholes in tax law. [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.
- **Sources:** the handbook link, the exact wording and our check of it are in `evidence/sources/` in the repository.

## What's next

Better handling of letter-grade courses, and more time with teachers and their real rules. [PLACEHOLDER: one sentence on what a real teacher said, with permission, or delete this]
