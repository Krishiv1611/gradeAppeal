import { describe, expect, it } from "vitest";
import { classify, findRefusals, splitSentences } from "./coverage";
import { prepare } from "./spans";

const refusals = (text: string) => findRefusals(splitSentences(prepare(text)));

describe("splitSentences", () => {
  it("splits on stops and lines, not on e.g. or list numbers", () => {
    const text = "Late work, e.g. an essay, loses 10%. Is it fair?\n\n2. Bring a pen\n- No phones";
    expect(splitSentences(prepare(text)).map((s) => s.quote)).toEqual([
      "Late work, e.g. an essay, loses 10%.", "Is it fair?", "2. Bring a pen", "No phones",
    ]);
  });
});

it("does not cut a sentence where a PDF wraps the line", () => {
  const text = "Late work loses ten points for every\nday it is late.\n90 - 100 A\n80 - 89 B";
  expect(splitSentences(prepare(text)).map((s) => s.quote)).toEqual([
    "Late work loses ten points for every\nday it is late.", "90 - 100 A", "80 - 89 B",
  ]);
});

it("keeps a used rule checked when the scenario settles its exception", () => {
  const source = prepare("Work is refused from day three unless prior arrangements were made.");
  const all = splitSentences(source);
  expect(classify(all, all, findRefusals(all), "unread")).toMatchObject([{ status: "checked", why: "Checked for a student without any such arrangement." }]);
  expect(classify(all, [], findRefusals(all), "unread")).toMatchObject([{ status: "not_checked" }]);
});

describe("findRefusals", () => {
  it.each([
    ["Late work is accepted at the teacher's discretion.", false],
    ["Extensions are decided on a case-by-case basis.", false],
    ["Late work needs prior arrangement.", false],
    ["You must meet all hurdle requirements to pass.", false],
    ["Final grades are curved.", true],
    ["An A is one standard deviation above the mean.", true],
  ])("refuses %j", (text, blocks) => expect(refusals(text)).toMatchObject([{ blocks }]));

  it.each(["There is no curve in this course.", "The exam is a hurdle: you need 40 marks.", "Late work loses 10%."])(
    "accepts %j",
    (text) => expect(refusals(text)).toEqual([]),
  );
});

it("calls a sentence checked only with evidence, and a gap wins", () => {
  const source = prepare("Late work loses 10%. Exams are worth 40%. Bring a pen. Late work may be refused at my discretion.");
  const all = splitSentences(source);
  const [first, , , fourth] = all;
  if (!first || !fourth) throw new Error("split failed");
  const list = classify(all, [first, fourth], [{ span: fourth, why: "judgement" }], "unread");
  expect(list.map((s) => [s.status, s.why])).toEqual([
    ["checked", undefined], ["not_checked", "unread"], ["not_a_rule", undefined], ["not_checked", "judgement"],
  ]);
});
