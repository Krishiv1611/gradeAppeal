import { tick, write } from "./handwriting";

/*
  One sheet of perfect homework. The drawing never depends on props: only the
  mark in the corner box does. The name line is blank on purpose.
*/
export const WORK = [
  write("3x + 4 = 19", 11, 43),
  write("3x = 15", 11, 58),
  write("x = 5", 11, 73),
  write("3^2 + 4^2 = 25", 11, 102),
  write("c = 5", 11, 117),
  // The right triangle the second question is about.
  "M86.6 119.2L86.2 142.4L106.8 142.1C100 134.4 93.4 126.8 86.6 119.2",
  "M86.3 138.2L90.4 138.1L90.5 142.2",
].join("");
export const TICKS = [tick(56, 72, 1.15), tick(56, 116, 1.15)].join("");
