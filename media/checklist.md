# Submission checklist

Deadline: Saturday 26 December, 3:30 AM IST. Aim to submit by 2:45 AM.

## Things only a person can do

- [ ] **Re-read the handbook page.** One named person opens the source linked in `evidence/sources/handbook.md`, finds page 18, reads the late-work and make-up rules, works out all three marks by hand, and checks the letters on the grading scale and the third-day rule. Done by: [PLACEHOLDER: name and time]
- [ ] **Five-second test on three people new to the project.** Show the opening for five seconds, hide it, ask "What does this do?" If they can't say, change the screen, not the explanation.
  - [ ] Person 1: [PLACEHOLDER: what they said]
  - [ ] Person 2: [PLACEHOLDER: what they said]
  - [ ] Person 3: [PLACEHOLDER: what they said]
- [ ] **One teacher pastes their own rules.** Watch without helping. Change one thing because of what they say. Ask before quoting them. [PLACEHOLDER: what they said, what changed, permission yes or no]

## Team and rules

- [ ] Everyone on the team is a student and of legal age
- [ ] Everyone is added to the Devpost entry
- [ ] Only prize categories the team qualifies for are ticked

## Live site

- [ ] `OPENROUTER_API_KEY` is set in Vercel, and `/api/health` reports that the model can be reached
- [ ] The key has a hard spending limit in its OpenRouter settings
- [ ] The model is final, `/how` shows it, and `[MODEL]` in the README and the Devpost text is replaced with its name
- [ ] The firewall rate limit on `/api/` is published
- [ ] Every sample opens signed out, on a phone, and all are labelled as worked out by hand and code, not as recorded AI runs
- [ ] On the handbook sample, both fixes open without a key, are labelled as prepared in advance, and show who pays
- [ ] "Invented students, including some edge cases. Not a prediction about your class." is on screen wherever the counts are
- [ ] One policy nobody has tried is pasted live, and both fixes come back or the app says why not
- [ ] A student can copy the question for their teacher
- [ ] The change memo and the note for students can be copied
- [ ] Each live example on the paste screen gives a result
- [ ] A pasted policy works live, start to finish, on a phone
- [ ] The rewritten rules can be copied

## Text

- [ ] The Devpost text opens with the link to try, then "Two students hand in the same perfect homework, two days late" and has the tagline
- [ ] The assumptions are in the Devpost text: the work earns 100, the teacher accepts the make-up work, the make-up window is open, there was no prior arrangement
- [ ] Every number matches a file in `evidence/results/`
- [ ] No placeholder is left: `grep -rnE "PLACEHOLDER|\[MODEL\]" media README.md`
- [ ] AI models, reused code and AI-written code are disclosed
- [ ] The four related projects are credited
- [ ] No school is named in the app or the video, including the address bar
- [ ] Every mention of test C says it tests the calculation, not whether the AI reads a policy correctly
- [ ] Nothing says "first", "only", that a school is unfair, or that one homework decides a course grade
- [ ] Nothing claims that a chatbot can't do this

## Links, all opened signed out

- [ ] Live site: https://grade-appeal.vercel.app
- [ ] Public repository: https://github.com/Krishiv1611/gradeAppeal
- [ ] Video, with captions, playable without a login
- [ ] Five screenshots: the opening after a tap, one more day, a finding, who pays, the covered example

## Last

- [ ] `npm run typecheck`, `npm test` and `npm run build` pass on the commit that is live
- [ ] No keys in the repository or its history
- [ ] Submitted, and the confirmation page saved
