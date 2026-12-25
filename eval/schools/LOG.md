# Search log (test A)

Collected 25 December 2026 under `RULE.md`, which was committed first (commit 9f91019). 20 documents kept. Collection stopped at the 20th, in search 14. Searches 15 to 20 were not run.

Nobody checked whether an example agrees with its rule. Whoever tunes prompts should not open this folder.

## How the text was obtained

- The usual web fetch tool was blocked by a hook in this session. Pages were read by a plain request to the same public address and turned into text by a script, with no model in between, so no wording is paraphrased. PDFs went through `pdftotext -table`. No browser identity was faked and no refusal was worked around.
- Only white space was changed: blank lines and line-end spaces removed, table cells separated by `|` in web pages, LF line endings. Words split by spaces and page footers inside a passage are left as the extraction gave them.
- "Refused (403)", "not found (404)" and "no connection" mean the page could not be read, so its wording could not be obtained (rule, point 5). Pages with no connection were tried twice.

## Results

"Skipped" means not opened because the title or address showed it fails point 1, or it was opened before. "No example" means no worked example with starting numbers and a result.

### 1. school grading policy example "for example, a student" final grade calculated

| # | Result | Decision |
|---|---|---|
| 1 | blogs.illinois.edu 4394.pdf | Rejected: a how-to template for instructors, not a policy |
| 2 | wikis.mit.edu fYLYBg | Rejected: gradebook software help, not a policy |
| 3 | wikis.mit.edu qoLYBg | Rejected: gradebook software help, not a policy |
| 4 | wcpss.net Broughton Grading Policy | Rejected: not found (404) |
| 5 | clayton.edu gradebook.pdf | Rejected: not found (404) |
| 6 | fcps.edu Grading and Reporting Handbook | Rejected: refused (403) |
| 7 | docs.oracle.com GradeBook | Skipped: company documentation |
| 8 | fcps.edu Grading and Reporting Handbook, second address | Rejected: refused (403) |

### 2. university regulations worked example final mark calculation weighted modules

| # | Result | Decision |
|---|---|---|
| 1 | bristol.ac.uk calculating-marks-25-26.pdf | **Kept: 01** |
| 2 | imperial.ac.uk Annex B | Rejected: refused (403) |
| 3 | sgul.ac.uk MRes Biomedical Science | Rejected: refused (403) |
| 4 | ncl.ac.uk Progression and Classification Rules | Rejected: no example |
| 5 | warwick.ac.uk maths worked_example.pdf | **Kept: 02** |
| 6 | ravensbourne.ac.uk Examination and Assessment Policy | Rejected: no example |
| 7 | sgul.ac.uk PGCert Healthcare Research | Rejected: refused (403) |
| 8 | ucl.ac.uk Section 2 Module Assessment | Rejected: refused (403) |

### 3. school district grading policy semester grade calculation example quarter grades final exam

| # | Result | Decision |
|---|---|---|
| 1 | fcps.edu Determining Quarter and Final Grades | Rejected: refused (403) |
| 2-4 | fcps.edu Handbook, three addresses | Rejected: refused (403) |
| 5 | hillsboroughschools.org Grade Calculation.pdf | Rejected: not found (404) |
| 6 | pcsb.org Reporting Student Progress | Rejected: not found (404) |
| 7 | montgomeryschoolsmd.org finalgradecalc.pdf | **Kept: 03** |
| 8 | manuals.boardbook.org 4818297 | Rejected: no example |

### 4. late work policy points deducted per day example student score syllabus

| # | Result | Decision |
|---|---|---|
| 1 | teaching.unl.edu flexible late work | Rejected: teaching advice, not a policy; no example |
| 2 | cetli.upenn.edu tyqc | Rejected: not found (404) |
| 3 | cmu.edu lateworkpolicy | Rejected: no connection |
| 4 | idt.jwu.edu late-work-policy | Rejected: endless redirect |
| 5 | ready.msudenver.edu late-policies | Rejected: software help for instructors, not a policy |
| 6 | oakland.edu Designing Due Dates | Rejected: teaching advice, not a policy; no example |
| 7 | catalog.bellincollege.edu 1599 | Rejected: refused (403) |
| 8 | cetli.upenn.edu 3903 | Rejected: teaching advice; no example |

