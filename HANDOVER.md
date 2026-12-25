# Handover

For Tushar, 26 December 2026, 00:25 am IST. **Submit by 2:45 am. The hard deadline is 3:30 am.**

Live site: https://grade-appeal.vercel.app. Every push to `main` deploys it. Everything below is on `main`. Pull before you push.

## Where things stand

**Working on the live site**

- The opening, the four prepared samples, "Who pays for the fix?", every day shown after a fix, and `/how`.
- **Paste my own:** live checks and live fixes.
- **New:** change the student and watch the mark. Open a PDF, Word or text file. Save a report as PDF. Email the student's question. Use your own OpenRouter key.
- 518 unit tests, types and the build pass, here and on GitHub for every push.
- Test C: two separately written engines agreed on all 160,620 results. That tests the calculation, not whether the AI reads a policy correctly.

**The AI is DeepSeek V4.1 Flash on its host's fast tier, with Amazon Ergo as backup**, both through OpenRouter. The settings are in `lib/ai/models.ts`. No live test has needed the backup so far.

The three example buttons and both fixes, on the live site:

| Setup | Passed | Checks | Fixes |
|---|---|---|---|
| DeepSeek V4.1 Flash, fast tier | 20 of 20, four rounds | 6 to 12 s | 8 to 29 s |
| Mistral 5 Flash | 9 of 10, two rounds. It once missed "Two meanings" | 13 to 23 s | 25 to 48 s |

The prompts were developed on these texts, so this is not an accuracy result. To rerun it, with no key: `npx tsx eval/live-site.ts`. It counts towards the limit of 10 checks per person in 10 minutes.

**Why live fixes failed earlier.** Calls went to the host's slow queueing tiers and timed out. And one fresh reader that slipped threw out a good fix. Now three read and two must agree, and the second try is told why the first failed.

## Left to do, in order

### 1. Top up the OpenRouter key now (5 min)

- **The live site and our tests share one key, and it has about $0.73 left.** That is roughly 50 short checks. When it runs out, judges can't check their own rules. The samples would still work.
- Better: make a new key only for Vercel, with a hard limit that covers judging, 26 to 31 December. Set it as `OPENROUTER_API_KEY` in Vercel, redeploy, and keep the old one for tests.
- A short rule costs a cent or two to check. A full-course policy costs about 5 to 10 cents.
- Consider a rate limit on `/api/*` in Vercel's firewall.

### 2. Decide on test B (by 1:00)

It hides 40 made-up policies, 30 with a planted problem. **It has not been finished, so there is no result to quote.**

- In an unfinished run on DeepSeek it got through 10 rules and found 5 of 10 planted problems. After that, the limit on the AI's answer was raised, because another long policy we tried had hit it.
- A second run at 00:20 on DeepSeek, capped at $1, spent $0.95 of the shared key and did not finish either. The cap cut calls inside checks, so its totals are not a result. It is saved as `evidence/results/test-b.partial.json`, and the README says so.
- In the same hour `eval/live-site.ts` passed 4 of 5: "Two meanings" was found, but shown as unsure because no two readings agreed.
- All 40 with their fixes would cost about $5, so it needs more credit, on the test key: `npx tsx eval/test-b.ts --max-usd 6 --at-once 5`
- If it finishes, commit `evidence/results/test-b.json`, misses included. `/how` then shows it by itself. Say in the text that an earlier run was started and stopped.
- **If not, delete the "Hidden formulas" line in `media/devpost.md`.**

### 3. Try it on a real phone, then freeze the code (by 1:15)

Only tested in a phone-sized window so far. Try: a sample from start to finish, the sliders, opening a PDF, saving a report, and one policy nobody has tried. Note one real mistake it makes.

### 4. Fill in `media/devpost.md`

Find every gap with `grep -n PLACEHOLDER media/devpost.md`:

- Team names, and what each person did
- Reused code from earlier projects, or "none"
- Confirm the line about AI-written code
- A teacher's words with permission, or delete that line
- The video link, in two places

### 5. Video and screenshots

Parked at Krishiv's request, not cancelled. The script is `media/video-script.md`, and shots 12 and 13 still have gaps. The five screenshots are listed in `media/devpost.md`. It needs about an hour, so start by 1:15. Show no school names, including in the address bar.

### 6. Submit (by 2:45)

Work through `media/checklist.md`. Open the site, the repo and the video signed out, on a phone. Everyone must be a student, of legal age and on the Devpost entry.

## Never say

- "First", "only", or "better than ChatGPT". Our own earlier test was a tie at finding problems.
- That schools can use it without a legal review, or that no student data can ever reach the AI. Someone could paste a name.

## Running it

```
npm ci
npm run dev
```

Copy `.env.example` to `.env.local` and add a key. Never commit that file.

Before each push:

```
npm run typecheck
npm test
npm run build
```

Commit every file you changed. One deploy failed because a commit was missing half of a change.

## Where things are

| Folder | What it does |
|---|---|
| `lib/contract/` | The shared types. The comments at the top settle the edge cases |
| `lib/engine/` | Works out marks, searches for problems, counts who pays. No AI |
| `lib/ai/` | Prompts, models, checks on what the AI returns |
| `components/opening/`, `components/check/` | The two main screens |
| `evidence/` | Samples, their sources, test results |
| `eval/` | Tests A, B and C, and the second engine |

`/check/states` shows every state of the check screen, and `/kit` shows the UI parts. Both work only in development.

## Known limits

- The AI can misread a rule, so the exact words and sums are always shown.
- Pressing "Run it live" can give a different result from the prepared sample.
- If a teacher fixes two problems, each fix was checked on its own, not together.
- Not tested with a real screen reader.
