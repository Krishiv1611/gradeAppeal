# Handbook sample

- **Source:** ECHS Grading Handbook 2025-2026, Tyler ISD (Texas), 26 pages
- **URL:** https://core-docs.s3.amazonaws.com/documents/asset/uploaded_file/1537/Tyler_ISD/2302889/ECHS_Grading_Handbook.pdf
- **Retrieved:** 2026-12-25
- **Pages:** 18 for the late-work rules and 21 for the grading scale (the printed number and the PDF page number are the same). The rules are in the section "Make-Up Work and Late Projects – Grading Penalties"
- **Checked:** the extracted text was compared with the page as shown in a browser

The school name stays in this file. It must not appear in the app.

## What it says

| Student | Exact words | A 100-mark homework, two days late |
|---|---|---|
| Came to class | "Fifty (50) is the maximum grade for work that is submitted two days late." | 50 at most |
| Skipped, no excuse | "The grade for late work after an unexcused absence shall be 70 percent of the original score." | 70 |
| Suspended | "Make-up work from absences due to suspension do not incur a penalty as long as completed within the allotted time allowed." | 100 |

The 50 limit is for students who came to class: "Late assignments apply to students that attend class but did not submit the assignment on or before the assignment deadline or due date."

**From the third day:** "Work will not be accepted late starting the third day unless prior arrangements have been made with the teacher." So a perfect homework three days late gives: came to class, not accepted. Skipped, 70. Suspended, 100.

**Grading scale, page 21:** "90 – 100 A", "80 – 89 B", "70 – 79 C", "Below 70 F".

**Passing, page 21:** "Progress Report and report card grades of 70 or greater indicate that a student is meeting the required state and local passing standard." So A, B and C pass and F does not. This sentence is about report grades, not about one homework.

## Does the claim hold?

Yes, with the four conditions the app prints: the work earns 100, the teacher accepts the make-up work, the make-up window is open, and there was no prior arrangement.

- **Teacher accepts it.** "Make up work of daily assignments will be at teacher discretion". Page 17 says graded homework "will be recorded as a daily grade", so this does apply to homework. A teacher could refuse the work of the two absent students.
- **Window is open.** Students get "at least three calendar days" after returning for each day missed. For "excessive unexcused absences" the principal decides.
- **No prior arrangement.** This exception is written for work from the third day on.

## Where a careful reader could push back

- "Two days late" is written only for students who came to class. For the other two we use two days after the original due date.
- Someone could say work handed in inside the make-up window is not "late work", so the 70 percent rule does not apply. No penalty is then stated, and skipping still beats attending.
- Someone could say a student who skipped and then came back also "attends class", so the 50 limit applies too. We think the sentence is separating the two groups, because the paragraph before it sets a rule for unexcused absence.
- Full credit after a suspension may be deliberate. Page 14 says "The academic grade should not reflect discipline." Lean on *skipped beats attended*.
- The order of responsibility (came to class, skipped, suspended) is ours, not the handbook's.
- Page 14 lets each teacher publish their own late-work policy, so a real class may differ.

## Changes made to the text

`evidence/samples/handbook.txt` has the whole late-work section, then the scale and the two sentences on passing from page 21. These are the only changes: the line "Policy EIA (LOCAL)" is left out, line breaks inside paragraphs are joined, and the PDF's special hyphen (U+2010) is a plain hyphen.
"time allowed" is printed with almost no gap on the page. The PDF's own text has the space.

## Encoding choices

- From the third day the work of a student who came to class is `not_accepted`. The section does not say what goes in the gradebook, so we never call it zero.
- The scale has whole numbers only, so a mark like 89.5 is treated as below 90. The handbook does not say.
- Excused absences are left out, because the section never says what mark that work earns.
- The marks come from `searchPolicy`. Rebuild with `npx tsx evidence/samples/build.ts`.

## The two prepared fixes

We wrote both. They are not AI runs and not the school's words. `build.ts` refuses to save them unless `compareRepair` passes, and it also checks every whole mark from 0 to 100 on every day from 0 to 10.

- **Lower the student who skipped:** the 70 percent stays, with a limit of 50 at two days late and refusal from the third day, "even if make-up time remains". This takes back part of the handbook's make-up window for unexcused absence.
- **Raise the student who came to class:** "Seventy (70) is also the maximum grade for work submitted two or more days late." This means late work is accepted with no last day.

Neither one changes the suspended student, who still gets 100.
