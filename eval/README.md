# Tests

Run every command from the repo root. Each test writes one JSON file in `evidence/results/`. Any number we publish must come from there.

| | Command | Needs a key |
|---|---|---|
| A | `npx tsx eval/test-a.ts` | yes |
| B | `npx tsx eval/test-b.ts` | yes |
| C | `npx tsx eval/test-c.ts` | no |

The key is `ANTHROPIC_API_KEY`. Without it, A and B say so, exit with code 2 and write nothing.
The tests of the tests are part of `npm test`.

## A: the schools' own answers

`eval/schools/*.json` holds real policies that contain a worked example. We cut the example out, ask the app what the remaining rules give for that situation, and compare it with the answer the school printed.

- **Shows:** how often the app reaches an answer that nobody on the team wrote.
- **Doesn't show:** how common problems are in schools. The policies were picked because they contain an example, and **8 of the 20 are grade-point calculations**. This is not a balanced survey.
- **Hidden answers:** in some policies the stated answer also appears outside the example, so hiding the example doesn't fully hide it. The script detects this for every policy, records `answerAppearsElsewhere`, and reports the results with and without those policies. Quote both.
- **Comparing:** `82%` and `82` are the same, and so are `41/50` and `41`. A computed number may have more decimals than the school printed, but must round to it. Letters must match exactly. Anything code can't compare fairly is `uncompared`, which is not a match.
- **By hand:** every case that isn't a match gets a blank `label`. Someone must read the policy and write `disagreement`, `rule leaves something out` or `our error`. Publish all three counts. The script won't overwrite labels unless you pass `--force`.
- Whoever tunes the prompts must not open `eval/schools/`. The script prints ids and counts only.

## B: hidden formulas

`eval/hidden/rules.ts` holds 40 grading rules: 30 with one known problem and 10 clean. `render.ts` turns each into syllabus prose. The app sees only the prose. We count the problems it found, missed and wrongly reported.

- **Shows:** whether the shipped app finds known kinds of problem when it starts from prose.
- **Doesn't show:** how it copes with real, messy policies. **The prose is written by templates, not by an AI**, so it is more regular than real writing.
- **Scoring:** by kind of problem. The right kind reported for the wrong reason would count as found, so the results file keeps every finding in full.
- The answer key is checked too: `rules.test.ts` tries the students of each rule and confirms that it has the planted problem and no other. It tries every second mark for two-part courses, and every fifth for three-part ones.
- The project plan quotes an earlier measurement that used syllabuses written by a different AI. It came from earlier scripts that aren't in this repo. B is not a repeat of it.

## C: the second engine

`eval/second-engine/` is a second evaluator for the policy language, written from `lib/contract` without reading `lib/engine`. It compiles rules to a small stack machine and has its own exact fractions. Test C runs both on 2,000 random policies.

1. Both must give the same mark, the same pass or fail, and the same "the rules don't say".
2. Every finding from the search is worked out again from its students alone.
3. On policies with at most 4,000 possible students, the second engine tries all of them and lists any kind of problem the search didn't report.

- **Shows:** that the arithmetic and the findings don't depend on one piece of code.
- **Doesn't show:** that the AI reads a policy correctly. No AI is involved. It also can't catch a mistake that both engines make, such as a shared misreading of the contract.
- Where the contract is silent (gaps inside and/or, rounding below zero, a known mark with an unknown pass or fail), a difference is listed as `unwritten_rule`, not hidden.
- The same seed gives the same policies: `--seed`, `--policies` and `--students` change the run.
- It exits with code 1 if the engines disagree, a finding isn't confirmed, or a search wrongly claims to be exhaustive.
