# Results

**Every number we publish must come from a JSON file in this folder.** That covers the app, the README, the video and the submission.

- Only the scripts in `eval/` write these files. Don't edit a number by hand. The one thing a person fills in is `label` in `test-a.json`.
- If a file isn't here, that test hasn't been run. Say so, and don't quote a number for it.
- Each file has the date, the command and, where an AI was used, the model. Quote the date with the number.
- `*.partial.json` files are unfinished runs. Never give one as a score. If you mention one, say that it is unfinished.
- Publish the misses and disagreements along with the successes.
- The project plan mentions earlier measurements. They came from earlier scripts that aren't in this repo, so they aren't recorded here and this repo can't reproduce them.

| File | Written by |
|---|---|
| `test-a.json` | `npx tsx eval/test-a.ts --claude-code` |
| `test-b.json` | `npx tsx eval/test-b.ts`. Not finished yet, so there is only `test-b.partial.json` |
| `versus-plain.json` | `npx tsx eval/versus-plain.ts` |
| `injection.json` | `npx tsx eval/injection.ts` |
| `test-c.json` | `npx tsx eval/test-c.ts` |
| `test-c-repeat.json` | `npx tsx eval/test-c.ts --sum` with the result files of the repeat runs. It adds up four more runs of test C with other seeds |
| `samples.json` | `npx tsx eval/samples.ts`. The numbers the prepared samples show, worked out again by the second engine |

In the first try of the repeat, 2 of the 68,014 printed sums were wrong, because a very small number was printed as 0 in the working. We fixed that and ran all four seeds again, so `test-c-repeat.json` shows only the second try.
