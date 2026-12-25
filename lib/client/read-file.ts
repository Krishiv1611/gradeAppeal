/**
 * Opens a PDF, Word or text file in the browser. The file itself is never
 * uploaded. The readers are large, so each loads only when someone needs it.
 */
import { MAX_POLICY_CHARS } from "@/lib/contract";

export const FILE_TYPES = ".pdf,.docx,.txt,.md";
const MAX_BYTES = 20_000_000;

export type FileText =
  | { ok: true; text: string; /** Set when only the parts about grades were kept. */ from?: number }
  | { ok: false; why: string };

export async function readFile(file: File): Promise<FileText> {
  if (file.size > MAX_BYTES) return { ok: false, why: "That file is over 20 MB. Paste the part about grades instead." };
  const kind = file.name.toLowerCase().split(".").pop();
  try {
    const raw =
      kind === "pdf" ? await fromPdf(file) : kind === "docx" ? await fromWord(file) : kind === "txt" || kind === "md" ? await file.text() : null;
    if (raw === null) return { ok: false, why: "We can open PDF, Word (.docx) and text files." };
    const text = tidy(raw);
    if (text.length < 40) {
      return { ok: false, why: "We found almost no text in that file. If it is a scan, type or paste the rules instead." };
    }
    if (text.length <= MAX_POLICY_CHARS) return { ok: true, text };
    const part = gradingPart(text);
    return part === ""
      ? { ok: false, why: "That file is long, and we couldn't find the part about grades. Paste that part instead." }
      : { ok: true, text: part, from: text.length };
  } catch {
    return { ok: false, why: "We couldn't open that file. Paste the rules instead." };
  }
}

async function fromPdf(file: File): Promise<string> {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 300); n += 1) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    let page = "";
    let y: number | null = null;
    for (const item of items) {
      if (!("str" in item)) continue;
      const at = item.transform[5] as number;
      // A big step down the page is a new paragraph. A small one is the next line of the same.
      if (y !== null && Math.abs(at - y) > item.height * 1.7 && item.height > 0) page += "\n\n";
      page += item.str + (item.hasEOL ? "\n" : "");
      if (item.str.trim() !== "") y = at;
    }
    pages.push(page);
  }
  await task.destroy();
  return pages.join("\n\n");
}

async function fromWord(file: File): Promise<string> {
  const { default: mammoth } = await import("mammoth");
  return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
}

/** Lines broken in the middle of a sentence are joined. Blank lines stay. */
export function tidy(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/([a-z,;])\n(?=[a-z(])/g, "$1 ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const STRONG = /\b(?:late|penalt|unexcused|absen|make-?up|retake|resubmi|deduct|drop(?:ped|s)? the lowest|extra credit|grading scale|weighted?|zero)/i;
const WEAK = /\b(?:grad(?:e|es|ed|ing)|marks?|points?|percent|score|pass(?:ing)?|fail|exam|assignment|homework|attendance)\b|\d\s?%/gi;

/**
 * From a long file, the paragraphs that decide marks, in their own order and word
 * for word, up to the limit. The best ones are kept first. Nothing is rewritten.
 */
export function gradingPart(text: string, limit = MAX_POLICY_CHARS): string {
  const parts = text.split(/\n\n+/).flatMap((p) => (p.length > 3_000 ? (p.match(/[\s\S]{1,3000}(?:\n|$)/g) ?? [p.slice(0, 3_000)]) : [p]));
  const scored = parts.map((part, at) => {
    const weak = part.match(WEAK)?.length ?? 0;
    const strong = STRONG.test(part);
    return { part: part.trim(), at, score: (strong ? 4 : 0) + Math.min(weak, 6) + (/\d/.test(part) ? 1 : 0) };
  });
  const kept: typeof scored = [];
  let size = 0;
  for (const s of scored.filter((x) => x.score >= 4 && x.part.length > 20).sort((a, b) => b.score - a.score || a.at - b.at)) {
    if (size + s.part.length + 2 > limit) continue;
    kept.push(s);
    size += s.part.length + 2;
  }
  return kept.sort((a, b) => a.at - b.at).map((s) => s.part).join("\n\n");
}
