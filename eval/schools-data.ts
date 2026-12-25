/** Loads eval/schools/*.json for test A, except sources.json, which is only an index. Never prints any of it. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { z } from "zod";
import { cut, prepare, type Range } from "../lib/ai/spans";
import { appearsIn } from "./compare-answers";

export const SCHOOLS_DIR = "eval/schools";

const SchoolSchema = z.object({
  id: z.string().min(1),
  sourceUrl: z.string().min(1),
  retrievedAt: z.string().min(1),
  text: z.string().min(1),
  exampleQuote: z.string().min(1),
  situation: z.string().min(1),
  statedAnswer: z.string().min(1),
});
export type School = z.infer<typeof SchoolSchema>;
export type Rejected = { file: string; id?: string; why: string };

export function loadSchools(dir = SCHOOLS_DIR): { schools: School[]; rejected: Rejected[] } {
  const schools: School[] = [];
  const rejected: Rejected[] = [];
  for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "sources.json").sort() : []) {
    let entries: unknown[];
    try { entries = [JSON.parse(readFileSync(`${dir}/${file}`, "utf8"))].flat(); } catch {
      rejected.push({ file, why: "not valid JSON" });
      continue;
    }
    for (const entry of entries) {
      const parsed = SchoolSchema.safeParse(entry);
      if (!parsed.success) {
        rejected.push({ file, why: `missing or wrong fields: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}` });
        continue;
      }
      const s = parsed.data;
      const why = s.text.indexOf(s.exampleQuote) < 0 ? "exampleQuote is not in the text, character for character"
        : s.text.indexOf(s.exampleQuote) !== s.text.lastIndexOf(s.exampleQuote) ? "exampleQuote is in the text more than once"
          : !s.exampleQuote.includes(s.statedAnswer) ? "statedAnswer is not in exampleQuote, character for character"
            : schools.some((o) => o.id === s.id) ? "this id is used twice" : null;
      if (why) rejected.push({ file, id: s.id, why });
      else schools.push(s);
    }
  }
  return { schools, rejected };
}

/** This example, and any other listed example from the same page: it could give the answer away. */
export function hiddenRanges(s: School, all: School[]): Range[] {
  return all.filter((o) => o.sourceUrl === s.sourceUrl || o.text === s.text).flatMap((o) => {
    const start = s.text.indexOf(o.exampleQuote);
    return start < 0 ? [] : [{ start, end: start + o.exampleQuote.length }];
  });
}

/** Hiding the example does not hide the answer: it is still in what the AI is shown. */
export const answerLeft = (s: School, all: School[]) => appearsIn(cut(prepare(s.text), hiddenRanges(s, all)), s.statedAnswer);
