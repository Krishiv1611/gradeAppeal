# UK policy sample

- **Source:** Quality Manual, "Penalties for late submission of assessed work", University of Nottingham
- **URL:** https://www.nottingham.ac.uk/qualitymanual/assessment-awards-and-deg-classification/pol-penalties-for-late-submission.aspx
- **Retrieved:** 2026-12-25. The page says it was last modified on 28 April 2025.
- **Place on the page:** section 2.3, "Penalties for coursework submitted late". It is a web page, so there are no page numbers. The section is folded shut until you click it.

The university's name stays in this file. It must not appear in the app. The text we use does not contain it.

## What it says

1. "A deduction of five percentage points i.e. 5% of the maximum possible mark (100%) shall be imposed upon expiry of the deadline, and an additional 5% per subsequent 24 hour period"
2. "For example, an original mark of 67% would be successively reduced to 62%, 57%, 52%, 47% etc."
3. Two paragraphs after the first: "A deduction of 5% of the actual mark achieved will be imposed upon expiry of the deadline, and an additional 5% per subsequent 24 hour period"
4. "The standard penalties are intended to be very easy to understand"

## Does the claim hold?

Yes. For a mark of 67 after four deductions:

- 5% of the maximum: 67 - 4 × 5 = **47**, which is also the page's own fourth step
- 5% of the mark achieved: 4 × 0.05 × 67 = 13.4, and 67 - 13.4 = **53.6**

We looked at the page's HTML. All these paragraphs sit in one section, with nothing saying that one is for a different campus or kind of work.

## Where a careful reader could push back

- **The page's own example uses the first way.** So a reader can argue the first way wins. The later paragraph is still there and says something else. The app prints this under the finding. It also means the typed policy does not list the example as a test, because the test would silently drop the second paragraph.
- "An additional 5%" could mean 5% of the already reduced mark. That gives 54.57 instead of 53.6. We take it from the original mark and say so.
- The two ways agree when the mark is 100.
- Departments can set other penalties, so a real course may differ.

Say "this text supports two results", never "the university gets it wrong".

## Encoding

- The whole of section 2.3 is used. Non-breaking spaces are plain spaces.
- "Deductions" counts how many times 5% has come off, because weekends and closure days do not count.
- The finding is shown for the student in the page's own example (67, fourth deduction). `searchPolicy` worked out both marks.