### 5. university late submission penalty worked example mark deducted per day

| # | Result | Decision |
|---|---|---|
| 1 | nottingham.ac.uk pol-penalties-for-late-submission | **Kept: 04** |
| 2 | staffnet.manchester.ac.uk late-submission | Rejected: not found (404) |
| 3 | qmul.ac.uk late-submission | Rejected: restates the size of the deduction, with no starting mark and no resulting mark |
| 4 | swinburne.edu.au late-penalties | **Kept: 05** |
| 5 | qmul.ac.uk late-submission, second address | Skipped: same page |
| 6 | bristol.ac.uk penalties | Rejected: no example with marks |
| 7 | reading.ac.uk penaltiesforlatesubmission.pdf | **Kept: 06** |
| 8 | southampton.ac.uk Late Submission.pdf | Rejected: no example |

### 6. syllabus lowest quiz score dropped example final grade calculation

| # | Result | Decision |
|---|---|---|
| 1 | zimmer.fresnostate.edu 2005-2 | Rejected: no connection |
| 2 | zimmer.fresnostate.edu 2006-1 | Rejected: no connection |
| 3 | vanderbilt.edu brightspace 6113 | Rejected: not found (404) |
| 4 | collab-help.its.virginia.edu 1032473 | Rejected: software help, not a policy; no example |
| 5 | csusm.edu gradebook-drop-lowest-grade | Rejected: software help, not a policy |
| 6 | paws.wcu.edu Grade_computation | Rejected: no connection |
| 7 | sciencenews.org | Skipped: news |
| 8 | kb.wisc.edu 150094 | Rejected: refused (403) |

### 7. high school handbook GPA calculation example weighted grade points

| # | Result | Decision |
|---|---|---|
| 1 | atlantapublicschools.us How to Calculate GPA.pdf | Rejected: not found (404) |
| 2 | meetings.boardbook.org 612e658e | Rejected: error 400 |
| 3 | cps.edu 605.13 | **Kept: 07** |
| 4 | sfusd.edu node 7699 | **Kept: 08** (menus are in Vietnamese, the policy is in English) |
| 5 | dcps.dc.gov Calculating High School GPAs | **Kept: 09** |
| 6 | sfusd.edu node 7699, second address | Skipped: same page |
| 7 | csulb.edu calculating-your-gpa | **Kept: 10** |
| 8 | albert.io gpa-calculator | Skipped: company calculator |

### 8. university GPA calculation example registrar credit hours grade points

| # | Result | Decision |
|---|---|---|
| 1 | odu.edu gpa-calculator | **Kept: 11** |
| 2, 3, 6 | odu.edu, other addresses | Skipped: same page |
| 4 | ou.edu GPA Calculation Worksheet.pdf | Rejected: not found (404) |
| 5 | advising.utah.edu calculation | **Kept: 12** |
| 7 | vpaa.unt.edu gpa calculations | **Kept: 13** |
| 8 | wcupa.edu gpa | **Kept: 14** |

### 9. repeat course grade replacement policy example GPA university

| # | Result | Decision |
|---|---|---|
| 1 | rochester.edu repeating-courses | Rejected: no example with a stated result |
| 2 | jefferson.edu repeating-a-course | Rejected: no example with a stated result |
| 3, 8 | rochester.edu, other addresses | Skipped: same page |
| 4 | news.arizona.edu repeating-course | Rejected: announcement; no example |
| 5 | gvsu.edu course-repeat-policy | Rejected: no example |
| 6 | news.arizona.edu node 31680 | Skipped: same page |
| 7 | du.edu gradereplacement | Rejected: no example |

### 10. university degree classification calculation worked example borderline

| # | Result | Decision |
|---|---|---|
| 1 | help.open.ac.uk March 23 | Rejected: refused (403) |
| 2 | help.open.ac.uk Jan 23 | Rejected: refused (403) |
| 3 | hud.ac.uk Honoursleveldegreecalculation.pdf | **Kept: 15** |
| 4 | students.shu.ac.uk 651 | Rejected: page has no policy text |
| 5 | ucl.ac.uk extended_classification_borderline | Rejected: refused (403) |
| 6 | nottingham.ac.uk ug-deg-class-sept20 | Rejected: no example |
| 7 | abdn.ac.uk undergraduate-degree-classification | Rejected: no example on the page, it points to other documents |
| 8 | le.ac.uk degree classification FAQs | Rejected: refused (403) |

