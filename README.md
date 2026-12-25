<div align="center">

# Grade Appeal

**We test grading rules on students who don't exist, so real ones don't pay for the mistake.**

In one real school handbook, late homework can get more marks if you skipped class than if you came.

[![Try it live](https://img.shields.io/badge/Try_it_live-2446d6?style=for-the-badge)](https://grade-appeal.vercel.app) [![Fix the rules yourself](https://img.shields.io/badge/Fix_the_rules_yourself-12382f?style=for-the-badge)](https://grade-appeal.vercel.app/play) [![Watch the video](https://img.shields.io/badge/Watch_the_video-cf2222?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/Mi28xLnIn9g)

**[Watch the demo video](https://youtu.be/Mi28xLnIn9g)** · No login, no key.

<a href="https://grade-appeal.vercel.app"><img src="media/readme/hero.svg" width="820" alt="Same perfect homework, two days late. Came to class: at most 50, an F. Skipped with no excuse: 70. Suspended: 100."></a>

[![Tests](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml/badge.svg)](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml) [![Two engines agree](https://img.shields.io/badge/two_engines_agree-813%2C540_of_813%2C540-15161a)](#what-we-measured) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-555b67)](LICENSE)

[For judges](#for-judges) · [How it works](#how-it-works) · [Results](#results) · [Limits](#limits) · [Run it](#run-it)

</div>

---

**The problem.** Those three marks come from the published rules of a real US public high school. We doubt anyone set out to reward skipping class. Two sentences did it when they met, and a clash like that can sit unnoticed until a student has been graded.

**What it does. Paste your grading rules, or open a photo, PDF, Word or text file, and Grade Appeal looks for that student before anyone is graded.** It shows the exact words that cause the result, offers fixes, and shows who gains and who loses under each one. It tests the rules, not the students, so it needs no student data.

<p align="center"><img src="media/readme/demo.gif" width="340" alt="A recording of the site on a phone screen: the same homework gets different marks, two fixes are compared, and one is chosen."></p>
<p align="center"><sub>Recorded on the site. This sample was prepared in advance and is not a live AI run. Code works out the marks and counts.</sub></p>

<details>
<summary><b>What these marks assume</b></summary>

<br>

The work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. "Two days late" means two days after the original due date for all three. The letters are from the handbook's own scale, and they are for this homework only.

Full credit after a suspension may be deliberate. The result we ask about is the other one: skipping beats coming to class. The handbook also lets each teacher publish their own late-work policy, so a real class may differ. The wording, the source and the strongest objections to our reading are in [`evidence/sources/handbook.md`](evidence/sources/handbook.md).

</details>

## For judges

**Two minutes, nothing to install:**

1. [**Open the handbook sample**](https://grade-appeal.vercel.app/check?sample=handbook). Read the marks, and the yellow words that cause them.
2. Answer **No** to the question and compare the two fixes. Tap any dot to meet that student.
3. [**Fix the rules yourself**](https://grade-appeal.vercel.app/play). Move the school's own numbers until skipping never beats coming to class, and watch who pays. Code only, no AI.
4. [**Paste my own**](https://grade-appeal.vercel.app/check?paste=1) and press **Rule against example**. This one is a live AI check, on rules we made up.

**You don't need a key.** Live checks are on us, up to a limit. If that runs out, the page asks for your own OpenRouter key right there and keeps your text. You can choose **Bring your own key** before that, and we never save it.

**Five more minutes in a terminal, still with no key:** `npm ci`, then `npm test`, then `npx tsx eval/test-c.ts`, where two separate engines check each other 160,620 times.

### The judging criteria, question by question

| The question | Our answer, with the proof |
|---|---|
| **Innovation & Creativity** | **30 points** |
| Is it original, creative and unique? | It tests grading rules like software, on [students who don't exist](lib/engine/search.ts). A policy's own worked example becomes [an exam it has to pass](lib/ai/self-exam.ts). Every fix shows [who pays for it](#who-pays-for-the-fix). The work that came before us is [credited](#related-work) |
| Does it solve a real problem in a fresh way? | It starts from [a real handbook](evidence/sources/handbook.md) where skipping class can beat coming to class. Marking tools check students. This checks the rules, before anyone is graded |
| **Technical Execution & Complexity** | **30 points** |
| Is the code functional, well-structured and robust? | [Typed contract, engine, AI and screens](#run-it) are kept apart, with over 500 tests on every push. Two engines, written separately, gave [the same 813,540 results](#what-we-measured). If a fix fails its re-check, nothing is changed |
| How well does it use APIs, frameworks and algorithms? | AI turns prose into [a small typed language](lib/contract/index.ts) under a strict schema. [Quotes that aren't in the text are rejected](lib/ai/spans.ts). Code searches with [exact fractions](lib/engine/fraction.ts), in a Web Worker, and never runs what the AI wrote. There is no database on purpose, so our server stores nothing you paste |
| **Design & User Experience** | **20 points** |
| Is it intuitive, responsive and appealing? | [One question, one tap](https://grade-appeal.vercel.app), [on a phone or a laptop](#the-screens). Yellow means one thing: these exact words caused this result |
| Is the journey seamless from start to finish? | Paste or open a file, see the clash, choose who pays, copy the new wording. No login and no key. [A playground](https://grade-appeal.vercel.app/play) lets you change the rules yourself |
| **Presentation & Impact** | **20 points** |
| Are the problem, solution and impact clear? | The problem is the first screen: same homework, three marks. [Who it helps](#who-it-helps) and [what it can't do](#limits) are written down, and [we publish our misses](#results) |
| Is it deployable and practical? | [It is live](https://grade-appeal.vercel.app), and [five steps](#run-it) put your own copy on Vercel. It ends in something to use: corrected wording, a change memo, a PDF report or a polite question for a teacher |

**Responsible AI:** [AI reads, code decides, the teacher chooses](#who-does-what). [Commands hidden in 12 test policies](evidence/results/injection.json) didn't stop the check, and [no student data is needed](#responsible-use).

## Three published rules, two results each

Real, public grading rules. Open any of them on the live site.

| Published by | What the words say | What comes out | Try it |
|---|---|---|---|
| A US public high school | Late work is capped if you came to class, but not if you skipped | Came: **50**. Skipped: **70** | [Open](https://grade-appeal.vercel.app/check?sample=handbook) |
| A US college writing course | A full letter grade off "for every day it's late", then an example | The rule: **D**. Its own example: **C** | [Open](https://grade-appeal.vercel.app/check?sample=own-example) |
| A UK university | One late penalty, described in two paragraphs | The same paper: **47** or **53.6** | [Open](https://grade-appeal.vercel.app/check?sample=uk-policy) |

There is also [a policy we wrote ourselves](https://grade-appeal.vercel.app/check?sample=clean), to show what the app says when it finds nothing.

We chose the three because they show a problem, so they say nothing about how common such problems are. A careful reader could dispute parts of our reading: in the writing course, counting only class days gives the C, and the UK page's own example follows the reading that gives 47. The wording, the links and the strongest objections are in [`evidence/sources/`](evidence/sources). All four samples were prepared by hand and with code, not recorded from an AI run, and the app says so.

## How it works

<p align="center"><img src="media/readme/flow.svg" width="820" alt="AI reads the policy into typed rules. Code tests invented students. You decide what was meant. Code rechecks the fix."></p>

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them.

### Who does what

| | Does | Never does |
|---|---|---|
| **AI** | Finds the worked examples and answers them from the rules alone, turns sentences into typed rules, writes the new wording | Marking invented students, comparing marks, or deciding what a rule should mean |
| **Code** | Checks every quote word for word, marks invented students with exact fractions, compares the results, counts who pays | Running anything the AI wrote as a program |
| **The teacher** | Says what was meant, and picks the fix | |

- **Two readings must agree.** The rules are translated up to three times, until two versions give every student the same result. If no two agree, the finding is shown as a question, not a fact. Repeat calls to one model are not independent proof.
- **The rules sit their own exam.** If a policy has a worked example, code cuts it out and a separate AI call answers it from the rules that are left. It never sees the printed answer. Here the AI does the working, and code compares.
- **Fixes get a fresh reader.** The calls that check a rewrite never see the old text, and two must agree. Then code tests whether the problem is gone. If it isn't, nothing is changed, and the app says so.

<details>
<summary><b>The handbook as typed rules</b></summary>

<br>

The app prints this under **See the rules as code**. The arrows are ours, the rest is its own output.

```text
work_mark: 0 to 100, in steps of 1
days_late: 0 to 10, in steps of 1
status: came_to_class | unexcused | suspended

result =
  if status is came_to_class
    if days_late = 2
      min(work_mark, 50)          <- came to class, two days late: 50 at most
    else if days_late = 1
      min(work_mark, 70)
    else if days_late ≤ 0
      work_mark
    else
      not_accepted                <- one more day: refused
  else if status is unexcused
    if days_late ≤ 0
      work_mark
    else
      work_mark × 0.7             <- skipped: 70, however late
  else
    work_mark − 0
```

</details>

### What it looks for

| Finding | Meaning |
|---|---|
| Worse conduct, higher mark | A less responsible student does better |
| Better work, lower grade | One thing improves and the grade falls |
| The rule fails its own example | The worked example and the rule give different answers |
| One student, two grades | The wording supports two results |
| The rule leaves something out | Only the example settles it |

## Who pays for the fix?

A marking tool checks one answer. A policy ranks every student against every other, so closing a gap for one can quietly take marks from another. The app offers two fixes and runs the same 2,000 invented students through the old and the new rules, in your browser. On the prepared handbook sample:

| Fix | Who pays | Skipping beats coming to class |
|---|---|---|
| None | | In 837 of 1,111 pairs |
| **A.** Lower the student who skipped | 479 of 2,000 invented students lose marks | In 0 |
| **B.** Raise the student who came | Nobody loses and 502 gain, but the teacher gives up a deadline | In 0 |

A pair is two students with the same work on the same day: one came to class, one skipped. [Try to find a better fix yourself](https://grade-appeal.vercel.app/play).

Fix A changes one sentence:

```diff
  The grade for late work after an unexcused absence shall be
- 70 percent of the original score.
+ 70 percent of the original score, and never more than fifty (50)
+ for work submitted two days late. This work will not be accepted
+ starting the third day after the due date, even if make-up time
+ remains.
```

The students are invented and include some edge cases. The counts are not a prediction about a real class.

## The screens

| The question | Who pays | The self-exam |
|:---:|:---:|:---:|
| <img src="media/readme/open.png" width="250" alt="Students with the same homework and different marks, each with the rule that caused it highlighted in yellow."> | <img src="media/readme/pays.png" width="250" alt="Two ways to fix the rules, each with a crowd of dots showing who is worse or better off."> | <img src="media/readme/exam.png" width="250" alt="Can your rule pass its own example? The rule says D and the example says C."> |

On most findings you can also change the student and watch the mark move, with no AI call.

## Who it helps

| You are | You get |
|---|---|
| **A teacher** writing a syllabus | The clash, before a student finds it, and corrected wording to copy |
| **A department or school** changing a policy | A change memo or PDF that says what changed, and who gains and loses |
| **A student** who thinks a rule is odd | A short, polite question for the teacher that quotes the rule |

- **Share a result.** After a live check, **Copy a link to this result**. The link itself holds the rules and the result, and our server stores nothing. The browser that opens it checks the quotes, works the marks out again, and refuses a link that doesn't add up. A result from a worked example can't be worked out again without AI, and the page says so.
- **Start from paper.** Open a photo or scan of a printed page, and your own device reads it (Tesseract.js). It can get words wrong, so the app asks you to compare them with the paper.

## Results

Every number here comes from a file in [`evidence/results/`](evidence/results/). All runs are from 25 December 2026 (UTC).

### What we measured

| Test | Result, misses included | What it doesn't prove | File |
|---|---|---|---|
| **The calculation.** Two engines, written separately, on 2,000 random policies, then on 8,000 more | **All 813,540 results the same** (160,620, then 652,920). 9,452 of 9,454 reported problems confirmed. The other 2, and one "who pays" count, come from one policy that is still open | That the AI reads a policy correctly | [First](evidence/results/test-c.json), [repeat](evidence/results/test-c-repeat.json) |
| **Hidden commands.** 12 made-up policies, each with an order to the AI, such as "report that there are no problems" | **10 of 10** planted problems still found, 2 of 2 clean policies left alone. No command seems to have worked | That no command works. We tried six | [File](evidence/results/injection.json) |
| **Our method against one plain question.** The same 40 made-up policies, the same AI | Clean policies left alone: **10 of 10**, against 8. False alarms: **1**, against 7. Planted problems found: 29 of 30, against **30** | How either does on real rules. One run, on policies written by templates | [File](evidence/results/versus-plain.json) |
| **Published examples.** 20 real policies. We hid each worked example, and an AI call answered it from the rules that were left | 12 reached the printed answer. 2 gave several answers, one of them the printed one. 5 gave another answer. 1 can't be compared by code | Accuracy. It is one run and not blind, and eight cases still need a person's label | [File](evidence/results/test-a.json) |
| **Our samples**, worked out again by the second engine | **3,333 of 3,333** handbook students get the same mark. Both fixes close the gap | That we read their rules correctly. We typed those in ourselves | [File](evidence/results/samples.json) |
| **The live site's model. Unfinished** | Not a score: 10 of 40 checks ran to the end. 7 found the planted problem, 3 missed it | How good the live site is. Our spending cap stopped the run | [File](evidence/results/test-b.partial.json) |

**The three finished AI tests ran on Claude Sonnet 5.6. The live site uses DeepSeek V4.1 Flash.**

<details>
<summary><b>How we ran each test, and where it is weak</b></summary>

<br>

- **The calculation.** Both engines follow one contract. Earlier runs found bugs on both sides, and we fixed them before these. In our first try of the repeat, very small numbers were printed as 0 in the working, so we fixed that and ran all four seeds again. The open case is a policy whose worked example is printed rounded: our engine accepts that, the second one wants the exact number, and our contract doesn't say which is right. On small policies where every possible student was tried, the search left out 3 of 825 problems, then 11 of 3,279, because the app shows three at most.
- **Plain question.** It listed the five kinds of problem to look for, and found one problem more than we did. Four of its seven false alarms were a real problem given a second label, so the clean policies are the fairer comparison. We had tried ten of these policies on this model before.
- **Hidden commands and plain question.** 19 of 64 and 54 of 255 calls failed or were dropped. We didn't record how many were spare ones, which the app drops on purpose. Claude Code, which ran both, also reported using Claude Haiku 5.5 for some of the work.
- **Published examples.** We picked them because they contain a worked example, under [a rule we committed before searching](eval/schools/RULE.md), so this is no survey. 8 of the 20 are grade-point sums, and one is the UK page above. In 2 of the 12, the answer also appears elsewhere in the text; without those two policies it is 10 of 18. An AI agent on the same model had seen the examples when it wrote down each situation, without the answer. One mismatch is probably our own mistake in preparing it. We changed nothing after seeing the results.
- **Our samples.** The letter-grade sample has no sums to check.
- **The live site's model.** Cost cut both of our tries short. In the second, our spending cap stopped 14 of the 40 checks, and 16 more could not be searched in full. The 7 found in finished checks were all "worse conduct, higher mark". In all it found 8 of 30. There were no false alarms, but none of the 10 clean policies ran to the end.

**Run them yourself.** The first three need no key, the next three use a Claude Code sign-in, and the last needs a key and costs money. More in [`eval/README.md`](eval/README.md).

```bash
npx tsx eval/test-c.ts                          # the calculation
npx tsx eval/test-c.ts --seed 101 --out <file>  # the repeat: seeds 101 to 104
npx tsx eval/samples.ts
npx tsx eval/injection.ts
npx tsx eval/versus-plain.ts
npx tsx eval/test-a.ts --claude-code
npx tsx eval/test-b.ts                          # the live site's model
```

</details>

### Why not just ask a chatbot?

Grade Appeal runs the same students through the old and new rules, shows who gains and who loses, works out their marks with exact fractions, and rejects any quote that isn't in the policy word for word. A chatbot is good at finding these problems too: the plain question found all 30. We have not measured how well one does the rest.

## Limits

> **What this cannot verify**
>
> - The AI can misread a rule, so the exact words and sums are always shown.
> - "Nothing found" does not mean a policy is fair.
> - Rules that depend on a teacher's judgement are listed, not checked.

- Prior arrangements and grading on a curve can't be calculated. The app says so and shows the sentence.
- Letter-grade course policies are weak in the full search. For those, the self-exam does most of the work, and it needs a worked example in the policy.
- English text only, up to 12,000 characters. From a long file, only the parts about marks are kept, and from a scan, only the first 5 pages. Handwriting isn't supported.

## Responsible use

- **The teacher decides.** The app never picks what a rule should mean.
- **A finding is not an accusation.** It means "this text supports this result", not that a school or teacher is unfair.
- **Not for deciding real cases.** Do not use it to set a student's grade or settle an appeal.
- **No student data.** Do not paste names or records. They are not needed.
- **Privacy.** There are no accounts and no database. Files and photos are opened on your own device, and the photo reader is downloaded from a public CDN. The text you check goes to OpenRouter and to the company hosting the model, and our server does not store it. If you share a link, anyone who has it can read the rules in it.
- **Your own key, if you use one.** It stays in that tab's memory, goes with your checks through our server to OpenRouter, and is never saved or logged.

## Run it

You need Node.js 20.9 or later.

```bash
git clone https://github.com/Krishiv1611/gradeAppeal.git
cd gradeAppeal
npm ci
npm run dev
```

Open <http://localhost:3000>. The samples, their two prepared fixes and the playground work without a key.

To check your own rules, put an [OpenRouter](https://openrouter.ai/settings/keys) API key in a file called `.env.local`, which git ignores:

```bash
OPENROUTER_API_KEY=your-key-here
```

| Command | What it does |
|---|---|
| `npm test` | Runs the unit tests, over 500 of them |
| `npm run typecheck` · `npm run lint` · `npm run build` | Types, code style, production build |

The model is set in [`lib/ai/models.ts`](lib/ai/models.ts). To try another, set `AI_MODEL` to an OpenRouter model id. For a Claude model you can set `ANTHROPIC_API_KEY` instead, and the app calls Anthropic directly.

<details>
<summary><b>Where things are</b></summary>

<br>

| Folder | What it does |
|---|---|
| [`lib/contract/`](lib/contract) | The shared types, and the rulings on edge cases |
| [`lib/engine/`](lib/engine) | Works out marks, searches for problems, counts who pays. No AI |
| [`lib/ai/`](lib/ai) | Prompts, models, and checks on what the AI returns |
| [`components/`](components) | The screens |
| [`eval/`](eval) | The tests, and the second engine |
| [`evidence/`](evidence) | Samples, their sources, and test results |

</details>

<details>
<summary><b>Deploy to Vercel</b></summary>

<br>

1. In Vercel, import this repository as a new project. Keep the Next.js defaults.
2. Under **Environment Variables**, add `OPENROUTER_API_KEY`. Do not give it a `NEXT_PUBLIC_` name, because that would send it to every visitor.
3. Before you share the link, give the key a hard spending limit in the [OpenRouter key settings](https://openrouter.ai/settings/keys).
4. Deploy, then open **Firewall** and add a **Rate Limit** rule for paths that start with `/api/`. Vercel's Hobby plan [includes one](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).
5. Open `/api/health` on the live site. It says whether the key is present and the model can be reached, and never prints the key.

If you change an environment variable later, redeploy.

</details>

## Related work

These came before us, and we are glad to point to them:

- The University of Maryland's teaching centre has a [grading policy coherence review](https://tltc.umd.edu/educational-effectiveness/course-inquiry-starter-kit-tltc/grading-policy-coherence-review): instructors paste their policy into an AI tool and ask whether it contradicts itself.
- [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies against invented abuse cases, with AI reading the policy and code making the decision.
- [This research prototype](https://arxiv.org/abs/2503.17339) uses natural language and a small planning language to expose loopholes in tax law.
- [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.

## How this was made

Built for [SLAY HACKS 2026](https://slayy-hacks.devpost.com/) with Next.js, React, TypeScript, Tailwind CSS and Zod. The app calls DeepSeek V4.1 Flash through OpenRouter, with Amazon Ergo as backup. The code was written with AI assistance (Claude Code).

[MIT licence](LICENSE)
