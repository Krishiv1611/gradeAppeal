/**
 * A tiny single-stroke hand, drawn on a 7 x 11 box. Everything is computed once
 * from constants, so the same words always give exactly the same path.
 */
const GLYPHS: Record<string, string> = {
  "0": "M4 .5C1.5 .5 .6 3 .6 6C.6 9 1.8 11 3.6 11C5.8 11 7 9 6.8 5.5C6.6 2 5.6 .3 3.4 .8",
  "1": "M1.6 2.8L4 .5L3.6 11",
  "2": "M.8 2.8C1.4 .2 6 -.2 6 3C6 5.8 2 8.5 .6 10.8C2.5 10.2 4.5 10.6 6.6 10.6",
  "3": "M1 1.6C2.5 -.2 6 .2 5.8 2.8C5.6 4.6 3.6 5.2 2.6 5.3C5 5.2 6.6 6.4 6.3 8.4C6 11 2.4 11.8 .6 9.8",
  "4": "M4.6 .4L.6 7.4L7 7.1M5.2 4.4L4.8 11",
  "5": "M6.2 .6L1.8 .8L1.3 5C3 3.8 6.4 4.2 6.3 7.4C6.2 10.8 2.6 11.8 .6 9.9",
  "6": "M5.4 .4C2.6 1.8 .8 5 .8 7.8C.8 10.2 2.2 11.2 3.8 11C5.6 10.8 6.6 9.4 6.4 7.6C6.1 5 3 4.8 1.2 7.4",
  "8": "M5.8 2C4.6 -.2 1.2 .2 1.4 2.8C1.6 5 6.4 6 6.3 8.6C6.2 11.4 .8 11.6 .8 8.8C.8 6.2 5.8 4.8 5.8 2",
  "9": "M6 3C5.2 .2 1 .2 1 3.4C1 6.4 5.2 6.2 6 3C6 6 5.6 9 4.6 11",
  x: "M1 4.4C3 5 4 10.6 6.2 10.8M6 4.4C4.4 5.6 2.4 9.6 .8 11",
  c: "M5.8 5.4C4 3.6 1 5 1 8C1 11.2 3.8 11.4 6 10",
  "+": "M3.5 3.4L3.4 9.8M.4 6.7L6.6 6.4",
  "=": "M.6 5.2L6.4 4.9M.6 8.4L6.5 8.1",
  "*": "M1.2 4.2L5.8 9.4M5.8 4L1 9.6",
  "/": "M5.8 -.5L1 12",
};

/** The hand wobbles, but always in the same way. */
const WOBBLE = [0, 0.5, -0.4, 0.3, -0.6, 0.2, 0.6, -0.2];

function place(path: string, x: number, y: number, scale: number): string {
  return path.replace(
    /(-?\d*\.?\d+) (-?\d*\.?\d+)/g,
    (_, px: string, py: string) =>
      `${(x + Number(px) * scale).toFixed(2)} ${(y + Number(py) * scale).toFixed(2)}`,
  );
}

/** Write `words` with its top-left at (x, y). "^" makes the next glyph a superscript. */
export function write(words: string, x: number, y: number, scale = 1): string {
  let pen = x;
  let raised = false;
  let out = "";
  [...words].forEach((char, i) => {
    if (char === "^") {
      raised = true;
      return;
    }
    if (char === " ") {
      pen += 4.6 * scale;
      return;
    }
    const size = raised ? scale * 0.55 : scale;
    const top = raised ? y - 3 * scale : y + WOBBLE[(i + words.length) % WOBBLE.length] * scale;
    out += place(GLYPHS[char] ?? "", pen, top, size);
    pen += 8.8 * size;
    raised = false;
  });
  return out;
}

export const TICK = "M0 5.5C1.4 6.4 2.4 7.8 3.2 10C4.8 5.8 7.4 2.2 11 0";

export function tick(x: number, y: number, scale = 1): string {
  return place(TICK, x, y, scale);
}