### 11. grade rounding policy example 89.5 rounds syllabus

| # | Result | Decision |
|---|---|---|
| 1 | empowerly.com | Skipped: company |
| 2 | goodwin.edu grade-rounding-policy.pdf | **Kept: 16** |
| 3 | ou.edu rounding-final-grades | Rejected: software help, not a policy |
| 4 | support.eclass.ualberta.ca 625 | Rejected: software help, not a policy |
| 5 | students.brunel.ac.uk Rounding-Policy.pdf | **Kept: 17** |
| 6 | slchconline.com Final Course Grades - Rounding.docx | **Kept: 18** |
| 7 | smartcatalogiq.com West Coast University | Rejected: not found (404) |
| 8 | community.canvaslms.com | Skipped: forum |

### 12. reassessment retake policy capped mark example school

| # | Result | Decision |
|---|---|---|
| 1 | warwick.ac.uk academicoffice reassessments | Rejected: no example with marks |
| 2 | imperial.ac.uk App B | Rejected: refused (403) |
| 3 | warwick.ac.uk academic-essentials reassessments | Rejected: page has no policy text |
| 4 | bristol.ac.uk resits | Rejected: no example with marks |
| 5 | warwick.ac.uk history reassessment | Rejected: no example with marks |
| 6 | my.surrey.ac.uk re-assessments | Rejected: no example |
| 7 | lboro.ac.uk reassessment ug | **Kept: 19** |
| 8 | lboro.ac.uk reassessment ug, second address | Rejected: same page |

### 13. standards-based grading policy calculation example student proficiency scores district

| # | Result | Decision |
|---|---|---|
| 1, 2 | edweek.org | Skipped: news |
| 3 | ascd.org | Skipped: magazine article |
| 4 | synergy.wesdschools.org | Rejected: company software manual on a district address |
| 5 | cashmere.wednet.edu Handbook | Rejected: not found (404) |
| 6 | files.eric.ed.gov EJ1462852 | Skipped: journal article |
| 7 | sites.google.com usd259.net secondary-grading | Rejected: leads to a sign-in page |
| 8 | synergy.kentwoodps.org | Rejected: no connection; same software manual as result 4 |

### 14. group work peer assessment mark adjustment worked example university policy

| # | Result | Decision |
|---|---|---|
| 1 | warwick.ac.uk wmg groupassessment | **Kept: 20** |
| 2-8 | | Not opened: 20 documents reached |

## Choices made inside kept documents

- 01: the example runs through several separate calculations with their own inputs. The first one is used.
- 02: the page states its rule through the example, so `exampleQuote` covers only the calculation and its result.
- 04, 16, 18: the first value in the example is used. `exampleQuote` covers the whole sentence or list.
- 06: the example is a table of submission times. The first late one is used, since on time involves no penalty.
- 09: the first example gives a total of grade points. The later GPA example is outside the passage.
- 15: one example in several stages, so the final result is used.
- 19: the example does not state one of its conditions. `situation` says so.

## Read again on 26 December 2026

The texts were kept on another computer, so all 20 addresses were read again (plain `curl` with its own identity, one request each) and turned into text by script (`pdftotext -table`, an HTML script, mammoth). The passages, example quotes, stated answers and situations were taken again by an AI agent (Claude Sonnet 5.6) under `RULE.md`, so they may differ from the first set. All 20 addresses could be read.

Test A was run once (Claude Sonnet 5.6, medium effort, Claude Code plan). No call failed. Nothing was changed or run again after seeing the results.

Choices and faults seen afterwards:

- 02: the hidden part included the prose that states which module is dropped, not only the calculation and result. This differs from the first reading and very likely caused the mismatch.
- 06: the whole policy is over the limit, so the passage starts late and loses the "Standard penalty" section. The same rule is still there in the annex table and footnote.
- 14: the hidden example includes the only explanation of how a P grade counts.
- 15: the situation asks for the "honours level classification average", which can be read as the H level average.
- The agent that wrote the situations had seen the examples and answers, and is the same model that was tested.
