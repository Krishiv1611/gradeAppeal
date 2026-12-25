/**
 * Reads photos and scans of a page in the browser. The picture is never uploaded:
 * only the reader's own files are downloaded, from its public CDN.
 */

/** Says what went wrong, in words for the visitor. */
export class Unreadable extends Error {}

/** Every page is drawn at this size. Small pictures read better enlarged, and larger ones only make a phone slower. */
export const LONG_SIDE = 2_200;
const GIVE_UP_AFTER_MS = 60_000;
/**
 * The reader's own certainty, out of 100. Set by trying one handout in different states: clear, tilted, soft and
 * small pictures scored 89 or more. A page half in shadow scored 82, and a quarter of its words were lost.
 */
const SURE_ENOUGH = 85;

/** A white page: see-through pictures would come out black. */
export function blankPage(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no canvas");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function drawPhoto(file: File): Promise<HTMLCanvasElement> {
  // Phones store a turned photo lying down, with a note that says which way is up.
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Unreadable("This browser can't open that kind of picture. Save it as a JPG or PNG, or open a screenshot of it.");
  });
  const scale = LONG_SIDE / Math.max(photo.width, photo.height);
  const page = blankPage(photo.width * scale, photo.height * scale);
  page.getContext("2d")?.drawImage(photo, 0, 0, page.width, page.height);
  photo.close();
  return page;
}

export async function readPages(pages: HTMLCanvasElement[]): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const notLoaded = new Unreadable("The photo reader didn't load. Check your connection, or type or paste the rules instead.");
  let fail: (why: Unreadable) => void = () => {};
  const failed = new Promise<never>((_, reject) => { fail = reject; });
  const timer = setTimeout(
    () => fail(new Unreadable("Reading that took more than a minute, so we stopped. Try a photo of only the part about grades, or type it instead.")),
    GIVE_UP_AFTER_MS,
  );
  // If its English data can't be downloaded, the reader says so only here and never starts.
  const starting = createWorker("eng", undefined, { errorHandler: () => fail(notLoaded) });
  const reading = (async () => {
    const reader = await starting.catch(() => { throw notLoaded; });
    // Method 2 judges light and dark bit by bit across the page, so uneven light costs fewer numbers.
    await reader.setParameters({ thresholding_method: "2" });
    const read: { text: string; confidence: number }[] = [];
    for (const page of pages) read.push((await reader.recognize(page, { rotateAuto: true })).data);
    return trusted(read);
  })();
  try {
    return await Promise.race([reading, failed]);
  } finally {
    clearTimeout(timer);
    void starting.then((reader) => reader.terminate(), () => {});
  }
}

/** The words of all pages, or a clear no if the reader was mostly guessing. Longer pages count for more. */
export function trusted(pages: { text: string; confidence: number }[]): string {
  const letters = pages.reduce((sum, page) => sum + page.text.length, 0);
  const sure = pages.reduce((sum, page) => sum + page.confidence * page.text.length, 0) / letters;
  if (sure < SURE_ENOUGH) {
    throw new Unreadable("We couldn't read that picture well enough to trust it. Try again in good light, flat and from straight above, or type the rules instead.");
  }
  return pages.map((page) => page.text).join("\n\n");
}
