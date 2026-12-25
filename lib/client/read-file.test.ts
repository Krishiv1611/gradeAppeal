import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readFile } from "./read-file";
import { trusted, Unreadable } from "./read-photo";

describe("opening a file", () => {
  it("keeps the words of a text file, and doesn't call them a picture", async () => {
    const text = readFileSync("evidence/samples/own-example.txt", "utf8");
    const read = await readFile(new File([text], "rules.txt", { type: "text/plain" }));
    expect(read).toMatchObject({ ok: true, pictures: undefined });
    expect(read.ok && read.text).toContain("your A will become a C.");
  });

  it("says which files it can open", async () => {
    expect(await readFile(new File(["x"], "marks.xlsx"))).toMatchObject({ ok: false, why: expect.stringContaining("photos, PDF, Word") });
  });
});

describe("words read from a picture", () => {
  const page = (confidence: number, text = "Late work loses 10 points a day.") => ({ confidence, text });

  it("keeps a page the reader was sure of, and refuses one it guessed", () => {
    expect(trusted([page(92)])).toContain("loses 10 points");
    expect(() => trusted([page(60)])).toThrow(Unreadable);
  });

  it("lets a long clear page outweigh a smudge, but not the other way round", () => {
    expect(trusted([page(92, "clear ".repeat(50)), page(20, "~")])).toContain("clear");
    expect(() => trusted([page(92, "ok"), page(40, "smudge ".repeat(50))])).toThrow(Unreadable);
  });

  it("leaves empty pages to the check for almost no text", () => {
    expect(trusted([page(0, "")])).toBe("");
  });
});
