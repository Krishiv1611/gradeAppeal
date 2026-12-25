<div align="center">

# Grade Appeal

**We test grading rules on students who don't exist, so real ones don't pay for the mistake.**

[![Live demo](https://img.shields.io/badge/live_demo-open-1c3f94)](https://grade-appeal.vercel.app) [![Tests](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml/badge.svg)](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml) [![Two engines agree](https://img.shields.io/badge/two_engines_agree-160%2C620_of_160%2C620-15161a)](evidence/results/test-c.json) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-555b67)](LICENSE)

<a href="https://grade-appeal.vercel.app"><img src="media/readme/hero.svg" width="820" alt="Same perfect homework, two days late. Came to class: at most 50, an F. Skipped with no excuse: 70, a C. Suspended: 100, an A."></a>

**[Try it live](https://grade-appeal.vercel.app)** · No login, no key, works on a phone · Built for [SLAY HACKS 2026](https://slayy-hacks.devpost.com/)

[For judges](#for-judges) · [Real rules](#three-published-rules-two-results-each) · [How it works](#how-it-works) · [Who pays](#who-pays-for-the-fix) · [Results](#results) · [Limits](#limits) · [Run it](#run-it)

</div>

---

Those three marks come from the published rules of a real US public high school. We doubt anyone set out to reward skipping class. Two sentences did it when they met.

A clash like that can sit unnoticed until a student has already been graded. **Paste your grading rules, or open a PDF, Word or text file, and Grade Appeal looks for that student first.** It shows the exact words that cause the result, offers fixes, and shows who gains and who loses under each one. It tests the rules, not the students, so it needs no student data.

<p align="center"><img src="media/readme/demo.gif" width="340" alt="A 32-second recording on a phone screen: picking a student, moving to one more day late, comparing two fixes, choosing one, and seeing the gap close on every day."></p>
<p align="center"><sub>32 seconds on the live site. This sample was prepared in advance and is not a live AI run. Code works out the marks and counts.</sub></p>

<details>
<summary><b>What these marks assume</b></summary>

<br>

The work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. "Two days late" means two days after the original due date for all three. The letters are from the handbook's own scale, and they are for this homework only.

Full credit after a suspension may be deliberate. The result we ask about is the other one: skipping beats coming to class. The handbook also lets each teacher publish their own late-work policy, so a real class may differ. The wording, the source and the strongest objections to our reading are in [`evidence/sources/handbook.md`](evidence/sources/handbook.md).

</details>

## For judges

**Two minutes, nothing to install:**

1. [**Open the handbook sample**](https://grade-appeal.vercel.app/check?sample=handbook). Read the two marks and the yellow words that cause them.
2. Answer **No** to the question, then compare the two fixes. Tap any dot to meet that student.
3. [**Paste my own**](https://grade-appeal.vercel.app/check?paste=1) and press **Rule against example**. This one is a live AI check, on rules we made up.

**You don't need a key.** Every sample opens without an AI call, and live checks are on us, up to a limit. If you'd rather use your own, choose **Bring your own key** on the paste screen. We never save it.

**Five more minutes in a terminal, still with no key:** `npm ci`, then `npm test` for the unit tests, and `npx tsx eval/test-c.ts` to make two separate engines check each other 160,620 times.

| Criterion | What we built | Check it yourself |
|---|---|---|
| **Innovation and originality** | Grading rules are tested like software, on invented students. A policy's own worked example becomes an exam it has to pass. Every fix shows who pays for it | [Who pays](lib/engine/who-pays.ts), [self-exam](lib/ai/self-exam.ts) |
| **Technical execution** | Prose becomes a small typed language, searched with exact fractions and never `eval`. A second engine, written separately, checks the calculation: 160,620 of 160,620 results agree | [Engine](lib/engine), [second engine](eval/second-engine), [results](evidence/results/test-c.json) |
| **Real-world impact** | It starts from real published rules and ends with something a teacher can use: new wording, a change memo, a PDF report, or a note for students | [Sources](evidence/sources), [who it helps](#who-it-helps) |
| **AI integration and responsible use** | AI reads, code decides, and the teacher chooses. Quotes that aren't in the text are rejected. We publish our misses | [Who does what](#who-does-what), [results](#results), [responsible use](#responsible-use) |
| **Design, user experience and presentation** | One question at a time, built for a phone first. Yellow means only one thing: these exact words caused this result | [Live site](https://grade-appeal.vercel.app), [screens](#the-screens) |

## Three published rules, two results each

These are real, public grading rules. Open any of them on the live site.

| Published by | What the words say | What comes out | Try it |
|---|---|---|---|
| A US public high school | Late work is capped if you came to class, but not if you skipped | Came: **50**. Skipped: **70** | [Open](https://grade-appeal.vercel.app/check?sample=handbook) |
| A US college writing course | A full letter grade off "for every day it's late", then an example | The rule: **D**. Its own example: **C** | [Open](https://grade-appeal.vercel.app/check?sample=own-example) |
| A UK university | One late penalty, described in two paragraphs | The same paper: **47** or **53.6** | [Open](https://grade-appeal.vercel.app/check?sample=uk-policy) |

There is also [a policy we wrote ourselves](https://grade-appeal.vercel.app/check?sample=clean), to show what the app says when it finds nothing.

We chose the three because they show a problem, so they say nothing about how common such problems are. A careful reader could dispute parts of our reading: in the writing course, counting only class days gives the C, and the UK page's own example follows the first result. The wording, the links and the strongest objections are in [`evidence/sources/`](evidence/sources). All four samples were prepared by hand and with code, not recorded from an AI run, and the app says so.

## How it works

<p align="center"><img src="media/readme/flow.svg" width="820" alt="AI reads the policy into typed rules. Code tests invented students. You decide what was meant. Code rechecks the fix."></p>

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them. This is the handbook in that language, as the app prints it under **See the rules as code**:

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

<sub>The arrows are ours. Everything else is the app's own output.</sub>

### Who does what

| | Does | Never does |
|---|---|---|
| **AI** | Finds the worked examples, turns sentences into typed rules, writes the new wording | Sums, comparing marks, or deciding what a rule should mean |
| **Code** | Checks every quote word for word, works out marks with exact fractions, searches for the student, counts who pays | Runs anything the AI wrote as a program |
| **The teacher** | Says what was meant, and picks the fix | |

- **Two readings must agree.** The rules are translated up to three times, until two versions give every student the same result. If no two agree, the finding is shown as a question, not a fact. Repeat calls to one model are not independent proof.
- **The rules sit their own exam.** If a policy has a worked example, code cuts it out and a separate AI call answers it from the rules that are left. It never sees the printed answer.
- **Fixes get a fresh reader.** The calls that check a rewrite never see the old text, and two must agree. Then code tests whether the problem is gone. If it isn't, nothing is changed, and the app says so.

<details>
<summary><b>The full pipeline</b></summary>

```mermaid
flowchart TD
    P["Pasted rules"] --> X["AI finds the worked examples"]
    X --> S["Self-exam: the example is removed and a separate AI call answers it from the rules that are left"]
    S --> C1["Code compares that answer with the printed one"]
    P --> T["AI turns the rules into a small typed language, up to three times"]
    T --> E["Code tries invented students, using exact fractions"]
    C1 --> F["Findings, with the exact words that cause them"]
    E --> F
    F --> Q["Teacher says what was meant"]
    Q --> R["AI writes the fix, changing as few words as it can. Where two students are compared, it writes two: lower one, or raise the other"]
    R --> V["Fresh AI calls read only the new rules, and two must agree"]
    V --> K{"Code: is the problem gone?"}
    K -- yes --> W["Who pays? The browser runs the same invented students through the old and the new rules"]
    W --> D["Teacher chooses"]
    D --> O["Corrected rules to copy"]
    K -- no --> N["Nothing is changed, and the app says so"]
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

A marking tool checks one answer. A policy ranks every student against every other, so closing a gap for one can quietly take marks from another. The app offers two fixes and runs the same 2,000 invented students through the old and the new rules, in your browser.

Prepared handbook sample, counted in your browser:

| Fix | Who pays |
|---|---|
| **A.** Lower the student who skipped | 479 of 2,000 invented students lose marks |
| **B.** Raise the student who came | Nobody loses marks, but the teacher gives up a deadline |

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
| <img src="media/readme/open.png" width="250" alt="Three students with 50 F, 70 C and 100 A, each with the rule that caused it highlighted in yellow."> | <img src="media/readme/pays.png" width="250" alt="Two ways to fix the rules, each with a crowd of 100 dots showing who is worse or better off."> | <img src="media/readme/exam.png" width="250" alt="Can your rule pass its own example? The rule says D and the example says C."> |

On most findings you can also change the student and watch the mark move. That runs in your browser, with no AI call.

## Who it helps

| You are | You get |
|---|---|
| **A teacher** writing a syllabus | The clash, before a student finds it, and corrected wording to copy |
| **A department or school** changing a policy | A change memo or PDF that says what changed, and who gains and loses |
| **A student** who thinks a rule is odd | A short, polite question for the teacher that quotes the rule |

## Results

Every number here comes from a file in [`evidence/results/`](evidence/results/), misses included. All runs are from 25 December 2026 (UTC).

### The calculation: 160,620 of 160,620

We wrote the engine twice, separately, from one contract, and ran both on 2,000 random policies.

| Compared | Checked | Wrong |
|---|---:|---:|
| Results for invented students | 160,620 | **0** |
| Problems reported by the search | 1,955 | **0** |
| Printed sums, added up again | 18,060 | **0** |
| "Who pays" counts, recounted | 546,708 students, 2,000 policy pairs | **0** |

**This tests the calculation, not whether the AI reads a policy correctly.** It is the final run. Earlier runs found bugs on both sides, and we fixed them first. On 1,146 small policies, where all 720,609 possible students were tried, the search reported 822 of 825 problems. The other 3 were left out because the app shows three findings at most.

### The method: all 10 clean policies left alone, 1 false alarm against 7

We gave the same 40 made-up policies to Claude Sonnet 5.6 two ways: through this app's check, and as one direct question that listed the five kinds of problem to look for.

| | Our method | One plain question |
|---|---:|---:|
| Clean policies left alone | **10 of 10** | 8 of 10 |
| Reported, but not planted | **1** | 7 |
| Planted problems found | 29 of 30 | **30 of 30** |

The plain question found one problem more. Four of its seven false alarms were a real problem given a second label, so the clean policies are the fairer comparison. This is one run, on policies written by templates, and we had tried ten of them on this model before. Claude Code, which ran it, also reported using Claude Haiku 5.5 for some of the work. 54 of the run's 255 calls failed or were dropped; we didn't record how many were spare calls, which the app drops on purpose. Everything both sides said is in [`versus-plain.json`](evidence/results/versus-plain.json).

### The live model: an unfinished trial

The site runs DeepSeek V4.1 Flash, not Sonnet. We started the same test on it twice, and cost cut both runs short, so **this is not a score**. In the second run, our spending cap stopped 14 of the 40 checks, and 16 more could not be searched in full. Of the 10 that ran to the end, 7 found the planted problem, all "worse conduct, higher mark", and 3 missed it. In all it found 8 of 30. There were no false alarms, but none of the 10 clean policies ran to the end. The file is [`test-b.partial.json`](evidence/results/test-b.partial.json).

### Why not just ask a chatbot?

Grade Appeal runs the same students through the old and new rules, shows who gains and who loses, does the sums with exact fractions, and rejects any quote that isn't in the policy word for word. A chatbot is good at finding these problems too. We have not measured how well one does the rest.

## Limits

> **What this cannot verify**
>
> - The AI can misread a rule, so the exact words and sums are always shown.
> - "Nothing found" does not mean a policy is fair.
> - Rules that depend on a teacher's judgement are listed, not checked.

- Rules such as "at the teacher's discretion", prior arrangements, or grading on a curve can't be calculated. The app says so and shows the sentence.
- Letter-grade course policies are weak in the full search. For those, the self-exam does most of the work, and it needs a worked example in the policy.
- English text only, up to 12,000 characters. PDF, Word and text files are opened in the browser. From a long file, only the parts about marks are kept. Photos and scans can't be read.
- The three samples of real rules were chosen because they show a problem. They say nothing about how common such problems are.

## Responsible use

- **The teacher decides.** The app never picks what a rule should mean.
- **A finding is not an accusation.** It means "this text supports this result", not that a school or teacher is unfair.
- **Not for deciding real cases.** Do not use it to set a student's grade or settle an appeal.
- **No student data.** Do not paste names or records. They are not needed.
- **Privacy.** There are no accounts and no database. Pasted text goes to OpenRouter and to the company hosting the model. Our server does not store it. If you mark a result as intended, only your browser remembers that.
- **Your own key, if you prefer.** It stays in that tab's memory, goes with your checks through our server to OpenRouter, and is never saved or logged.

## Run it

You need Node.js 20.9 or later.

```bash
git clone https://github.com/Krishiv1611/gradeAppeal.git
cd gradeAppeal
npm ci
npm run dev
```

Open <http://localhost:3000>. The samples and the two prepared handbook fixes work without a key.

To check your own rules, put an [OpenRouter](https://openrouter.ai/settings/keys) API key in a file called `.env.local`, which git ignores:

```bash
OPENROUTER_API_KEY=your-key-here
```

| Command | What it does |
|---|---|
| `npm test` | Runs the unit tests, over 500 of them |
| `npx tsx eval/test-c.ts` | Runs the two engines against each other. About two and a half minutes, no key |
| `npm run typecheck` · `npm run lint` · `npm run build` | Types, code style, production build |

The other tests are in [`eval/README.md`](eval/README.md). Some call the AI and cost money. The model is set in [`lib/ai/models.ts`](lib/ai/models.ts). To try another, set `AI_MODEL` to an OpenRouter model id. For a Claude model you can set `ANTHROPIC_API_KEY` instead, and the app calls Anthropic directly.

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

1. In Vercel, choose **Add New**, then **Project**, and import this repository. Keep the Next.js defaults.
2. Under **Environment Variables**, add `OPENROUTER_API_KEY`. Do not give it a `NEXT_PUBLIC_` name, because that would send it to every visitor.
3. Before you share the link, give the key a hard spending limit in the [OpenRouter key settings](https://openrouter.ai/settings/keys). This is the hard stop on cost.
4. Choose **Deploy**.
5. In the project, open **Firewall**, choose **Configure**, then **New Rule**. Match request paths that start with `/api/`, set the action to **Rate Limit**, and pick a number of requests per IP address. Publish the rule. Vercel's Hobby plan [includes one rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).
6. Open `/api/health` on the live site. It says whether the key is present and the model can be reached. It never prints the key.
7. Paste a short policy on the live site and check that a result comes back.

If you change an environment variable later, redeploy. Old deployments keep the old value.

</details>

## Related work

These came before us, and we are glad to point to them:

- The University of Maryland's teaching centre has a [grading policy coherence review](https://tltc.umd.edu/educational-effectiveness/course-inquiry-starter-kit-tltc/grading-policy-coherence-review): instructors paste their policy into an AI tool and ask whether it contradicts itself.
- [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies against invented abuse cases, with AI reading the policy and code making the decision.
- [This research prototype](https://arxiv.org/abs/2503.17339) uses natural language and a small planning language to expose loopholes in tax law.
- [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.

## How this was made

Built for SLAY HACKS 2026 with Next.js, React, TypeScript, Tailwind CSS and Zod. The app calls DeepSeek V4.1 Flash through OpenRouter, with Amazon Ergo as backup. The code was written with AI assistance (Claude Code).

[MIT licence](LICENSE)
