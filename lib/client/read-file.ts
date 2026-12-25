/**
 * Opens a PDF, Word or text file, or a photo of a page, in the browser. The file itself
 * is never uploaded. The readers are large, so each loads only when someone needs it.
 */
import { MAX_POLICY_CHARS } from "@/lib/contract";
import { blankPage, drawPhoto, LONG_SIDE, readPages, Unreadable } from "./read-photo";

export const FILE_TYPES = ".pdf,.docx,.txt,.md,image/*";
const MAX_BYTES = 20_000_000;
const MIN_CHARS = 40;
/** A scan is read as pictures, which is slow, so only its first pages are. */
const SCAN_PAGES = 5;

export type FileText =
  | {
      ok: true;
      text: string;
      /** Set when only the parts about grades were kept. */
      from?: number;
      /** Set when the words were read from pictures of pages, so some of them may be wrong. */
      pictures?: { read: number; of: number };
    }
  | { ok: false; why: string };

export async function readFile(file: File): Promise<FileText> {
  if (file.size > MAX_BYTES) return { ok: false, why: "That file is over 20 MB. Paste the part about grades instead." };
  const kind = file.name.toLowerCase().split(".").pop() ?? "";
  // Some computers don't know an iPhone photo by its type.
  const photo = file.type.startsWith("image/") || /^hei[cf]$/.test(kind);
  try {
    let raw =
      kind === "pdf" ? await fromPdf(file) : kind === "docx" ? await fromWord(file) : kind === "txt" || kind === "md" ? await file.text() : photo ? "" : null;
    if (raw === null) return { ok: false, why: "We can open photos, PDF, Word (.docx) and text files." };
    let pictures: { read: number; of: number } | undefined;
    if (photo || (kind === "pdf" && tidy(raw).length < MIN_CHARS)) {
      const { pages, of } = photo ? { pages: [await drawPhoto(file)], of: 1 } : await drawScan(file);
      raw = await readPages(pages);
      pictures = { read: pages.length, of };
    }
    const text = tidy(raw);
    if (text.length < MIN_CHARS) return { ok: false, why: "We found almost no text in that file. Type or paste the rules instead." };
    if (text.length <= MAX_POLICY_CHARS) return { ok: true, text, pictures };
    const part = gradingPart(text);
    return part === ""
      ? { ok: false, why: "That file is long, and we couldn't find the part about grades. Paste that part instead." }
      : { ok: true, text: part, from: text.length, pictures };
  } catch (error) {
    return { ok: false, why: error instanceof Unreadable ? error.message : "We couldn't open that file. Paste the rules instead." };
  }
}

async function openPdf(file: File) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  return { task, doc: await task.promise };
}

/** A scanned PDF holds pictures of its pages and no words. */
async function drawScan(file: File): Promise<{ pages: HTMLCanvasElement[]; of: number }> {
  const { task, doc } = await openPdf(file);
  const pages: HTMLCanvasElement[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, SCAN_PAGES); n += 1) {
    const page = await doc.getPage(n);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(width, height) });
    const canvas = blankPage(viewport.width, viewport.height);
    await page.render({ canvas, viewport }).promise;
    pages.push(canvas);
  }
  const of = doc.numPages;
  await task.destroy();
  return { pages, of };
}

async function fromPdf(file: File): Promise<string> {
  const { task, doc } = await openPdf(file);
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
