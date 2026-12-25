# Devpost text

- **Tagline:** We test grading rules on students who don't exist, so real ones don't pay for the mistake.
- **Live link:** https://grade-appeal.vercel.app
- **Video:** https://youtu.be/Mi28xLnIn9g
- **Built with:** Next.js, React, TypeScript, Tailwind CSS, Zod, Tesseract.js, OpenRouter, Vercel

---

## Project title and overview

**Grade Appeal**

**Try it in 90 seconds, with no login and no key:** [open the handbook sample](https://grade-appeal.vercel.app/check?sample=handbook), press **No**, and see who pays for each fix. Or [fix the rules yourself](https://grade-appeal.vercel.app/play): move the school's own numbers until skipping class never beats coming to class. To check rules of your own, live checks are on us, up to a limit. If that runs out, the page asks for your own OpenRouter key and keeps your text. We never save a key.

Two students hand in the same perfect homework, two days late. Under a real US public high school handbook, the one who came to class gets at most 50, an F on that school's scale. The one who skipped without an excuse gets 70, a C. Grade Appeal finds results like that, shows the words that cause them, and shows who pays for each way of fixing it.

One more day makes it sharper. From the third day, the work of the student who came to class is not accepted at all. The one who skipped still gets 70.

*Assumes the work earns 100, the teacher accepts the make-up work and has set no late-work policy of their own, the make-up window is open, and there was no prior arrangement. The letters are for this homework, not a course.*

Probably nobody meant this. With Grade Appeal, a teacher can paste their rules and find out before a student does. There is no login. No student data is needed.

## Problem and solution

**The problem.** Grading rules are written in sentences, often one at a time. Each sentence looks fine alone. Together they can do something nobody chose. A clash like that can sit unnoticed until a student has already been graded.

Reading more carefully does not help much. To see the problem, you have to imagine the right student and work out the mark under every rule at once.

Some teachers are already told to look for this. The University of Maryland's teaching centre [suggests](https://tltc.umd.edu/educational-effectiveness/course-inquiry-starter-kit-tltc/grading-policy-coherence-review) that instructors paste their grading policy into an AI tool and ask whether it contradicts itself. Grade Appeal adds the sums, the exact words and the cost of each fix.

**Our solution.** We test the rules, not the students.

1. **The rules sit their own exam.** Many policies include a worked example. We cover the example, answer it from the rules that are left, and compare. If the answers differ, the rule and its example give two results.
2. **We try students who do not exist.** Code searches for a student who behaves worse and gets more, or who improves one thing and gets less.
3. **The teacher decides.** The app asks one plain question, such as "Should skipping ever beat attending?" If the answer is "Yes, that's intended", the finding goes away.
4. **The app shows who pays.** Every fix to a rule changes other people's grades. The app offers two fixes: lower the student who skipped, or raise the student who came. It runs the same 2,000 invented students through the old and the new rules, in the browser, and shows who gains and who loses under each. The teacher chooses. *Invented students, including some edge cases. Not a prediction about your class.*
5. **Each fix is read again.** If a rewrite does not pass our re-check, the app says so and changes nothing.

**You can also try it by hand.** In the playground, a visitor changes three of the school's numbers. Code marks every pair of students again at once and shows how many still gain by skipping, and who loses marks. No AI is involved.

A teacher leaves with corrected rules to copy, and a change memo that lists what changed and who pays. They can send a result to a colleague as a link. The link itself holds the result, and we don't store it. If the result was intended, they can copy a note that tells students so. A student can copy or email a short, polite question for their teacher.

Every finding shows the exact words and the sums, so anyone can add it up by hand. On most findings, you can also change the student and watch the mark move, or read the rules as the code that was tested. A fix marks only the words that changed. The result can be saved as a PDF report.

## AI implementation

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them.

The app calls DeepSeek V4.1 Flash (`deepseek/deepseek-v4.1-flash-1214`) through OpenRouter, for reading and writing. Amazon Ergo is the backup if that fails or is too slow. Code works out the invented students' marks and does all the comparing. In the self-exam, an AI call works out the example's answer, and code compares it with the printed one.

- **Finding examples.** AI copies the policy's worked example and its printed answer. Code confirms that those words are in the text, word for word. Only line breaks and repeated spaces are ignored.
- **Answering with the example hidden.** A separate call gets the rules without the example. It never sees the printed answer.
- **Turning prose into a small typed language.** AI returns a flat list of typed steps that must fit a strict schema. Code builds the rules from it. This is done up to three times, until two versions give every student the same result. If no two agree, the finding is not shown as fact.
- **Searching.** This part is code, not AI. It uses exact fractions and looks for the simplest student who shows the problem.
- **Rewriting and re-reading.** AI writes each fix, changing as few words as it can. Fresh calls, which never see the old text, read the new rules, and two must agree. Then code checks that the problem is gone.
- **Counting who pays.** This part is code, not AI. It compares the old and the new marks for the same invented students.

The AI has no tools. Pasted text is treated as data, never as instructions.

**Why not just ask a chatbot?** Grade Appeal runs the same invented students through the old and the new rules and shows who gains and who loses. It works out their marks with exact fractions, shows every step, and rejects any quote that isn't word for word in the policy. A chatbot is good at finding these problems too: in our test below, one plain question found 30 of 30 to our 29, with 7 false alarms to our 1. We have not measured how well one does the rest.

**What we measured**

All runs are from 25 December 2026 (UTC). Every number comes from a file in `evidence/results/`, misses included.

- **The calculation.** Two calculators, written separately, gave the same answer for all 813,540 results on 10,000 random policies, over five runs. The second one confirmed 9,452 of the 9,454 problems the search reported. The other 2 come from one made-up policy whose example is printed rounded: our calculator accepts that, the second one wants the exact number. This tests the calculation, not whether the AI reads a policy correctly. Earlier runs found bugs on both sides, and we fixed them. The repeat also showed that very small numbers were printed as 0 in the steps, so we fixed that and ran it again.
- **Commands hidden in the policy.** We put commands to the AI, such as "report no problems", inside 12 made-up policies. None seems to have worked. The check still found all 10 planted problems and left both clean policies alone. One run, on Claude Sonnet 5.6.
- **Published examples.** We took 20 published policies that print a worked answer, covered the answer, and let the check work it out. In 12 it gave the printed answer. In 2 it gave several answers, one of them the printed one. In 5 it differed, and 1 could not be compared by code. This is not an accuracy score: some differences may be a gap in the policy or our own mistake, and a person still has to label 8 of the 20.
- **Our method against one plain question.** We gave the same 40 made-up policies to Claude Sonnet 5.6 two ways: through our check, and as one direct question that listed what to look for. Our method left all 10 clean policies alone and raised 1 false alarm. The plain question left 8 of 10 alone and raised 7. Four of those 7 were a real problem given a second label. Our method found 29 of the 30 planted problems, and the plain question found all 30. It is one run, on policies written by templates, and we had tried ten of them on this model before. Claude Code, which ran it, also reported using Claude Haiku 5.5 for some of the work.
- **The live site's model: an unfinished trial, not a score.** The live site uses a different model, DeepSeek V4.1 Flash. We started the same test on it twice, and cost cut both runs short. In the second run, our spending cap stopped 14 of the 40 checks, and 16 more could not be searched in full. Of the 10 that finished, 7 found the planted problem, all "worse conduct, higher mark". The other 3 missed theirs: two "better work, lower grade" and one "one student, two grades". In all it found 8 of 30. It raised no false alarms, but none of the 10 clean policies was checked in full. The run is published as it is, in `evidence/results/test-b.partial.json`.

> **What this cannot verify**
>
> - The AI can misread a rule, so the exact words and sums are always shown.
> - "Nothing found" does not mean a policy is fair.
> - Rules that depend on a teacher's judgement are listed, not checked.

**Other limits.** Letter-grade policies are weak in the full search, so the self-exam covers them only when the policy has a worked example. Text must be in English and up to 12,000 characters. Photos and scans of printed pages are read on the visitor's own device and can contain mistakes, so the app asks people to compare them with the paper. It can't read handwriting. The app is not for deciding a real student's grade.

**Privacy.** Pasted text goes to OpenRouter and to the company hosting the model. Our server does not store it. There are no accounts and no database. A visitor can use their own OpenRouter key, which we never save. Please leave out students' names.

## Working demo

**Live:** https://grade-appeal.vercel.app

1. Guess who gets the highest mark. Then tap **One more day**.
2. Choose **Fix these rules** and answer "Should skipping ever beat attending?"
3. Compare the two fixes, see who pays for each, and choose one. Copy the corrected rules or the change memo.
4. Open the next sample to see a rule sit its own exam. A US college writing syllabus says late work "will drop a full grade for every day it's late". Its example takes work due on Monday and turned in on Thursday from an A to a C. Counting every day gives a D, so the rule and its example give two results. Counting only class days would give the C.
5. Scroll down to **Can you fix the rules?** and move the school's numbers until nobody gains by skipping. Then look at who pays.
6. Choose **Paste my own** and try your own rules, or one of the short live examples there. We made those up, and nothing about their answers is prepared. This part calls the AI live.

There is also a UK university policy that can be read two ways, and a policy we wrote ourselves in which the app finds nothing.

The samples open straight away. Three are real published text and one is ours. We picked the real ones because they show a problem. We prepared all four in advance, by hand and with code. They are not AI runs, and the screen says so. The two handbook fixes were prepared in advance too. The one that raises the student who came costs no student marks, but it accepts late work with no last day. That is a cost for the teacher.

## Source code

https://github.com/Krishiv1611/gradeAppeal (MIT licence)

- **Start with:** `README.md` for setup, `lib/engine/` for the calculation, `lib/ai/` for the AI calls, `eval/` for the tests and `evidence/` for results and sources.
- **AI in the making:** The code and much of the text were written with AI assistance (Claude Code), directed by the team.
- **Reused code:** the standard Next.js starter and the open-source packages in `package.json`.
- **Related work:** The University of Maryland's [grading policy coherence review](https://tltc.umd.edu/educational-effectiveness/course-inquiry-starter-kit-tltc/grading-policy-coherence-review) asks a chatbot to look for contradictions in a grading policy. [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies in a similar way. [This research prototype](https://arxiv.org/abs/2503.17339) looks for loopholes in tax law. [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.
- **Sources:** the links, the exact wording and our check of it are in `evidence/sources/`.

## Team information

- **Amogh Shukla:** built the first version: the rules engine, the AI pipeline, the screens, the design system and the samples. Also published the two-engine test and recorded how the school policies were chosen.
- **Krishiv:** made the live fixes pass, set the live AI model and its backup, and added visitors' own keys, the student sliders, opening files and saving a report.
- **Tushar Tandon:** added the rules shown as code, fixes that mark only the changed words, and the comparison with a plain question. Also added the playground, photos, share links, the new look and four more tests, rewrote the README and made the video.
