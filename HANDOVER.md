# Handover

Written for Krishiv, 25 December 2026, about 11:45 pm IST. Submit by 2:45 am. The hard deadline is 3:30 am.

Live site: https://grade-appeal.vercel.app. Every push to `main` deploys it.

## Where things stand

**Done**

- Opening page, check screen, "Who pays for the fix?", all days shown after a fix, live example buttons, note for students, change memo, `/how`.
- Four prepared samples. They open without an AI call, so they work even if the key runs out.
- Test C: two separately written engines agreed on all 160,620 results. This tests the calculation, not whether the AI reads a policy correctly.
- 506 unit tests pass and the types check.

**The AI model is DeepSeek V4.1 Flash on its host's fast tier, with Amazon Ergo as backup**, both through OpenRouter. The settings are in `lib/ai/models.ts`.

Live fixes failed on DeepSeek in 6 of 6 tries before 12:00. Two causes, both fixed:

- OpenRouter was sending calls to the host's slow queueing tiers, so they timed out.
- One fresh reader that slipped threw out a good fix. Now three read and two must agree, and the second try is told why the first failed.

The three example buttons and both fixes, on the live site after that:

| Setup | Passed | Checks | Fixes |
|---|---|---|---|
| Mistral 5 Flash | 9 of 10, two rounds. It once missed "Two meanings" | 13 to 23 s | 25 to 48 s |
| DeepSeek V4.1 Flash, fast tier | 15 of 15, three rounds | 6 to 11 s | 8 to 18 s |

These are the texts the prompts were developed on, so this is not an accuracy result. To rerun it, with no key needed: `npx tsx eval/live-site.ts`.

Visitors can also use their own OpenRouter key, under **Paste my own**.

**New at 00:30:** change the student and watch the mark, on every typed finding. Open a PDF, Word or text file. Save a report as PDF, or open the student's question in an email. Tests run on GitHub for every push.

**Test B has not been finished.** On DeepSeek, an unfinished run showed that a full-course policy costs about 5 to 10 cents to read, so all 40 with their fixes would cost about $5. In the 10 rules it got through, it found 5 of 10 planted problems. After that, the answer limit was raised for long policies, because another long policy we tried had hit it. An unfinished run is not a result: don't quote it, and don't leave out that it was started.

## Do these next, in order

### 1. Check the live site (5 min)

1. Open https://grade-appeal.vercel.app/api/health. It should say `"ok": true` and name DeepSeek V4.1 Flash. If it names another model, the latest commit isn't live yet, or `AI_MODEL` is set in Vercel.
2. On a phone, open **Paste my own** and press each of the three example buttons.

| Button | Should find |
|---|---|
| Late or absent? | Skipping gets 70, attending gets 50 |
| Rule against example | The rule gives 60, the example says 70 |
| Two meanings | An 80 that is four days late gets 60 or 64 |

3. On "Late or absent?", answer **No** and see whether both fixes come back.

If a button keeps failing, delete its entry in `components/check/live-examples.ts`.

**To switch models:** set `AI_MODEL` to `mistralai/mistral-5-flash` in Vercel and redeploy. No code change is needed. Then change the name in `README.md` and `media/devpost.md`.

### 2. Test the AI (20 min, needs the key)

```
npx tsx eval/final-setup.ts --max-usd 0.40
npx tsx eval/test-b.ts --max-usd 0.50
```

- `final-setup.ts` tries the samples, the fixes and the example buttons on the setup we ship.
- Test B hides 40 made-up grading rules, 30 with a planted problem, and counts what the app finds. It has never run against a real model. $0.50 may not cover it all. A run that stops early is saved as `test-b.partial.json`, which `/how` does not show.
- Commit the result files and publish the misses too.
- Test A needs 20 school policy texts that are deliberately not in this public repo. They are only on the laptop that collected them. Someone also has to label each mismatch by hand. Skip it if time is short.

### 3. Optional: turn the samples into real recorded runs

```
npx tsx lib/ai/record.ts --max-usd 0.50
```

Compare the results with `evidence/sources/` before committing. If a recording is wrong or worded worse, keep the prepared sample. Prepared samples are honestly labelled "Prepared in advance, not a live AI run", so this step can be skipped.

### 4. Fill in the text (15 min)

Find every gap:

```
grep -rnE "\[(PLACEHOLDER|MODEL)" README.md media
```

- `media/devpost.md`: video link, team names and roles, reused code, test B numbers, a teacher's words.
- If a test wasn't run, delete its line from the Devpost text and the video script.

### 5. Video, screenshots and Devpost

- The script is `media/video-script.md`. The five screenshots are listed in `media/devpost.md`.
- Show no school names, including in the address bar.
- Work through `media/checklist.md` before pressing submit.

## Things only the team can do

- Set a hard spending limit on the OpenRouter key used in Vercel. Use only `OPENROUTER_API_KEY` there: our privacy text says pasted text goes to OpenRouter.
- Consider a rate limit on `/api/*` in Vercel's firewall. The limit in the code is per server and resets on restart.
- Re-read handbook pages 18 and 21 against the sample. Links are in `evidence/sources/`.
- Show the site to one teacher and three people who haven't seen it.
- Confirm everyone is a student, of legal age, and added to the Devpost entry.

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
