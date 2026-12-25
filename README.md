# Grade Appeal

**We test grading rules on students who don't exist, so real ones don't pay for the mistake.**

**[Try it live](https://grade-appeal.vercel.app)**: no login, no key.

[![Tests](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml/badge.svg)](https://github.com/Krishiv1611/gradeAppeal/actions/workflows/test.yml)

| Checked | How much |
|---|---|
| Two calculators, written separately, compared | [160,620 of 160,620 results agree](evidence/results/test-c.json) |
| Unit tests, run on every push | Over 500 |
| Invented students behind every "who pays" | 2,000 |
| Student data needed | None |

The first line tests the calculation, not whether the AI reads a policy correctly.

Paste your grading rules. Grade Appeal looks for a student those rules would treat in a way you did not mean, shows the exact words that cause it, and shows who pays for each way of fixing it.

It tests the rules, not the students. No student data is needed.

## The example it opens with

Three students hand in the same perfect homework, two days late. One came to class. One skipped without an excuse. One was suspended.

| Came to class | Skipped, no excuse | Suspended |
|---|---|---|
| 50 at most (F) | 70 (C) | 100 (A) |

These marks come from a US public high school handbook, 2025–26. The letters are from the handbook's own scale, and they are for this homework only.

They assume that the work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement. Full credit after a suspension may be deliberate. The result we ask about is the other one: skipping beats coming to class.

**One more day.** From the third day, the work of the student who came to class is not accepted at all. The one who skipped still gets 70 on this homework.

"Two days late" means two days after the original due date for all three. The handbook also lets each teacher publish their own late-work policy, so a real class may differ. A careful reader could dispute parts of our reading, and the strongest objections are written down with the source.

The wording, the link to the handbook and the check of each mark are in [`evidence/sources/handbook.md`](evidence/sources/handbook.md).

### Two ways to fix it

The app comes with two fixes for this example. We wrote both in advance and checked them with code. They are not AI runs.

- **Lower the student who skipped.** The limit of 50 at two days late, and the refusal from the third day, now apply to them too. This takes back part of their make-up time.
- **Raise the student who came to class.** Their limit becomes 70, with no last day for late work. No student loses marks, but the teacher gives up a deadline.

## The other samples

- **A rule and its own example.** A US college writing syllabus says late work "will drop a full grade for every day it's late". Its example says that work due on Monday and turned in on Thursday goes from an A to a C. Counting every day gives a D, so the rule and its example give two results. Counting only the days the class meets would give the C, and that may be what was meant. We assume the student's one free late pass is already used. See [`own-example.md`](evidence/sources/own-example.md).
- **One rule, two readings.** A UK university policy takes off 5% of the maximum mark in one paragraph and 5% of the mark achieved in another. After four deductions, a 67 becomes 47 or 53.6. The page's own example uses the first way, so a reader can argue that the first way wins. See [`uk-policy.md`](evidence/sources/uk-policy.md).
- **A policy with no problem found.** We wrote this one ourselves, to show what the app says when it finds nothing. See [`clean.md`](evidence/sources/clean.md).

The first two and the handbook are real published text. All four samples were prepared in advance: we typed in the readings or worked out the answers by hand, and code worked out the marks where it could. None is a recorded AI run, and the app labels them that way.

## How it works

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

A neuro-symbolic design: AI translates the rules into a small typed language, and exact code tests them.

- **The AI reads, and code does the sums.** The AI turns prose into typed data. It never writes a formula string, and nothing is run with `eval`.
- **Exact arithmetic.** The search uses fractions, so 0.4 × 2 + 0.6 × 82 is exactly 50, not 49.999….
- **Exact quotes.** The AI returns quotes and code finds them in your text. A quote that is not there word for word is rejected. Only line breaks and repeated spaces are ignored.
- **Two readings must agree.** The rules are translated up to three times, until two versions give every student the same result. If no two agree, the finding is not shown as fact. Calls to one model are repeats, not independent proof.
- **Fresh re-check.** The calls that check a rewrite never see the old text, and two of them must agree. If the first rewrite fails, the second try is told why.

At the end you can copy the corrected rules and a change memo, which lists what changed and who pays. If you say a result is intended, you can copy a note that tells students so. A student can copy a short, polite question for their teacher instead.

No rules at hand? The paste screen has a few short ones that we made up. They go through the same live check as your own.

### Who pays

Every fix to a rule changes other people's grades. So when the rules put one student above another in a way you did not mean, the app offers two fixes: lower the student who gets too much, or raise the student who gets too little.

For each fix, it runs the same 2,000 invented students through the old rules and the new ones, in your browser. It shows how many gain, how many lose, and by how much. Students it cannot compare are counted too. You choose.

*Invented students, including some edge cases. Not a prediction about your class.*

### What it looks for

| Finding | Meaning |
|---|---|
| The rule fails its own example | The worked example and the rule give different answers |
| The rule leaves something out | Only the example settles it |
| Worse conduct, higher mark | A less responsible student does better |
| Better work, lower grade | One thing improves and the grade falls |
| One student, two grades | The wording supports two results |

## Set it up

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

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app on your machine |
| `npm test` | Runs the unit tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks code style |
| `npm run build` | Makes the production build |

The evaluation commands are in [`eval/README.md`](eval/README.md). Some of them call the AI and cost money.

## Deploy to Vercel

1. In Vercel, choose **Add New**, then **Project**, and import this repository. Keep the Next.js defaults.
2. Under **Environment Variables**, add `OPENROUTER_API_KEY`. Do not give it a `NEXT_PUBLIC_` name, because that would send it to every visitor.
3. Before you share the link, give the key a hard spending limit in the [OpenRouter key settings](https://openrouter.ai/settings/keys). This is the hard stop on cost.
4. Choose **Deploy**.
5. In the project, open **Firewall**, choose **Configure**, then **New Rule**. Match request paths that start with `/api/`, set the action to **Rate Limit**, and pick a number of requests per IP address. Publish the rule. Vercel's Hobby plan [includes one rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).
6. Open `/api/health` on the live site. It says whether the key is present and the model can be reached. It never prints the key.
7. Paste a short policy on the live site and check that a result comes back.

If you change an environment variable later, redeploy. Old deployments keep the old value.

## Results

Every published number comes from a file in [`evidence/results/`](evidence/results/). The app's "How it works" page reads those files when it is built. A test with no file shows "Not run yet".

**Test C, the calculation.** Two calculators, written separately, gave the same answer for all 160,620 results on 2,000 random policies. This tests the calculation, not whether the AI reads a policy correctly. It is the final run: earlier runs found bugs on both sides, and we fixed them first. In the small policies, where the second calculator tried every student, the search left 3 problems out. In all 3 the list was already full, because the app shows three findings at most. The file is [`test-c.json`](evidence/results/test-c.json).

The three samples of real rules were chosen because they show a problem. They say nothing about how common such problems are.

Test A uses 20 published school policies, each with a worked example of its own. The selection rule was written before the search, in [`eval/schools/RULE.md`](eval/schools/RULE.md). We keep the schools' word-for-word texts out of this public repository. The links are in [`eval/schools/sources.json`](eval/schools/sources.json), so test A cannot be rerun from a fresh clone without collecting the texts again. 8 of the 20 are grade-point calculations, so this is not a survey of schools either.

### Why not just ask a chatbot?

You can ask a chatbot. In our earlier scripts, which are not in this repository, a plain AI that was asked the right question tied with our method at finding these problems. Grade Appeal adds what comes next. It runs the same invented students through the old and new rules and shows who gains and who loses. Code does the sums with exact fractions and shows every step. A quote that isn't word for word in the policy is rejected. We have not measured how well a chatbot does these three things.

## Limits

> **What this cannot verify**
>
> - The AI can misread a rule, so the exact words and sums are always shown.
> - "Nothing found" does not mean a policy is fair.
> - Rules that depend on a teacher's judgement are listed, not checked.

- It cannot check rules that depend on judgement, such as "at the teacher's discretion", prior arrangements, or grading on a curve. It says so and shows the sentence.
- Letter-grade course policies are weak in the full search. For those, the self-exam does most of the work, and it needs a worked example in the policy.
- English text only, up to 12,000 characters. PDF, Word and text files are opened in the browser. From a long file, only the parts about marks are kept. Photos and scans can't be read.

## Responsible use

- A finding means "this text supports this result". It does not mean that a school or a teacher is unfair.
- The teacher decides what the rule should say. The app never picks the meaning.
- Do not use it to decide a real student's grade or a real appeal.
- Do not paste names or student records. They are not needed.
- The app has no accounts and no database. Pasted text goes to OpenRouter and to the company hosting the model. Our server does not store it. If you mark a result as intended, only your own browser remembers that.
- A visitor can use their own OpenRouter key instead of the site's. It stays in that tab's memory, goes with their own checks through our server to OpenRouter, and is never saved or logged.

## Related work

These came before us, and we are glad to point to them:

- [PolicyStrike](https://github.com/anuragabhay904-gif/PolicyStrike) tests refund policies against invented abuse cases, with AI reading the policy and code making the decision.
- [This research prototype](https://arxiv.org/abs/2503.17339) uses natural language and a small planning language to expose loopholes in tax law.
- [GradeScript](https://github.com/vrun-systems26/GradeScript) is a language for writing grading policies.

## How this was made

The code was written with AI assistance (Claude Code). The app itself calls DeepSeek V4.1 Flash through OpenRouter, with Amazon Ergo as backup. It is built with Next.js, React, Tailwind CSS and Zod.

## Licence

[MIT](LICENSE)
