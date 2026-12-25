<div align="center">

# Grade Appeal

**We test grading rules on students who don't exist, so real ones don't pay for the mistake.**

[![Live demo](https://img.shields.io/badge/live_demo-open-1c3f94)](https://grade-appeal.vercel.app) [![Tests](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml/badge.svg)](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml) [![Two engines agree](https://img.shields.io/badge/two_engines_agree-160%2C620_of_160%2C620-15161a)](evidence/results/test-c.json) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-555b67)](LICENSE)

<a href="https://grade-appeal.vercel.app"><img src="media/readme/hero.svg" width="820" alt="Same perfect homework, two days late. Came to class: at most 50, an F. Skipped with no excuse: 70, a C. Suspended: 100, an A."></a>

**[Try it live](https://grade-appeal.vercel.app)**. No login, no key, works on a phone.

[See it work](#see-it-work) · [For judges](#for-judges) · [How it works](#how-it-works) · [Results](#results) · [Limits](#limits) · [Run it](#run-it)

</div>

---

Those three marks come from the published rules of a real US public high school. We doubt anyone set out to reward skipping class. Two rules did it when they met.

A marking tool checks one answer. A grading policy is different: it ranks every student against every other, so closing a gap for one can quietly take marks from another.

**Paste your grading rules, and Grade Appeal looks for a student they would treat in a way you did not mean.** It shows the exact words that cause it, offers fixes, and shows who gains and who loses under each one. It tests the rules, not the students, so it needs no student data.

## See it work

<p align="center"><img src="media/readme/demo.gif" width="340" alt="A 32-second recording on a phone screen: picking a student, moving to one more day late, comparing two fixes, choosing one, and seeing the gap close on every day."></p>

**The whole story in 32 seconds:**

1. **Guess.** Three students, one perfect homework, two days late. Who gets the highest mark?
2. **One more day.** The student who came to class is now refused. The one who skipped still gets 70.
3. **Who should pay?** There are two fixes, both checked by code. Lower the one who skipped, and 479 of 2,000 invented students lose marks. Raise the one who came, and nobody loses, but the teacher gives up a deadline.
4. **Choose.** Copy the new wording, and see the gap closed on every day.

<sub>Recorded on the live site. This sample was prepared in advance and is not a live AI run. The marks and counts are worked out by code. The students are invented, include some edge cases, and are not a prediction about a real class.</sub>

<details>
<summary><b>What these marks assume</b></summary>

<br>

The work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. "Two days late" means two days after the original due date for all three. The letters are from the handbook's own scale, and they are for this homework only.

Full credit after a suspension may be deliberate. The result we ask about is the other one: skipping beats coming to class. The handbook also lets each teacher publish their own late-work policy, so a real class may differ. The wording, the source and the strongest objections to our reading are in [`evidence/sources/handbook.md`](evidence/sources/handbook.md).

</details>

## For judges

**Three things to try, about two minutes:**

1. Open the [live site](https://grade-appeal.vercel.app), pick a student, then press **One more day**.
2. Press **Fix these rules**, answer **No**, and compare the two crowds of dots.
3. Open [**Paste my own**](https://grade-appeal.vercel.app/check?paste=1) and press **Rule against example**. That one is a live AI check on rules we made up.

| Criterion | What we built | Check it yourself |
|---|---|---|
| **Innovation and creativity** | A policy is tested like software, on invented students. Its own worked example becomes an exam it has to pass. Every fix comes with a list of who pays for it | [Who pays](lib/engine/who-pays.ts), [self-exam](lib/ai/self-exam.ts) |
| **Technical execution and complexity** | AI turns prose into a small typed language. Exact code searches it with fractions, never `eval`. A second engine, written separately, checks the first | [Engine](lib/engine), [second engine](eval/second-engine), [test C](evidence/results/test-c.json) |
| **AI integration and responsible use** | AI reads and code decides. Quotes that aren't in the text are rejected. Two readings must agree before a result is stated as fact. The teacher makes the choice | [How it works](#how-it-works), [responsible use](#responsible-use), [limits](#limits) |
| **Design and user experience** | One question at a time, built for a phone first. Yellow means only one thing: these exact words caused this result | [Live site](https://grade-appeal.vercel.app), [screens](#the-screens) |
| **Presentation and real-world impact** | It opens on real published rules and ends with something a teacher can use: new wording, a change memo, a printable report, or a note for students | [Sources](evidence/sources), [who it helps](#who-it-helps) |

## Who it helps

| You are | You get |
|---|---|
| **A teacher** writing a syllabus | The clash, before a student finds it, and corrected wording to copy |
| **A department or school** changing a policy | A change memo that says what changed, and who gains and loses |
| **A student** who thinks a rule is odd | A short, polite question for the teacher that quotes the rule |

## The screens

| The question | Who pays | The self-exam |
|:---:|:---:|:---:|
| <img src="media/readme/open.png" width="250" alt="Three students with 50 F, 70 C and 100 A, each with the rule that caused it highlighted in yellow."> | <img src="media/readme/pays.png" width="250" alt="Two ways to fix the rules, each with a crowd of 100 dots showing who is worse or better off."> | <img src="media/readme/exam.png" width="250" alt="Can your rule pass its own example? The rule says D and the example says C."> |
| Real rules, and the exact words behind each mark | The same 2,000 invented students, old rules against new | The rule gives a D. Its own example says C |

On most findings, you can also change the student and watch the mark move, or open **See the rules as code** to read what the AI turned your sentences into. Both run in your browser, with no AI call.

## How it works

<p align="center"><img src="media/readme/flow.svg" width="820" alt="AI reads the policy into typed rules. Code tests invented students. You decide what was meant. Code rechecks the fix."></p>

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them.

- **The AI reads, and code does the sums.** The AI turns prose into typed data. It never writes a formula string, and nothing is run with `eval`.
- **Exact arithmetic.** The search uses fractions, so 0.4 × 2 + 0.6 × 82 is exactly 50, not 49.999….
- **Exact quotes.** Code looks for each quote in your text and rejects it if it isn't there word for word. Only line breaks and repeated spaces are ignored.
- **Two readings must agree.** The rules are translated up to three times, until two versions give every student the same result. If no two agree, the finding is shown as a question, not a fact. Repeat calls to one model are not independent proof.
- **A fresh re-check.** The calls that check a rewrite never see the old text, and two of them must agree. Then code tests whether the problem is gone. If it isn't, nothing is changed, and the app says so.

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
| The rule fails its own example | The worked example and the rule give different answers |
| The rule leaves something out | Only the example settles it |
| Worse conduct, higher mark | A less responsible student does better |
| Better work, lower grade | One thing improves and the grade falls |
| One student, two grades | The wording supports two results |

### Who pays

Every fix to a rule changes other people's grades. So when the rules rank two students in a way you did not mean, the app offers two fixes: lower the one who gets too much, or raise the one who gets too little. It runs the same 2,000 invented students through the old and new rules in your browser, and shows how many gain, how many lose, and by how much. Students it cannot compare are counted too.

## Results

Every number here comes from a file in [`evidence/results/`](evidence/results/).

### The calculation: two engines, no disagreements

We wrote the engine twice, separately, from one contract, and ran both on 2,000 random policies.

| Compared | Checked | Wrong |
|---|---:|---:|
| Results for invented students | 160,620 | **0** |
| Problems reported by the search | 1,955 | **0** |
| Printed sums, added up again | 18,060 | **0** |
| "Who pays" counts, recounted | 546,708 students, 2,000 policy pairs | **0** |

**This tests the calculation, not whether the AI reads a policy correctly.** It is the final run. Earlier runs found bugs on both sides, and we fixed them first. On 1,146 small policies, where all 720,609 possible students were tried, the search reported 822 of 825 problems. The other 3 were left out because the app shows three findings at most.

To repeat it, with no key: `npx tsx eval/test-c.ts`

### Our method against one plain question

We gave the same 40 made-up policies to Claude Sonnet 5.6 two ways: through this app's check, and as one direct question that listed the five kinds of problem to look for.

| | Our method | One plain question |
|---|---:|---:|
| Planted problems found | 29 of 30 | **30 of 30** |
| Reported, but not planted | **1** | 7 |
| Clean policies left alone | **10 of 10** | 8 of 10 |

**A plain question finds just as much. Ours raised fewer false alarms.** Four of its seven were a real problem given a second label, so the clean policies are the fairer comparison. This is one run, on policies written by templates, and we had tried ten of them on this model before. Everything both sides said is in [`versus-plain.json`](evidence/results/versus-plain.json).

**This is not the live site's score.** The site uses DeepSeek V4.1 Flash, and there the same test is still unfinished. We stopped the first try early because of its cost. In the second, our spending cap cut 14 of the 40 checks short, and 16 more could not be searched in full. Of the checks that finished, it did well on "worse conduct, higher mark" (7 of 8) and found none of the "better work, lower grade" or "one student, two grades" problems. It is a trial run, not a score, and it is published as it is in [`test-b.partial.json`](evidence/results/test-b.partial.json).

### Why not just ask a chatbot?

You can, and it is good at *finding* these problems. Grade Appeal adds what comes next: it runs the same students through the old and new rules, shows who gains and who loses, does the sums exactly, and rejects quotes that aren't in the policy. We have not measured how well a chatbot does those things.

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

## The samples

| Sample | What it shows | Source and objections |
|---|---|---|
| US high school handbook | Skipping class beats coming to class | [`handbook.md`](evidence/sources/handbook.md) |
| US college writing syllabus | A letter grade "for every day it's late" gives a D. Its own example says C | [`own-example.md`](evidence/sources/own-example.md) |
| UK university policy | A 67 after four deductions becomes 47 or 53.6, depending on the paragraph | [`uk-policy.md`](evidence/sources/uk-policy.md) |
| Rules we wrote ourselves | What the app says when it finds nothing | [`clean.md`](evidence/sources/clean.md) |

The first three are real published text, and a careful reader could dispute parts of our reading. In the syllabus, counting only class days would give the C. In the UK policy, the page's own example follows the first reading. All four were prepared in advance, not recorded from an AI run, and the app labels them that way.

## Run it

You need Node.js 20.9 or later and an [OpenRouter](https://openrouter.ai/settings/keys) API key.

```bash
git clone https://github.com/Krishiv1611/gradeAppeal.git
cd gradeAppeal
npm install
```

Create a file called `.env.local` in the project folder:

```bash
OPENROUTER_API_KEY=your-key-here
```

`.env.local` is ignored by git. Never commit a key.

The model is set in [`lib/ai/models.ts`](lib/ai/models.ts). To try another one, set `AI_MODEL` to an OpenRouter model id. If the model is a Claude model, you can set `ANTHROPIC_API_KEY` instead, and the app calls Anthropic directly.

```bash
npm run dev
```

Then open <http://localhost:3000>. The samples open without a key, and so do the two prepared handbook fixes. Checking your own rules, running a sample live and writing any other fix all need one.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app on your machine |
| `npm test` | Runs the unit tests, over 500 of them |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks code style |
| `npm run build` | Makes the production build |

The evaluation commands are in [`eval/README.md`](eval/README.md). Some of them call the AI and cost money.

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
